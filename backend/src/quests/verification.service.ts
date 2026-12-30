import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  erc20Abi,
  erc721Abi,
  formatUnits,
  isAddressEqual,
  parseAbi,
  parseEventLogs,
  parseUnits,
  type Address,
  type Hex,
} from 'viem';
import { createInkClient, type InkClient } from '../chain/ink-client';
import type { Env } from '../config/env';
import { ExplorerClient, type ExplorerTx } from './explorer.client';
import { CowClient } from './cow.client';
import { NadoClient } from './nado.client';
import {
  heldCountAbi,
  isActiveStakeOf,
  MAX_STAKES_CHECKED,
  nftStakeAbi,
  type StakingContract,
} from './nft-stake';
import { PriceService } from './price.service';
import { RelayClient } from './relay.client';
import {
  MAX_POSITIONS_CHECKED,
  stakedAmount,
  tokenStakeAbi,
} from './token-stake';
import {
  findMatchingTx,
  findCowSwap,
  findTokenBuy,
  matchingRelayBridge,
  PRICE_TOLERANCE,
  type NadoPerpVolumeSpec,
  type NftHolderSpec,
  type ReferrerSpec,
  type RelayBridgeSpec,
  type CowSwapSpec,
  type TokenBuySpec,
  type TokenHolderSpec,
  type TokenStakeSpec,
  type VerifierSpec,
} from './verifiers';

// A partner referral registry (see ReferrerSpec).
const referralRegistryAbi = parseAbi([
  'function referrerOf(address) view returns (address)',
]);

// ETH is priced as WETH by the oracle.
const WETH: Address = '0x4200000000000000000000000000000000000006';

// Dollars a token buy can be paid in, at $1; all with 6 decimals.
const STABLES = new Set([
  '0x0200c29006150606b650577bbe7b6248f58470c1', // USD₮0
  '0x2d270e6886d130d724215a266106e6832161eaed', // USDC
  '0xe343167631d89b6ffc58b88d6b7fb0228795491d', // USDG
]);

export type Verification =
  // Done; txHash is the matching transaction, null for holding checks.
  | { done: true; txHash: Hex | null }
  // Not done: no matching transaction, no NFT held, no bridge, not enough
  // futures volume on Nado, no token bought, too few tokens held
  // or staked, or not the partner referrer we expect.
  | {
      done: false;
      missing:
        | 'transaction'
        | 'nft'
        | 'bridge'
        | 'futures'
        | 'token'
        | 'balance'
        | 'stake'
        | 'order'
        | 'referrer';
    };

// Checks whether a user has done what a quest's verifier asks for. Throws
// when the explorer, the RPC or the oracle can't be reached.
@Injectable()
export class VerificationService {
  private readonly client: InkClient;

  constructor(
    private readonly explorer: ExplorerClient,
    private readonly prices: PriceService,
    private readonly relay: RelayClient,
    private readonly nado: NadoClient,
    private readonly cow: CowClient,
    config: ConfigService<Env, true>,
  ) {
    this.client = createInkClient(config.get('INK_RPC_URL', { infer: true }));
  }

  async verify(
    specs: VerifierSpec[],
    user: Address,
    windowStart: Date,
    now: Date,
  ): Promise<Verification> {
    const holdings = specs.filter(
      (s): s is NftHolderSpec => s.type === 'nft-holder',
    );
    for (const spec of holdings) {
      if (await this.holds(spec, user)) {
        return { done: true, txHash: null };
      }
    }

    const balances = specs.filter(
      (s): s is TokenHolderSpec => s.type === 'token-holder',
    );
    for (const spec of balances) {
      if (await this.holdsTokens(spec, user)) {
        return { done: true, txHash: null };
      }
    }

    const stakes = specs.filter(
      (s): s is TokenStakeSpec => s.type === 'token-stake',
    );
    for (const spec of stakes) {
      if (await this.hasStakedTokens(spec, user)) {
        return { done: true, txHash: null };
      }
    }

    const referrers = specs.filter(
      (s): s is ReferrerSpec => s.type === 'referrer',
    );
    for (const spec of referrers) {
      if (await this.hasReferrer(spec, user)) {
        return { done: true, txHash: null };
      }
    }

    const bridges = specs.filter(
      (s): s is RelayBridgeSpec => s.type === 'relay-bridge',
    );
    if (bridges.length) {
      const txHash = await this.findRelayBridge(bridges, user, windowStart);
      if (txHash) return { done: true, txHash };
    }

    const nado = specs.filter(
      (s): s is NadoPerpVolumeSpec => s.type === 'nado-perp-volume',
    );
    if (nado.length) {
      const volume = await this.nado.perpVolume(user, windowStart, now);
      if (nado.some((s) => volume >= s.minUsd)) {
        // Nado's orderbook trades have no transaction of the user's own.
        return { done: true, txHash: null };
      }
    }

    const buys = specs.filter((s): s is TokenBuySpec => s.type === 'token-buy');
    for (const spec of buys) {
      const txHash = await this.findTokenBuy(spec, user, windowStart, now);
      if (txHash) return { done: true, txHash };
    }

    const cow = specs.filter((s): s is CowSwapSpec => s.type === 'cow-swap');
    if (cow.length) {
      const orders = await this.cow.orders(user);
      for (const spec of cow) {
        const order = await findCowSwap(spec, orders, windowStart, (asset) =>
          this.prices.usdPrice(asset),
        );
        // A solver settled it, so there's no transaction of the user's own.
        if (order) return { done: true, txHash: null };
      }
    }

    const hasCallSpecs = specs.some(
      (s) => s.type === 'contract-call' || s.type === 'dex-swap',
    );
    if (!hasCallSpecs) {
      const missing = nado.length
        ? 'futures'
        : bridges.length
          ? 'bridge'
          : buys.length
            ? 'token'
            : balances.length
              ? 'balance'
              : stakes.length
                ? 'stake'
                : cow.length
                  ? 'order'
                  : referrers.length
                    ? 'referrer'
                    : 'nft';
      return { done: false, missing };
    }

    const txs = await this.explorer.sentTransactions(user, windowStart, now);
    const tx = await findMatchingTx(specs, txs, (asset) =>
      this.prices.usdPrice(asset),
    );
    return tx
      ? { done: true, txHash: tx.hash }
      : { done: false, missing: 'transaction' };
  }

  // Relay's record says the bridge happened; the Ink transaction it names
  // must also exist and have succeeded, so we don't take the API's word
  // alone.
  private async findRelayBridge(
    specs: RelayBridgeSpec[],
    user: Address,
    since: Date,
  ) {
    const requests = await this.relay.requestsToInk(user, since);
    if (!requests.length) return null;
    // Relay gives no USD amount: what arrived is priced, ETH at the oracle.
    const ethUsd = Number(formatUnits(await this.prices.usdPrice(WETH), 8));
    for (const request of requests) {
      for (const spec of specs) {
        const txHash = matchingRelayBridge(spec, request, user, since, ethUsd);
        if (txHash && (await this.succeededOnInk(txHash))) return txHash;
      }
    }
    return null;
  }

  // Prices and the user's own transactions are only looked up once the
  // user has received the token.
  private async findTokenBuy(
    spec: TokenBuySpec,
    user: Address,
    since: Date,
    now: Date,
  ) {
    const transfers = await this.explorer.receivedTokenTransfers(
      user,
      spec.token,
      since,
    );
    if (!transfers.length) return null;
    // Without an explorer price (the wrapped xStocks) the tokens count for
    // nothing and the buy is valued by what was paid for it instead.
    const usdPrice = await this.explorer
      .tokenUsdPrice(spec.token)
      .catch(() => 0);

    // The user's own transactions: a smart wallet's relayed calls aren't in
    // their list.
    let sent: Promise<ExplorerTx[]> | undefined;
    const sentTx = async (hash: Hex) => {
      sent ??= this.explorer.sentTransactions(user, since, now);
      return (await sent).find(
        (t) => t.hash.toLowerCase() === hash.toLowerCase(),
      );
    };

    // What the user paid in the buying transaction: the ETH sent with it,
    // plus any USD₮0, USDC or USDG they sent in it, at $1.
    const paidUsd = async (hash: Hex) => {
      const wei = BigInt((await sentTx(hash))?.value || '0');
      const ethUsd =
        wei === 0n
          ? 0
          : Number(
              formatUnits(wei * (await this.prices.usdPrice(WETH)), 18 + 8),
            );
      return ethUsd + (await this.stablesSent(hash, user));
    };

    return findTokenBuy(
      spec,
      transfers,
      usdPrice,
      async (address) => Boolean(await this.client.getCode({ address })),
      paidUsd,
      async (hash) => {
        const tx = await sentTx(hash);
        const to = tx?.to as Address | undefined;
        return Boolean(
          to && spec.via?.some((router) => isAddressEqual(to, router)),
        );
      },
    );
  }

  // Dollars (USD₮0, USDC, USDG at $1) the user sent in a transaction, read
  // from its Transfer logs.
  private async stablesSent(hash: Hex, user: Address) {
    const receipt = await this.client
      .getTransactionReceipt({ hash })
      .catch(() => null);
    if (!receipt) return 0;
    let total = 0n;
    for (const log of parseEventLogs({
      abi: erc20Abi,
      eventName: 'Transfer',
      logs: receipt.logs,
    })) {
      if (
        STABLES.has(log.address.toLowerCase()) &&
        isAddressEqual(log.args.from, user)
      ) {
        total += log.args.value;
      }
    }
    return Number(formatUnits(total, 6));
  }

  private async succeededOnInk(hash: Hex) {
    try {
      const receipt = await this.client.getTransactionReceipt({ hash });
      return receipt.status === 'success';
    } catch {
      // Not found (yet): the RPC can lag Relay by a block or two.
      return false;
    }
  }

  // Read straight from the chain, so a token bought a second ago counts.
  private async holds(spec: NftHolderSpec, user: Address) {
    const balance = await this.client.readContract({
      address: spec.contract,
      abi: erc721Abi,
      functionName: 'balanceOf',
      args: [user],
    });
    if (balance > 0n) return true;

    for (const staking of spec.stakedIn ?? []) {
      if (await this.hasStaked(staking, spec.contract, user)) return true;
    }
    return false;
  }

  // Read straight from the chain, like holds().
  private async hasReferrer(spec: ReferrerSpec, user: Address) {
    const referrer = await this.client.readContract({
      address: spec.registry,
      abi: referralRegistryAbi,
      functionName: 'referrerOf',
      args: [user],
    });
    return isAddressEqual(referrer, spec.referrer);
  }

  // Read straight from the chain, like holds().
  private async holdsTokens(spec: TokenHolderSpec, user: Address) {
    const balance = await this.client.readContract({
      address: spec.token,
      abi: erc20Abi,
      functionName: 'balanceOf',
      args: [user],
    });
    if ('minBalance' in spec) {
      return balance >= parseUnits(String(spec.minBalance), spec.decimals);
    }
    if (balance === 0n) return false;
    const usdPrice = await this.explorer.tokenUsdPrice(spec.token);
    const held = Number(formatUnits(balance, spec.decimals));
    return held * usdPrice >= spec.minUsd * PRICE_TOLERANCE;
  }

  // Read straight from the chain, like holds().
  private async hasStakedTokens(spec: TokenStakeSpec, user: Address) {
    const staking = { address: spec.staking, abi: tokenStakeAbi } as const;
    const count = await this.client.readContract({
      ...staking,
      functionName: 'userPositionCount',
      args: [user],
    });
    if (count === 0n) return false;

    // They're listed oldest first; take the newest.
    const limit = BigInt(MAX_POSITIONS_CHECKED);
    const ids = await this.client.readContract({
      ...staking,
      functionName: 'userPositions',
      args: [user, count > limit ? count - limit : 0n, limit],
    });
    const positions = await Promise.all(
      ids.map((id) =>
        this.client.readContract({
          ...staking,
          functionName: 'positions',
          args: [id],
        }),
      ),
    );
    return (
      stakedAmount(positions, user, spec.minDays) >=
      parseUnits(String(spec.minAmount), spec.decimals)
    );
  }

  // Whether `user` has an NFT of `collection` staked in `staking` right
  // now (see nft-stake.ts for the kinds of staking contract).
  private async hasStaked(
    staking: StakingContract,
    collection: Address,
    user: Address,
  ) {
    if (staking.kind === 'held-count') {
      const held = await this.client.readContract({
        address: staking.address,
        abi: heldCountAbi,
        functionName: 'heldCountOf',
        args: [user],
      });
      return held > 0n;
    }
    return this.hasActiveStake(staking.address, collection, user);
  }

  // NFTStake: the user's newest stakes first, any still active of the
  // collection.
  private async hasActiveStake(
    staking: Address,
    collection: Address,
    user: Address,
  ) {
    const ids = await this.client.readContract({
      address: staking,
      abi: nftStakeAbi,
      functionName: 'getUserStakeIds',
      args: [user],
    });
    const recent = [...ids].reverse().slice(0, MAX_STAKES_CHECKED);
    const stakes = await Promise.all(
      recent.map((id) =>
        this.client.readContract({
          address: staking,
          abi: nftStakeAbi,
          functionName: 'getStakeInfo',
          args: [id],
        }),
      ),
    );
    return stakes.some((info) => isActiveStakeOf(info, collection, user));
  }
}
