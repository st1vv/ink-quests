import { formatUnits, type Address, type Hex } from 'viem';
import { ink } from 'viem/chains';
import type { ExplorerTokenTransfer, ExplorerTx } from './explorer.client';
import type { CowOrder } from './cow.client';
import type { RelayRequest } from './relay.client';
import { uniswapValue, type SwapValue } from './swap';
import type { StakingContract } from './nft-stake';
import { velodromeSwapValue } from './velodrome';

// A minimum USD value the transaction has to move.
export type MinUsd = {
  usd: number;
  // The asset the amount is in, and its decimals.
  asset: Address;
  decimals: number;
  // Where the amount is: the ETH sent with the transaction, or supply()'s
  // second argument.
  amountFrom: 'value' | 'secondArg';
  // Stablecoins count at exactly $1, so supplying 1 USDT passes even when
  // the oracle says $0.9997. Other assets use Tydro's oracle price.
  pegged?: boolean;
};

// One way of completing a quest: a successful transaction the user sent to
// one of `contracts` during the quest's window (today for daily quests,
// since the quest was added for partner quests).
export type ContractCallSpec = {
  type: 'contract-call';
  contracts: Address[];
  // Optional 4-byte selectors the transaction must call, e.g. only swaps
  // on a router that also handles liquidity.
  methods?: Hex[];
  // Optional address the first ABI-encoded argument must equal, e.g. the
  // asset of a lending pool's supply(asset, ...).
  firstArg?: Address;
  minUsd?: MinUsd;
};

// Holding at least one token of an ERC-721 collection at claim time, read
// with balanceOf over RPC. No transaction is involved.
export type NftHolderSpec = {
  type: 'nft-holder';
  contract: Address;
  // Staking contracts (NFTStake kind, see nft-stake.ts) where an NFT of
  // the collection the wallet has staked, and not yet unstaked, counts as
  // held too: staking moves it out of the wallet.
  stakedIn?: StakingContract[];
};

// A successful Relay bridge to Ink, received by the user's wallet, from one
// of `fromChains`, worth at least `minUsd` (Relay's USD value of what was
// sent), made during the quest's window.
export type RelayBridgeSpec = {
  type: 'relay-bridge';
  fromChains: number[];
  minUsd: number;
};

// A successful swap through a DEX's router worth at least `minUsd`, valued
// by its WETH side (oracle price) or USD₮0 side ($1), whichever passes. See
// velodrome.ts and swap.ts (Uniswap) for how each router's calldata is read.
export type DexSwapSpec = {
  type: 'dex-swap';
  dex: 'velodrome' | 'uniswap';
  minUsd: number;
};

// At least `minUsd` of futures (perp) volume traded on Nado during the
// quest's window, read from Nado's API (see nado.client.ts). Trades go
// through Nado's orderbook, so there's no transaction of the user's own.
export type NadoPerpVolumeSpec = {
  type: 'nado-perp-volume';
  minUsd: number;
};

// Buying at least `minUsd` of an ERC-20 during the quest's window: the
// user's wallet received `token` from a contract (a pool, router or
// aggregator), valued at its explorer (CoinGecko) price or by the ETH the
// user paid for it (see findTokenBuy). Any DEX or
// aggregator counts, and so do smart wallets: what's checked is the token
// arriving, not the transaction that bought it. A plain send from another
// wallet doesn't count; adding liquidity's refund does, which is fine at
// these amounts.
//
// With `via` only a buy through one of those contracts counts: the user
// sent the buying transaction to it (a DEX's routers, e.g. The Deep's), so
// smart wallets' relayed buys don't. Tokens with no explorer price (the
// wrapped xStocks) are valued by what the user paid in that transaction:
// ETH, or USD₮0, USDC or USDG at $1.
//
// `notFrom` lists contracts that send the token without a buy (e.g. a
// holder airdrop vault); what they send never counts.
//
// With `minAmount` instead of `minUsd` it's that many whole tokens in one
// buy, whatever they cost.
export type TokenBuySpec = {
  type: 'token-buy';
  token: Address;
  via?: Address[];
  notFrom?: Address[];
} & ({ minUsd: number } | { minAmount: number });

// A CoW Swap order settled during the quest's window worth at least
// `minUsd`, read from CoW's API (see cow.client.ts), valued like the other
// swaps by its WETH (or ETH) side or its USD₮0 side.
// With `buys` the order must buy that token, e.g. a tokenized stock, and
// USDC and USDG (what the stock pools trade against) count at $1 too.
export type CowSwapSpec = {
  type: 'cow-swap';
  minUsd: number;
  buys?: Address;
};

// Holding an ERC-20 at claim time, read with balanceOf over RPC: at least
// `minBalance` whole tokens, or tokens worth at least `minUsd` at the
// explorer's (CoinGecko) price. No transaction is involved.
export type TokenHolderSpec = {
  type: 'token-holder';
  token: Address;
  decimals: number;
} & ({ minBalance: number } | { minUsd: number });

// Having at least `minAmount` whole tokens staked right now, locked for at
// least `minDays`, in a contract like Sentry's (see token-stake.ts), read
// over RPC at claim time. Counts as soon as it's staked, not once the lock
// ends, and stakes made before the quest count too.
export type TokenStakeSpec = {
  type: 'token-stake';
  staking: Address;
  token: Address;
  decimals: number;
  minAmount: number;
  minDays: number;
};

const SWAP_VALUE_OF = {
  velodrome: velodromeSwapValue,
  uniswap: uniswapValue,
};

// Follow an X account. Not checked with X (its API charges per read and
// has no cheap "does A follow B"): the user needs a linked X account, and
// the follow itself is taken on trust.
export type XFollowSpec = {
  type: 'x-follow';
  handle: string;
};

// Having completed at least one daily quest, checked in our own database.
export type DailyQuestDoneSpec = {
  type: 'daily-quest-done';
};

// Opening a page, e.g. a partner's site. Nothing to check: clicking the
// task's link is taken as done.
export type VisitSpec = {
  type: 'visit';
};

// Liking and reposting the X post of the day (social_posts). Taken on
// trust like a follow, and likewise needs a linked X account once X
// linking is set up. Not part of the daily rotation: it shows on the days
// that have a post.
export type XPostSpec = {
  type: 'x-like-repost';
};

// Posting your progress card on X, on the given UTC days (YYYY-MM-DD)
// only. Not part of the daily rotation: it shows on those days next to it.
// The user pastes their post's link, which is checked against X's public
// oEmbed (see x/share-post.ts): it must exist, be posted that day, tag
// @inkquests and, with X linking set up, be by the user's linked account.
export type XShareProgressSpec = {
  type: 'x-share-progress';
  days: string[];
};

// Having `referrer` as the wallet's referrer on a partner's referral
// registry (its referrerOf(address)), read over RPC at claim time. Unlike
// a transaction check it passes however long ago the user registered, so
// one partner can have the same referral task in several campaigns.
export type ReferrerSpec = {
  type: 'referrer';
  registry: Address;
  referrer: Address;
};

// Being in our Telegram group (TELEGRAM_CHAT_ID) right now, asked of the
// bot at claim time. Needs a linked Telegram account. As a daily quest it
// lists its UTC days (YYYY-MM-DD) and stays out of the rotation, like
// "share your progress"; a campaign task has none.
export type TelegramMemberSpec = {
  type: 'telegram-member';
  days?: string[];
};

export type VerifierSpec =
  | ContractCallSpec
  | NftHolderSpec
  | RelayBridgeSpec
  | DexSwapSpec
  | NadoPerpVolumeSpec
  | TokenBuySpec
  | TokenHolderSpec
  | TokenStakeSpec
  | CowSwapSpec
  | XFollowSpec
  | DailyQuestDoneSpec
  | VisitSpec
  | XPostSpec
  | XShareProgressSpec
  | TelegramMemberSpec
  | ReferrerSpec;

// USD price of an asset, scaled by 1e8 (the Aave oracle's base unit).
export type PriceOf = (asset: Address) => Promise<bigint>;
export const USD_PRICE_UNIT = 10n ** 8n;

const WETH: Address = '0x4200000000000000000000000000000000000006';
// Sentry's own token.
const SENTRY: Address = '0x33Fff28D963ecD1aF7BFcfFD271B688a137D46B8';
// The staking contract sentry.trading/stake calls; its sentry() is SENTRY.
const SENTRY_STAKING: Address = '0x99E618E0e55946ee071F1945F604460ed0e1ea90';
const USDT0: Address = '0x0200C29006150606B650577BBE7B6248F58470c1';
const USDC: Address = '0x2D270e6886d130D724215A266106e6832161EAEd';
const MIN_QUEST_USD = 1;
// Tokenized stock buys (see the cow-buy-* verifiers).
const MIN_STOCK_USD = 5;
// Calamari's UniversalRouters, both deployed by its deployer 0x3478…c1B7;
// see calamari-buy-quotron. Its app swaps through 0xDD66…F798, which its
// docs don't list yet; the docs' 0x88B6…7e5C is the earlier one. Calamari
// is a Uniswap v4 fork on Ink whose pools The Deep routes through too.
const CALAMARI_ROUTERS: Address[] = [
  '0xDD6609FcE74BcD9093b0f1BED0d6Cb9F637FF798',
  '0x88B60D8d91457C297D50f3739481Db10c9097e5C',
];
// Relay's solver on Ink (api.relay.link/chains, solverAddresses): a buy
// paid on another chain arrives from it, not from a contract.
const RELAY_SOLVER = '0xf70da97812cb96acdf810712aa562db8dfa3dbef';
// The Deep's swap router (AegisRouterV1), see the deep-buy-* verifiers.
const THE_DEEP_ROUTER: Address = '0xF1D885Bc797825a22Be65a6E2dC7184AdF24CC90';

// gm.ink (formerly gm.inkonchain.com): ERC1967 proxy, implementation
// GMV2Buyback. Re-check the selectors if the proxy is upgraded.
const GM_CONTRACT: Address = '0x14Aec24CE62258FECDe22E928D8F37dD47165d4F';
// Our wallet: where "send us a GM" quests point, and our referrer in
// partner apps.
const INKQUESTS_WALLET: Address = '0x99014f787Fa9b21112194E9C8C0A3E4a22D33670';

// Tydro (Aave V3 on Ink). The pool takes any listed asset, so each supply
// quest pins the asset as supply()'s first argument.
const TYDRO_POOL = '0x2816cf15F6d2A220E789aA011D5EE4eB6c47FEbA'; // Pool proxy
const tydroSupply = (
  asset: Address,
  minUsd: Omit<MinUsd, 'asset' | 'amountFrom'>,
): ContractCallSpec => ({
  type: 'contract-call',
  contracts: [TYDRO_POOL],
  methods: ['0x617ba037'], // supply(address,uint256,address,uint16)
  firstArg: asset,
  minUsd: { ...minUsd, asset, amountFrom: 'secondArg' },
});

// Quests point at these by key (`verifier` in seed.ts); a quest is done when
// any of its specs matches. Take addresses only from the protocol's
// official docs or from onchain wiring (e.g. a gateway's constructor
// arguments): anyone can deploy a contract named after a project, so
// explorer search results alone are not a source.
export const VERIFIERS: Record<string, VerifierSpec[]> = {
  // Only a plain GM from the wallet itself counts, not GMs sent to someone
  // else or relayed by an agent.
  'ink-gm': [
    {
      type: 'contract-call',
      contracts: [GM_CONTRACT],
      methods: [
        '0xc0129d43', // gm()
        '0x50915b89', // gmPlus()
      ],
    },
  ],

  // A GM sent to us from the wallet itself (not by an agent), recipient
  // first. gmTo shares the plain GM's 24h cooldown; gmUnlimitedTo (free)
  // and gmPlusTo (paid) don't, so the quest stays doable after a Say GM.
  'ink-gm-to-inkquests': [
    {
      type: 'contract-call',
      contracts: [GM_CONTRACT],
      methods: [
        '0xe884624b', // gmTo(address)
        '0xe9c1b8bb', // gmUnlimitedTo(address)
        '0x96c32612', // gmPlusTo(address)
      ],
      firstArg: INKQUESTS_WALLET,
    },
  ],

  // Supplying at least $1 of WETH, either way, counts:
  'tydro-supply-weth': [
    // WETH the token.
    tydroSupply(WETH, { usd: MIN_QUEST_USD, decimals: 18 }),
    // Native ETH through WrappedTokenGatewayV3, which wraps it and supplies
    // WETH. Its constructor args name the Tydro pool and WETH.
    {
      type: 'contract-call',
      contracts: ['0xDe090EfCD6ef4b86792e2D84E55a5fa8d49D25D2'], // gateway
      methods: ['0x474cf53d'], // depositETH(address,address,uint16)
      minUsd: {
        usd: MIN_QUEST_USD,
        asset: WETH,
        decimals: 18,
        amountFrom: 'value',
      },
    },
  ],

  // USD₮0 (6 decimals), listed in the pool's getReservesList(). ERC-20
  // only: there's no gateway for it.
  'tydro-supply-usdt': [
    tydroSupply(USDT0, { usd: MIN_QUEST_USD, decimals: 6, pegged: true }),
  ],
  // USDC (6 decimals), also in the pool's getReservesList().
  'tydro-supply-usdc': [
    tydroSupply(USDC, { usd: MIN_QUEST_USD, decimals: 6, pegged: true }),
  ],

  // NFT holder dailies: ERC-721 collections on Ink (name/symbol/supply and
  // supportsInterface(0x80ac58cd) checked onchain). Only balanceOf counts,
  // so one NFT moved between wallets can be claimed by each of them.
  // Bridge to Ink with Relay (relay.link) from Ethereum, Base, Arbitrum or
  // Robinhood Chain; chain ids as listed by Relay's GET /chains.
  'relay-bridge-to-ink': [
    {
      type: 'relay-bridge',
      fromChains: [
        1, // Ethereum
        8453, // Base
        42161, // Arbitrum
        4663, // Robinhood Chain
      ],
      minUsd: MIN_QUEST_USD,
    },
  ],

  'uniswap-swap': [{ type: 'dex-swap', dex: 'uniswap', minUsd: MIN_QUEST_USD }],
  'velodrome-swap': [
    { type: 'dex-swap', dex: 'velodrome', minUsd: MIN_QUEST_USD },
  ],
  'cow-swap': [{ type: 'cow-swap', minUsd: MIN_QUEST_USD }],
  // Tokenized stocks: Backed's wrapped xStocks (deployed by its
  // WrappedBackedTokenFactory 0x28b4…Db2A), the ones with real pools on Ink
  // (Uniswap, against USDG). The plain xStocks (NVDAX, …) have none: CoW
  // takes them from $10 only and selling small amounts back loses most of
  // it. The wrapped ones trade on CoW from $5 at about 0.2% round trip.
  'cow-buy-wspyx': [
    {
      type: 'cow-swap',
      minUsd: MIN_STOCK_USD,
      buys: '0xE7E553Cd128F0011777323A0b44a7b96EA1CB540',
    },
  ],
  'cow-buy-wqqqx': [
    {
      type: 'cow-swap',
      minUsd: MIN_STOCK_USD,
      buys: '0x4C1AE29c159838fC1b224636E28E086EB69101f7',
    },
  ],
  'cow-buy-wmstrx': [
    {
      type: 'cow-swap',
      minUsd: MIN_STOCK_USD,
      buys: '0x30987adF0B11dc698438a99BA04ec3a1AB2c7EaB',
    },
  ],
  'cow-buy-waaplx': [
    {
      type: 'cow-swap',
      minUsd: MIN_STOCK_USD,
      buys: '0x943BF64D566c32A2Bcd41AC92FB63C111cC9De8f',
    },
  ],

  // Futures on Nado. Its smallest order is $100 of notional, so that's the
  // lowest daily tier; the partner task takes any trade at all.
  'nado-perp-trade': [{ type: 'nado-perp-volume', minUsd: MIN_QUEST_USD }],

  // Ink community tokens (ERC-20, 18 decimals, priced on the explorer).
  // Wrapped xStocks bought on The Deep (app.thedeep.ink), through its
  // AegisRouterV1. No explorer price for them, so a buy is valued by the
  // ETH (or stablecoins) paid for it.
  ...Object.fromEntries(
    (
      [
        ['wtslax', '0xc3FdBe3A68EE5dE461D30415a8165cf9Aefe1171'], // Tesla
        ['wnvdax', '0xa8ddb5Cd96b5222AFe198316E9A57CAA642850D5'], // NVIDIA
        ['waaplx', '0x943BF64D566c32A2Bcd41AC92FB63C111cC9De8f'], // Apple
        ['wantx', '0xabec6AeAb037b77c09a2a99264F9C81a35B02649'], // Anthropic
      ] as const
    ).map(([symbol, token]): [string, VerifierSpec[]] => [
      `deep-buy-${symbol}`,
      [
        {
          type: 'token-buy',
          token,
          minUsd: MIN_QUEST_USD,
          via: [THE_DEEP_ROUTER],
        },
      ],
    ]),
  ),
  // QUOTRON, Quotrons' ERC-20 (the side that trades; its NFTs are minted
  // alongside, at 0x69b5…7Be1), bought through Calamari's router. Valued by
  // the ETH (or stablecoins) paid, like the deep-buy-* ones.
  'calamari-buy-quotron': [
    {
      type: 'token-buy',
      token: '0xfe858a0Dd13DB45Cc11E89902B44e139865e2012',
      minUsd: MIN_QUEST_USD,
      via: CALAMARI_ROUTERS,
    },
  ],
  // Otomate's OTO (an OFT). otomate.fun swaps it in a Uniswap v3 pool
  // through the shared SwapRouter02, so a buy there can't be told from one
  // elsewhere: any buy counts, valued at its explorer price.
  'buy-oto': [
    {
      type: 'token-buy',
      token: '0x0e04Ca25B5cd15047946d89E21cBcDBaE43A323B', // OTO
      minUsd: MIN_QUEST_USD,
    },
  ],
  // Hookit's HKT. It trades in a Uniswap v4 pool with Hookit's launch hook,
  // and buys through Hookit's app and elsewhere look alike: any buy counts,
  // valued at its explorer price. Its holder drop vault pays holders small
  // shares of HKT, which aren't buys.
  // The NFT sides of BLOOP and WIRED: separate ERC-721s each token points
  // at with collection() (both tokens come from the same launchpad
  // implementation, 0xe2f8…8806). A BLOOP forms for every 1,000,000 BLOOP
  // held; WIRED has 999 cats.
  // BLOOP and WIRED have no explorer price, so a buy is valued by the ETH
  // (or stablecoins) the user paid in it. Any DEX counts.
  'buy-bloop': [
    {
      type: 'token-buy',
      token: '0xbff795017Ea6F7FBB2Cc30cba4A22D123901EF79', // BLOOP
      minUsd: MIN_QUEST_USD,
    },
  ],
  'buy-wired': [
    {
      type: 'token-buy',
      token: '0xC7d264d906B488ef6660005af5450c979F58006c', // WIRED
      minUsd: MIN_QUEST_USD,
    },
  ],
  // Fresh INK, the OpenSea x Ink collaboration (an open-edition ERC-721).
  'hold-fresh-ink': [
    {
      type: 'nft-holder',
      contract: '0x92808d029fDEaAeb589305E280Dd0E6A10BfD016',
    },
  ],
  // QUOTRON bought anywhere (the Sentry daily), unlike calamari-buy-quotron;
  // and Sentry's own SENTRY. Valued like BLOOP and WIRED.
  'buy-quotron': [
    {
      type: 'token-buy',
      token: '0xfe858a0Dd13DB45Cc11E89902B44e139865e2012', // QUOTRON
      minUsd: MIN_QUEST_USD,
    },
  ],
  'buy-sentry': [
    {
      type: 'token-buy',
      token: SENTRY,
      minUsd: MIN_QUEST_USD,
      // Unstaking isn't a buy.
      notFrom: [SENTRY_STAKING],
    },
  ],
  'buy-sentry-100': [
    {
      type: 'token-buy',
      token: SENTRY,
      minAmount: 100,
      notFrom: [SENTRY_STAKING],
    },
  ],
  // More community tokens linked on Sentry (HORNET, MCQ, INKCELS) and Hookit
  // (INKAT, whose pool trades against wNVDAx; its buyers still pay ETH).
  // Any buy counts, valued like BLOOP and WIRED when they have no price.
  'buy-hornet': [
    {
      type: 'token-buy',
      token: '0x33bd4905d53472C0dCcFBc0f04665537127E9250', // HORNET
      minUsd: MIN_QUEST_USD,
    },
  ],
  'buy-mcq': [
    {
      type: 'token-buy',
      token: '0xc5366Ff5961f147c019b7Dbea2906086a4D654f5', // MCQ
      minUsd: MIN_QUEST_USD,
    },
  ],
  'buy-inkcels': [
    {
      type: 'token-buy',
      token: '0x856F113a919221191CD95FB684e938674ac48A10', // INKCELS
      minUsd: MIN_QUEST_USD,
    },
  ],
  'buy-inkat': [
    {
      type: 'token-buy',
      token: '0x2478725Cd920133Ab3D52c81C3143a4353877c68', // INKAT
      minUsd: MIN_QUEST_USD,
    },
  ],
  'hold-bloop-nft': [
    {
      type: 'nft-holder',
      contract: '0xe1B5b19214d27999fEa3082E6a3d00A1D39fcAC1', // BLOOP
    },
  ],
  'hold-wired-nft': [
    {
      type: 'nft-holder',
      contract: '0x7c701C0148E0e965065AA05E008AC9341E6eFC6c', // WIRED
    },
  ],
  'buy-hkt': [
    {
      type: 'token-buy',
      token: '0xcf010BA185Fd6ee6027b141e2C32614D673f8258', // HKT
      minUsd: MIN_QUEST_USD,
      notFrom: ['0xf4574ef795A758E74B1e3815F2E5158945BFCd7F'], // HktHolderDropVault
    },
  ],
  'buy-krakmask': [
    {
      type: 'token-buy',
      token: '0x32bCB803f696C99Eb263D60a05CAfD8689026575', // Krak Mask
      minUsd: MIN_QUEST_USD,
    },
  ],
  'buy-anita': [
    {
      type: 'token-buy',
      token: '0x0606FC632ee812bA970af72F8489baAa443C4B98', // ANITA
      minUsd: MIN_QUEST_USD,
    },
  ],
  'buy-beast': [
    {
      type: 'token-buy',
      token: '0xD95B9A5Fa7C2708fD4FE0E07E59bDE1Ef35b194a', // Kraken Mascot
      minUsd: MIN_QUEST_USD,
    },
  ],

  // Campaign tasks (partner quests).
  'x-follow-inkquests': [{ type: 'x-follow', handle: 'inkquests' }],
  'x-follow-stivcrypto': [{ type: 'x-follow', handle: 'stivcrypto' }],
  'x-follow-inkhornet': [{ type: 'x-follow', handle: 'inkthehornet' }],
  'x-follow-boinkverse': [{ type: 'x-follow', handle: 'boinkverse' }],
  'x-follow-squidsonink': [{ type: 'x-follow', handle: 'squidsonink' }],
  'x-follow-nadohq': [{ type: 'x-follow', handle: 'nadoHQ' }],
  'x-follow-tydrohq': [{ type: 'x-follow', handle: 'tydrohq' }],
  'x-follow-0x-snatch': [{ type: 'x-follow', handle: '0x_snatch' }],
  'x-follow-inkbunniesnft': [{ type: 'x-follow', handle: 'InkBunniesNFT' }],
  'x-follow-krakmask': [{ type: 'x-follow', handle: 'KrakMask' }],
  'x-follow-rektink': [{ type: 'x-follow', handle: 'RektInk' }],
  'x-follow-beastthemascot': [{ type: 'x-follow', handle: 'BeastTheMascot' }],
  'x-follow-quotrons404': [{ type: 'x-follow', handle: 'quotrons404' }],
  'visit-quotrons': [{ type: 'visit' }],
  'x-follow-auranodes': [{ type: 'x-follow', handle: 'auranodes' }],
  'visit-aftermint': [{ type: 'visit' }],
  'x-follow-thinkersclub': [{ type: 'x-follow', handle: 'ThinkersClub_' }],
  'visit-nftx-thinkers': [{ type: 'visit' }],
  'visit-boink-critters': [{ type: 'visit' }],
  'visit-boinkerage': [{ type: 'visit' }],
  'x-follow-anitaoninkcto': [{ type: 'x-follow', handle: 'ANITAONINKCTO' }],
  'visit-anita-nfts': [{ type: 'visit' }],
  'visit-hookit': [{ type: 'visit' }],
  'visit-otomate': [{ type: 'visit' }],
  'visit-otomate-nfts': [{ type: 'visit' }],
  'visit-bloop': [{ type: 'visit' }],
  'x-follow-bloophq': [{ type: 'x-follow', handle: 'BLOOPhq' }],
  'visit-wired': [{ type: 'visit' }],
  'x-follow-wiredonink': [{ type: 'x-follow', handle: 'WiredonInk' }],
  'visit-daily-ink': [{ type: 'visit' }],
  'x-follow-thedailyinknft': [{ type: 'x-follow', handle: 'thedailyinknft' }],
  // Minting a paper on TheDailyInk, the ERC-1155 the site mints from. Each
  // daily paper and weekly comic is a new token id, so any id counts. Its
  // Project papers (papers.html) are a separate collection and count too.
  'mint-daily-ink': [
    {
      type: 'contract-call',
      contracts: ['0x8E7A31f3cAcc87720141a42ae8FFb1eaEEa82b76'],
      methods: ['0xe7d3fe6b'], // mint(uint256,uint256,address)
    },
    // PaperSeries, which the site mints Project papers through.
    {
      type: 'contract-call',
      contracts: ['0xAC7e82095f058C8048149BAedA40c5C4E2e1644A'],
      methods: [
        '0xfbaf36c3', // mintPapers(uint256,uint256[],uint256[],address)
        '0x952b16cc', // mintPack(uint256,uint256,uint256,address)
        '0x139089ba', // mintSet(uint256,uint256,address)
        '0xd596fdad', // finish(uint256,uint256), the rest of a pack or set
      ],
    },
    // DailyInkProjects, the Project papers collection itself.
    {
      type: 'contract-call',
      contracts: ['0x4658b436B0beED73E6eb9F229B7c05345F3AF260'],
      methods: ['0xe7d3fe6b'], // mint(uint256,uint256,address)
    },
  ],
  'x-follow-sentrylauncher': [{ type: 'x-follow', handle: 'sentrylauncher' }],
  // A longer lock (60 or 90 days) counts too.
  'stake-sentry-100': [
    {
      type: 'token-stake',
      staking: SENTRY_STAKING,
      token: SENTRY,
      decimals: 18,
      minAmount: 100,
      minDays: 30,
    },
  ],
  'visit-whenx': [{ type: 'visit' }],
  'x-follow-whenxink': [{ type: 'x-follow', handle: 'WhenXInk' }],
  // WhenX Passport (WXPASS), the ERC-721 whenx.live/passport mints from. A
  // wallet can mint only once per edition, so whoever minted before the quest
  // couldn't mint again for it: holding one is what's checked.
  'hold-whenx-passport': [
    {
      type: 'nft-holder',
      contract: '0x2D8844F7FF2D42112712532D93B112F12671212b',
    },
  ],
  'x-follow-otomate-trade': [{ type: 'x-follow', handle: 'otomate_trade' }],
  'x-follow-hookitfun': [{ type: 'x-follow', handle: 'hookitfun' }],
  // Boinkerage (BOINKERAGE), 1,222 tokens; the ERC-721 OpenSea's
  // boinkeragenfts page lists.
  'hold-boinkerage': [
    {
      type: 'nft-holder',
      contract: '0x10fd6C82613D78d3CEA33940d15f2AF2020E3638',
    },
  ],
  // AuraNodes (AURANODES), the collection OpenSea's auranodes page lists;
  // several look-alike "AuraNodes" contracts exist on Ink.
  'hold-auranodes': [
    {
      type: 'nft-holder',
      contract: '0x98716E4f6bE7abC8f14612BBB9c653bFe4E8cF51',
    },
  ],
  // Thinkers_ (THINK), the ERC-721 OpenSea's thinkers_ page lists (2,782
  // tokens). Not the THINK ERC-20 at 0xc22727…30C3, which wraps NFTs held
  // in its pool: only the NFT itself counts.
  'hold-thinkers': [
    {
      type: 'nft-holder',
      contract: '0xf0Eb4D1EE2278b0874fb68Af83E6443c04AF7300',
    },
  ],
  // QUOTRONS, 4,444 terminals; an ERC-721 behind an ERC-1967 proxy.
  'hold-quotrons': [
    {
      type: 'nft-holder',
      contract: '0x69b56842c64bBEAa58A7B7659761059E34147Be1',
    },
  ],
  'hold-beast-5k': [
    {
      type: 'token-holder',
      token: '0xD95B9A5Fa7C2708fD4FE0E07E59bDE1Ef35b194a', // BEAST
      decimals: 18,
      minBalance: 5_000,
    },
  ],
  // ANITA itself, the CA anita.ink lists. 0x716d…453a, also passed around
  // as ANITA's address, is its Uniswap v2 pool with WETH (an LP token).
  // HOOKIT (HKT), Hookit's own token (a LaunchToken from its launchpad).
  // Otomate's OTO; 500 is about what 5,000 HKT is for Hookit's campaign.
  'hold-oto-500': [
    {
      type: 'token-holder',
      token: '0x0e04Ca25B5cd15047946d89E21cBcDBaE43A323B', // OTO
      decimals: 18,
      minBalance: 500,
    },
  ],
  'hold-hookit-5k': [
    {
      type: 'token-holder',
      token: '0xcf010BA185Fd6ee6027b141e2C32614D673f8258', // HKT
      decimals: 18,
      minBalance: 5_000,
    },
  ],
  'hold-anita-5k': [
    {
      type: 'token-holder',
      token: '0x0606FC632ee812bA970af72F8489baAa443C4B98', // ANITA
      decimals: 18,
      minBalance: 5_000,
    },
  ],
  'telegram-join-inkquests': [{ type: 'telegram-member' }],
  // The daily version; add a day here to run it again.
  'telegram-join-daily': [{ type: 'telegram-member', days: ['2026-11-13'] }],
  'visit-krak-heads': [{ type: 'visit' }],
  'hold-krakmask-10k': [
    {
      type: 'token-holder',
      token: '0x32bCB803f696C99Eb263D60a05CAfD8689026575', // Krak Mask
      decimals: 18,
      minBalance: 10_000,
    },
  ],
  'x-follow-xstocksfi': [{ type: 'x-follow', handle: 'xStocksFi' }],
  'visit-xstocks-points': [{ type: 'visit' }],
  // wSPYx, the wrapped S&P 500 xStock (see the cow-buy-* verifiers).
  'hold-wspyx-10usd': [
    {
      type: 'token-holder',
      token: '0xE7E553Cd128F0011777323A0b44a7b96EA1CB540',
      decimals: 18,
      minUsd: 10,
    },
  ],
  // BOI (work.boi.market), an NFT economy of BOIs, LadyBOIs and SmolBois,
  // one campaign per feature. Its contracts are unverified; selectors are
  // read from the app's ABI.
  'x-follow-boi-market': [{ type: 'x-follow', handle: 'boi_market' }],
  // Our wallet as the referrer on BOI's ReferralRegistry, registered on its
  // app's Referrals page (opened from our ?ref= link). A referrer is set
  // once, so it's read from the registry: a user who registered during
  // Part 1 passes in Part 2 too.
  'register-boi-referral': [
    {
      type: 'referrer',
      registry: '0xA4B4f96f169d47Acb9f595b015335F566E218AF1',
      referrer: INKQUESTS_WALLET,
    },
  ],
  // Part 1: S.E.X. A BOI and a LadyBOI are paired to birth a SmolBoi; the
  // pair stays in the wallet (locked, not transferred), so holding them
  // still passes after.
  'hold-boi': [
    {
      type: 'nft-holder',
      contract: '0x63FEbFa0a5474803F4261a1628763b1B2cC3AB83',
    },
  ],
  'hold-ladyboi': [
    {
      type: 'nft-holder',
      contract: '0xD4fF4Ab9286AfF65C89c9df61323E5994B5F78d1',
    },
  ],
  // Starting a S.E.X. event on its SexEngine (paid in ETH). The SmolBoi is
  // claimed later; starting is the user's move, so that's what counts.
  'sex-boi': [
    {
      type: 'contract-call',
      contracts: ['0x7f39e20CFbB415eF3425b56e90aA043be4641C28'],
      methods: [
        '0xebdc52ea', // startSex(uint256,uint256)
        '0x5c9a1acc', // startSexBatch(uint256[],uint256[])
      ],
    },
  ],
  // Part 2: Merge. Two SmolBois of the same level are merged into one.
  'hold-smolboi': [
    {
      type: 'nft-holder',
      contract: '0x17c700F1e302069eE01249aa4C2313371f993b57',
    },
  ],
  // Starting a merge on its MergeEngine. A merge is started, then finalized
  // once its randomness lands; starting is the user's move (and pays the
  // fee), so that's what counts.
  'merge-smolboi': [
    {
      type: 'contract-call',
      contracts: ['0x9E9999D8150a2ccf7C834D5BD7a1C40ed1EA8525'],
      methods: [
        '0x1374cadb', // startMerge(uint256,uint256,bool)
        '0xa1a87a3d', // startMergeBatch(uint256[],uint256[])
      ],
    },
  ],
  'any-daily-quest': [{ type: 'daily-quest-done' }],
  'visit-nado-arcade': [{ type: 'visit' }],
  'visit-inkverse': [{ type: 'visit' }],
  'x-like-repost': [{ type: 'x-like-repost' }],
  // Add a day here to run the quest again.
  'x-share-progress': [
    { type: 'x-share-progress', days: ['2026-11-11', '2026-11-19'] },
  ],

  'hold-templars-of-the-storm': [
    {
      type: 'nft-holder',
      contract: '0x46625E7de9894D83fca49E79cB53B5C25550cE99',
    },
  ],
  'hold-rekt-ink': [
    {
      type: 'nft-holder',
      contract: '0x25Aa78Ab6785A4b0aeFF5c170998992Fd958d43d',
    },
  ],
  // Many Bunnies are staked in their NFTStake contract, which still counts.
  'hold-ink-bunnies': [
    {
      type: 'nft-holder',
      contract: '0x4443970B315d3c08C2f962fe00770c52396AFDb7',
      stakedIn: [
        {
          kind: 'stake-ids',
          address: '0x058413de8D9c4B76df94CCefC6617ACc5BFE7C57',
        },
      ],
    },
  ],
  'hold-ink-hornet': [
    {
      type: 'nft-holder',
      contract: '0x4d243f15743f6df7c832fcd5ee9a3e8453d47a4b',
    },
  ],
  // Boinks staked in BoinkOGStake (its collection() is this contract)
  // still count.
  'hold-boink': [
    {
      type: 'nft-holder',
      contract: '0x3132e1e8c7a46638b2df26b9252ac5d88d9e04c5',
      stakedIn: [
        {
          kind: 'held-count',
          address: '0x318432e6b670a55Ad19cc052474362FE3D8Ad0d7',
        },
      ],
    },
  ],
  // Behind a minimal proxy; balanceOf goes through it.
  // INKverse (INKVRS), 1,000 one-of-one animated loops.
  'hold-inkverse': [
    {
      type: 'nft-holder',
      contract: '0xfffbd67f37e1e9fd9d9ebef9b687daa72a33da64',
    },
  ],
  'hold-eye-of-the-seeker': [
    {
      type: 'nft-holder',
      contract: '0x9234d821c10b72e09c594f882f1d5dacf2621006',
    },
  ],
  // InkySquad (ISQD), not on OpenSea yet.
  'hold-inky-squad': [
    {
      type: 'nft-holder',
      contract: '0xe4e5d5170ba5cae36d1876893d4b218e8ed19c91',
    },
  ],
};

// The n-th (0-based) 32-byte ABI word after the selector, or null.
const argWord = (input: string, n: number) => {
  const start = 10 + n * 64;
  return input.length >= start + 64 ? input.slice(start, start + 64) : null;
};

const firstArgAddress = (input: string) => {
  const word = argWord(input, 0);
  return word ? `0x${word.slice(24)}` : null;
};

// Contract, method and first argument: everything that needs no price.
const matchesCall = (spec: ContractCallSpec, tx: ExplorerTx) => {
  const to = tx.to.toLowerCase();
  const method = tx.methodId.toLowerCase();
  return (
    tx.isError === '0' &&
    spec.contracts.some((c) => c.toLowerCase() === to) &&
    (!spec.methods || spec.methods.some((m) => m.toLowerCase() === method)) &&
    (!spec.firstArg ||
      firstArgAddress(tx.input.toLowerCase()) === spec.firstArg.toLowerCase())
  );
};

const txAmount = (min: MinUsd, tx: ExplorerTx) => {
  if (min.amountFrom === 'value') return BigInt(tx.value || '0');
  const word = argWord(tx.input, 1);
  return word ? BigInt(`0x${word}`) : 0n;
};

// amount / 10^decimals * price / 1e8 >= usd, in integers (cents).
const worthAtLeast = (
  amount: bigint,
  decimals: number,
  price: bigint,
  usd: number,
) =>
  amount * price * 100n >=
  BigInt(Math.round(usd * 100)) * 10n ** BigInt(decimals) * USD_PRICE_UNIT;

const meetsMinimum = async (min: MinUsd, tx: ExplorerTx, priceOf: PriceOf) => {
  const price = min.pegged ? USD_PRICE_UNIT : await priceOf(min.asset);
  return worthAtLeast(txAmount(min, tx), min.decimals, price, min.usd);
};

// A swap is worth `usd` if either side is: its USD₮0 at exactly $1 (like
// the Tydro USDT quest), or its WETH at the oracle price.
const swapWorthAtLeast = async (
  value: SwapValue | null,
  usd: number,
  priceOf: PriceOf,
) => {
  if (!value) return false;
  if (worthAtLeast(value.usdt0, 6, USD_PRICE_UNIT, usd)) return true;
  if (value.weth === 0n) return false;
  return worthAtLeast(value.weth, 18, await priceOf(WETH), usd);
};

const txMatches = async (
  spec: VerifierSpec,
  tx: ExplorerTx,
  priceOf: PriceOf,
) => {
  if (spec.type === 'contract-call') {
    if (!matchesCall(spec, tx)) return false;
    return !spec.minUsd || meetsMinimum(spec.minUsd, tx, priceOf);
  }
  if (spec.type === 'dex-swap') {
    return swapWorthAtLeast(SWAP_VALUE_OF[spec.dex](tx), spec.minUsd, priceOf);
  }
  // Holding and bridge specs aren't about the user's own transactions.
  return false;
};

// CoW sells and buys native ETH under this placeholder address.
const NATIVE_ETH = '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee';

// More dollars a stock buy can be paid in, 6 decimals like USD₮0.
const STOCK_STABLES = [
  '0x2d270e6886d130d724215a266106e6832161eaed', // USDC
  '0xe343167631d89b6ffc58b88d6b7fb0228795491d', // USDG (Global Dollar)
];

// What a settled CoW order swapped in WETH (ETH counts as WETH) and USD₮0
// (and USDC and USDG when `withStables`, at $1); null when it isn't
// settled.
const cowOrderValue = (
  order: CowOrder,
  withStables: boolean,
): SwapValue | null => {
  if (order.status !== 'fulfilled') return null;
  const value: SwapValue = { weth: 0n, usdt0: 0n };
  const sides = [
    [order.sellToken, order.executedSellAmount],
    [order.buyToken, order.executedBuyAmount],
  ] as const;
  for (const [token, amount] of sides) {
    const t = token.toLowerCase();
    if (t === WETH.toLowerCase() || t === NATIVE_ETH)
      value.weth = BigInt(amount);
    if (
      t === USDT0.toLowerCase() ||
      (withStables && STOCK_STABLES.includes(t))
    ) {
      value.usdt0 = BigInt(amount);
    }
  }
  return value;
};

// The first of the user's CoW orders (newest first, as the API returns
// them) placed since `since` that completes the quest, or undefined.
export const findCowSwap = async (
  spec: CowSwapSpec,
  orders: CowOrder[],
  since: Date,
  priceOf: PriceOf,
) => {
  const buys = spec.buys?.toLowerCase();
  for (const order of orders) {
    if (Date.parse(order.creationDate) < since.getTime()) continue;
    if (buys && order.buyToken.toLowerCase() !== buys) continue;
    const value = cowOrderValue(order, Boolean(buys));
    if (await swapWorthAtLeast(value, spec.minUsd, priceOf)) return order;
  }
  return undefined;
};

// The first transaction (newest first, as the explorer returns them) that
// completes the quest. Prices are only looked up for calls that otherwise
// match.
export const findMatchingTx = async (
  specs: VerifierSpec[],
  txs: ExplorerTx[],
  priceOf: PriceOf,
) => {
  for (const tx of txs) {
    for (const spec of specs) {
      if (await txMatches(spec, tx, priceOf)) return tx;
    }
  }
  return undefined;
};

// The Ink transaction hash of a Relay request that completes the quest, or
// null. The caller still confirms that transaction onchain.
// Dollars a Relay request moved, from the currency it delivered (or sent):
// ETH or WETH at `ethUsd`, a dollar stablecoin at $1, anything else 0, as
// its value can't be told. Relay's API no longer gives a USD amount.
const RELAY_ETH = new Set([
  '0x0000000000000000000000000000000000000000',
  NATIVE_ETH,
  WETH.toLowerCase(),
]);
const RELAY_DOLLARS = new Set([
  'USDC',
  'USDC.E',
  'USDT',
  'USDT0',
  'USD₮0',
  'USDG',
  'DAI',
]);
export const relayAmountUsd = (
  received: RelayRequest['received'],
  ethUsd: number,
) => {
  if (!received) return 0;
  const amount = Number(
    formatUnits(BigInt(received.amount), received.decimals),
  );
  if (RELAY_ETH.has(received.address.toLowerCase())) return amount * ethUsd;
  if (RELAY_DOLLARS.has(received.symbol.toUpperCase())) return amount;
  return 0;
};

export const matchingRelayBridge = (
  spec: RelayBridgeSpec,
  request: RelayRequest,
  user: string,
  since: Date,
  ethUsd: number,
) => {
  const origin = request.inTxs[0]?.chainId;
  const inkTx = request.outTxs.find((t) => t.chainId === ink.id);
  const usd = relayAmountUsd(request.received, ethUsd);
  const ok =
    request.status === 'success' &&
    request.recipient?.toLowerCase() === user.toLowerCase() &&
    origin !== undefined &&
    spec.fromChains.includes(origin) &&
    Date.parse(request.createdAt) >= since.getTime() &&
    usd >= spec.minUsd;
  return ok && inkTx ? (inkTx.hash as Hex) : null;
};

// The share of a USD minimum that passes when it's valued at a token's
// price (a token buy, a token holding): $0.95 of $1, $9.50 of $10. Fees,
// slippage and a lagging price leave an exact buy a few cents short.
export const PRICE_TOLERANCE = 0.95;

// The first transfer (newest first, as the explorer returns them) from a
// contract that buys at least `spec.minUsd`: worth that at `usdPrice`, or
// paid for with that much ETH (`paidUsd` of its transaction). The ETH side
// matters: fees, slippage and a lagging token price leave a $1 buy short
// of $1 of tokens. Even the ETH can come out a few cents short when the
// DEX prices ETH above our oracle, so 95% of the minimum is enough; the
// same goes for `minAmount`, for slippage. Its
// transaction hash, or null. `transfers` are the ones the user received
// during the quest's window.
export const findTokenBuy = async (
  spec: TokenBuySpec,
  transfers: ExplorerTokenTransfer[],
  usdPrice: number,
  isContract: (address: Address) => Promise<boolean>,
  paidUsd: (hash: Hex) => Promise<number>,
  // Whether the user sent this transaction to one of `spec.via`; only asked when
  // the spec has one.
  sentVia: (hash: Hex) => Promise<boolean> = () => Promise.resolve(true),
) => {
  const token = spec.token.toLowerCase();
  const enough =
    ('minAmount' in spec ? spec.minAmount : spec.minUsd) * PRICE_TOLERANCE;
  for (const t of transfers) {
    if (t.contractAddress.toLowerCase() !== token) continue;
    // From a contract (a pool, router or aggregator), or from Relay's
    // solver, which fills cross-chain buys with a plain transfer.
    const from = t.from.toLowerCase();
    if (spec.notFrom?.some((a) => a.toLowerCase() === from)) continue;
    if (from !== RELAY_SOLVER && !(await isContract(t.from as Address))) {
      continue;
    }
    if (spec.via && !(await sentVia(t.hash))) continue;
    const amount = Number(formatUnits(BigInt(t.value), Number(t.tokenDecimal)));
    if ('minAmount' in spec) {
      if (amount >= enough) return t.hash;
      continue;
    }
    if (amount * usdPrice >= enough) return t.hash;
    if ((await paidUsd(t.hash)) >= enough) return t.hash;
  }
  return null;
};

// The verifier with every amount check set to `usd` (a quest's own
// minimum, e.g. its $5 variant); null keeps the verifier's defaults.
export const withMinUsd = (
  specs: VerifierSpec[],
  usd: number | null,
): VerifierSpec[] =>
  usd === null
    ? specs
    : specs.map((spec) => {
        if (spec.type === 'contract-call' && spec.minUsd) {
          return { ...spec, minUsd: { ...spec.minUsd, usd } };
        }
        if (
          spec.type === 'relay-bridge' ||
          spec.type === 'dex-swap' ||
          spec.type === 'nado-perp-volume' ||
          spec.type === 'token-buy' ||
          spec.type === 'cow-swap'
        ) {
          return 'minAmount' in spec ? spec : { ...spec, minUsd: usd };
        }
        return spec;
      });

// The minimum a verifier asks for, for messages; null if it has no amount
// check (e.g. a GM).
export const minUsdOf = (specs: VerifierSpec[]): number | null => {
  for (const spec of specs) {
    if (spec.type === 'contract-call' && spec.minUsd) return spec.minUsd.usd;
    if (
      spec.type === 'relay-bridge' ||
      spec.type === 'dex-swap' ||
      spec.type === 'nado-perp-volume' ||
      spec.type === 'token-buy' ||
      spec.type === 'cow-swap'
    ) {
      return 'minAmount' in spec ? null : spec.minUsd;
    }
  }
  return null;
};

// What kind of task a quest is, for the frontend's buttons: follow on X,
// hold an NFT or tokens, stake tokens, do a daily quest, open a page, or some onchain
// action.
export type TaskType =
  | 'x-follow'
  | 'nft-holder'
  | 'token-holder'
  | 'token-stake'
  | 'daily-quest'
  | 'visit'
  | 'x-post'
  | 'x-share'
  | 'telegram-join'
  | 'onchain';

export const taskTypeOf = (verifier: string | null): TaskType => {
  const type = verifier ? VERIFIERS[verifier]?.[0]?.type : undefined;
  if (type === 'x-follow') return 'x-follow';
  if (type === 'nft-holder') return 'nft-holder';
  if (type === 'token-holder') return 'token-holder';
  if (type === 'token-stake') return 'token-stake';
  if (type === 'daily-quest-done') return 'daily-quest';
  if (type === 'visit') return 'visit';
  if (type === 'x-like-repost') return 'x-post';
  if (type === 'x-share-progress') return 'x-share';
  if (type === 'telegram-member') return 'telegram-join';
  return 'onchain';
};

// The ERC-20 a quest is about (bought, held, staked, or bought on CoW), so the app
// can offer its contract address to copy; null for every other quest.
export const tokenOf = (verifier: string | null): Address | null => {
  const spec = verifier ? VERIFIERS[verifier]?.[0] : undefined;
  if (
    spec?.type === 'token-buy' ||
    spec?.type === 'token-holder' ||
    spec?.type === 'token-stake'
  ) {
    return spec.token;
  }
  if (spec?.type === 'cow-swap') return spec.buys ?? null;
  return null;
};

// Checks that aren't an onchain action by the user; they don't count for
// referral rewards.
export const isOffchain = (specs: VerifierSpec[]) =>
  specs.every(
    (s) =>
      s.type === 'x-follow' ||
      s.type === 'daily-quest-done' ||
      s.type === 'visit' ||
      s.type === 'x-like-repost' ||
      s.type === 'x-share-progress' ||
      s.type === 'telegram-member',
  );

// Checks that only read what the wallet holds or has staked right now, with no action of
// the user's behind them.
const HOLDING_TYPES = new Set([
  'nft-holder',
  'token-holder',
  'token-stake',
  'referrer',
]);

// Quests done by an onchain action of the user's own: a swap, buy, supply,
// bridge, futures trade or contract call. Not holding checks, nor anything
// offchain. Counted by check type, as CoW and Nado completions have no
// transaction hash of the user's own.
export const isOnchainAction = (specs: VerifierSpec[]) =>
  !isOffchain(specs) && specs.every((s) => !HOLDING_TYPES.has(s.type));

export const ONCHAIN_ACTION_VERIFIERS = Object.keys(VERIFIERS).filter((key) =>
  isOnchainAction(VERIFIERS[key]),
);

// The daily "like & repost the post of the day" quest, which lives outside
// the rotation.
export const isPostOfTheDay = (verifier: string | null) =>
  taskTypeOf(verifier) === 'x-post';

// The UTC days a daily quest with its own days ("share your progress",
// the daily Telegram join) is on; null for every other quest.
export const questDaysOf = (verifier: string | null) => {
  const spec = verifier ? VERIFIERS[verifier]?.[0] : undefined;
  return spec && 'days' in spec && spec.days ? spec.days : null;
};

// Daily quests outside the rotation, shown on their own days: "like &
// repost" (days with a post) and those that list their days.
export const isOutsideRotation = (verifier: string | null) =>
  isPostOfTheDay(verifier) || questDaysOf(verifier) !== null;
