import { isAddress, parseUnits } from 'viem';
import type { Address } from 'viem';
import type { ExplorerTokenTransfer, ExplorerTx } from './explorer.client';
import type { CowOrder } from './cow.client';
import type { RelayRequest } from './relay.client';
import { UNISWAP_UNIVERSAL_ROUTERS } from './swap';
import {
  V4_ETH_TO_USDT0,
  V4_ETH_TO_USDT0_VALUE,
  V4_USDT0_TO_ETH,
} from './swap.fixtures';
import {
  findCowSwap,
  findMatchingTx,
  findTokenBuy,
  isOffchain,
  isOnchainAction,
  matchingRelayBridge,
  minUsdOf,
  taskTypeOf,
  tokenOf,
  withMinUsd,
  USD_PRICE_UNIT,
  VERIFIERS,
  type TokenBuySpec,
  type VerifierSpec,
} from './verifiers';

const POOL = '0x2816cf15f6d2a220e789aa011d5ee4eb6c47feba';
const GATEWAY = '0xde090efcd6ef4b86792e2d84e55a5fa8d49d25d2';
const WETH = '4200000000000000000000000000000000000006';
const USDT = '0200c29006150606b650577bbe7b6248f58470c1';
const USDT_ADDR = '0200c29006150606b650577bbe7b6248f58470c1';
const USDC = '2d270e6886d130d724215a266106e6832161eaed';

const ETH_USD = 2500n;
// 1 ETH = $2500, so $1 is 0.0004 ETH; USDT is pegged and never priced.
const prices = jest.fn((asset: Address) => {
  if (asset.toLowerCase() === `0x${WETH}`) {
    return Promise.resolve(ETH_USD * USD_PRICE_UNIT);
  }
  return Promise.reject(new Error(`unexpected price lookup for ${asset}`));
});

const word = (hex: string) => hex.padStart(64, '0');
const tx = (
  to: string,
  input: string,
  { isError = '0', value = '0' } = {},
): ExplorerTx => ({
  hash: '0x00',
  from: '0x0000000000000000000000000000000000000001',
  to,
  methodId: input.slice(0, 10),
  input,
  value,
  isError,
  timeStamp: '0',
});
const supply = (asset: string, amount: bigint) =>
  `0x617ba037${word(asset)}${word(amount.toString(16))}${word('1')}${word('0')}`;
const depositEth = `0x474cf53d${word(POOL.slice(2))}${word('1')}${word('0')}`;

const ETH = 10n ** 18n;
const USDT_UNIT = 10n ** 6n;

const matches = async (specs: VerifierSpec[], t: ExplorerTx) =>
  (await findMatchingTx(specs, [t], prices)) === t;

describe('tydro-supply-weth', () => {
  const specs = VERIFIERS['tydro-supply-weth'];

  it('accepts $1 of WETH supplied to the pool', async () => {
    expect(await matches(specs, tx(POOL, supply(WETH, ETH / 2500n)))).toBe(
      true,
    );
  });

  it('rejects less than $1 of WETH', async () => {
    expect(await matches(specs, tx(POOL, supply(WETH, ETH / 2500n - 1n)))).toBe(
      false,
    );
  });

  it('accepts $1 of ETH through the gateway, read from tx value', async () => {
    const t = tx(GATEWAY, depositEth, { value: (ETH / 2500n).toString() });
    expect(await matches(specs, t)).toBe(true);
  });

  it('rejects dust ETH through the gateway', async () => {
    const t = tx(GATEWAY, depositEth, { value: '1000' });
    expect(await matches(specs, t)).toBe(false);
  });

  it('rejects supplying another asset, whatever the amount', async () => {
    expect(await matches(specs, tx(POOL, supply(USDC, 10n ** 12n)))).toBe(
      false,
    );
  });

  it('rejects other pool calls, e.g. withdraw(WETH)', async () => {
    const withdraw = `0x69328dec${word(WETH)}${word(ETH.toString(16))}${word('1')}`;
    expect(await matches(specs, tx(POOL, withdraw))).toBe(false);
  });

  it('rejects a failed transaction', async () => {
    const t = tx(POOL, supply(WETH, ETH), { isError: '1' });
    expect(await matches(specs, t)).toBe(false);
  });

  it('rejects calldata too short to hold the amount', async () => {
    expect(await matches(specs, tx(POOL, `0x617ba037${word(WETH)}`))).toBe(
      false,
    );
  });

  it('skips a small supply and finds a big enough one later', async () => {
    const small = tx(POOL, supply(WETH, 1n));
    const big = tx(POOL, supply(WETH, ETH));
    expect(await findMatchingTx(specs, [small, big], prices)).toBe(big);
  });
});

describe('tydro-supply-usdt', () => {
  const specs = VERIFIERS['tydro-supply-usdt'];

  it('accepts exactly 1 USDT, pegged at $1 without an oracle call', async () => {
    prices.mockClear();
    expect(await matches(specs, tx(POOL, supply(USDT, USDT_UNIT)))).toBe(true);
    expect(prices).not.toHaveBeenCalled();
  });

  it('rejects 0.99 USDT', async () => {
    expect(
      await matches(specs, tx(POOL, supply(USDT, (USDT_UNIT * 99n) / 100n))),
    ).toBe(false);
  });

  it('rejects WETH and ETH through the gateway', async () => {
    expect(await matches(specs, tx(POOL, supply(WETH, ETH)))).toBe(false);
    const t = tx(GATEWAY, depositEth, { value: ETH.toString() });
    expect(await matches(specs, t)).toBe(false);
  });
});

describe('tydro-supply-usdc', () => {
  const specs = VERIFIERS['tydro-supply-usdc'];

  // A real supply of 1.545433 USDC: 0x60e8abd7…0fe6.
  const REAL_SUPPLY =
    '0x617ba0370000000000000000000000002d270e6886d130d724215a266106e6832161eaed00000000000000000000000000000000000000000000000000000000001794d900000000000000000000000099014f787fa9b21112194e9c8c0a3e4a22d3367000000000000000000000000000000000000000000000000000000000000022e9';

  it('accepts a real $1.55 supply for $1, but not for $5', async () => {
    const t = tx(POOL, REAL_SUPPLY);
    expect(await matches(specs, t)).toBe(true);
    expect(await matches(withMinUsd(specs, 5), t)).toBe(false);
  });

  it('rejects 0.99 USDC, and other assets', async () => {
    const cents99 = (USDT_UNIT * 99n) / 100n;
    expect(await matches(specs, tx(POOL, supply(USDC, cents99)))).toBe(false);
    expect(await matches(specs, tx(POOL, supply(USDT, USDT_UNIT)))).toBe(false);
    expect(await matches(specs, tx(POOL, supply(WETH, ETH)))).toBe(false);
  });
});

describe('ink-gm', () => {
  it('matches a plain gm() with no amount check', async () => {
    const t = tx('0x14aec24ce62258fecde22e928d8f37dd47165d4f', '0xc0129d43');
    expect(await matches(VERIFIERS['ink-gm'], t)).toBe(true);
  });
});

describe('ink-gm-to-inkquests', () => {
  const GM = '0x14aec24ce62258fecde22e928d8f37dd47165d4f';
  const US = '99014f787fa9b21112194e9c8c0a3e4a22d33670';
  const SOMEONE = '1111111111111111111111111111111111111111';
  const specs = VERIFIERS['ink-gm-to-inkquests'];

  it('matches gmTo, gmUnlimitedTo and gmPlusTo sent to us', async () => {
    for (const selector of ['0xe884624b', '0xe9c1b8bb', '0x96c32612']) {
      expect(await matches(specs, tx(GM, selector + word(US)))).toBe(true);
    }
  });

  it('rejects GMs to someone else, by an agent, or without a recipient', async () => {
    expect(await matches(specs, tx(GM, '0xe884624b' + word(SOMEONE)))).toBe(
      false,
    );
    // agentGmTo(address)
    expect(await matches(specs, tx(GM, '0xbae80488' + word(US)))).toBe(false);
    // gm()
    expect(await matches(specs, tx(GM, '0xc0129d43'))).toBe(false);
  });
});

describe('relay-bridge-to-ink', () => {
  const [spec] = VERIFIERS['relay-bridge-to-ink'];
  if (spec.type !== 'relay-bridge') throw new Error('unexpected spec type');
  const USER = '0x00000000000000000000000000000000000000Aa';
  const since = new Date('2026-09-28T00:00:00Z');
  const ETH_USD = 2000;
  // `usd` of USDC delivered on Ink.
  const request = (
    over: Partial<RelayRequest> = {},
    usd = '5',
    origin = 8453,
  ): RelayRequest => ({
    id: '0x1',
    status: 'success',
    user: USER,
    recipient: USER,
    createdAt: '2026-09-28T10:00:00Z',
    inTxs: [{ chainId: origin, hash: '0xorigin' }],
    outTxs: [{ chainId: 57073, hash: '0xinktx' }],
    received: {
      address: '0x2d270e6886d130d724215a266106e6832161eaed',
      symbol: 'USDC',
      decimals: 6,
      amount: String(Math.round(Number(usd) * 1e6)),
    },
    ...over,
  });
  const match = (r: RelayRequest) =>
    matchingRelayBridge(spec, r, USER, since, ETH_USD);

  it('prices ETH delivered at the oracle price', () => {
    const eth = (wei: bigint) =>
      request({
        received: {
          address: '0x0000000000000000000000000000000000000000',
          symbol: 'ETH',
          decimals: 18,
          amount: wei.toString(),
        },
      });
    // 0.0005 ETH at $2,000 is $1; 0.0004 ETH is $0.80.
    expect(match(eth(500_000_000_000_000n))).toBe('0xinktx');
    expect(match(eth(400_000_000_000_000n))).toBeNull();
  });

  it("rejects a token it can't price, and a request that says nothing", () => {
    const meme = request({
      received: {
        address: '0x1111111111111111111111111111111111111111',
        symbol: 'MEME',
        decimals: 18,
        amount: (10n ** 30n).toString(),
      },
    });
    expect(match(meme)).toBeNull();
    expect(match(request({ received: null }))).toBeNull();
  });

  it('returns the Ink tx of a successful $1+ bridge to the user', () => {
    expect(match(request())).toBe('0xinktx');
    expect(match(request({}, '1'))).toBe('0xinktx');
  });

  it('accepts Ethereum, Base, Arbitrum and Robinhood Chain', () => {
    for (const chain of [1, 8453, 42161, 4663]) {
      expect(match(request({}, '5', chain))).toBe('0xinktx');
    }
  });

  it('rejects other origin chains', () => {
    expect(match(request({}, '5', 10))).toBeNull();
  });

  it('rejects less than $1', () => {
    expect(match(request({}, '0.99'))).toBeNull();
  });

  it('rejects unfinished, failed or refunded bridges', () => {
    for (const status of ['pending', 'failure', 'refund']) {
      expect(match(request({ status }))).toBeNull();
    }
  });

  it('rejects a bridge to someone else, even if the user sent it', () => {
    expect(
      match(
        request({ recipient: '0x00000000000000000000000000000000000000Bb' }),
      ),
    ).toBeNull();
  });

  it('accepts a bridge received from another wallet, any address case', () => {
    expect(
      match(
        request({
          user: '0x00000000000000000000000000000000000000cc',
          recipient: USER.toLowerCase(),
        }),
      ),
    ).toBe('0xinktx');
  });

  it('rejects bridges from before today', () => {
    expect(match(request({ createdAt: '2026-09-27T23:59:59Z' }))).toBeNull();
  });
});

describe('withMinUsd', () => {
  it('sets the amount on every amount check and keeps the rest', () => {
    for (const key of [
      'tydro-supply-weth',
      'tydro-supply-usdt',
      'tydro-supply-usdc',
      'uniswap-swap',
      'velodrome-swap',
      'relay-bridge-to-ink',
    ]) {
      const specs = withMinUsd(VERIFIERS[key], 10);
      expect(minUsdOf(specs)).toBe(10);
      expect(minUsdOf(VERIFIERS[key])).toBe(1);
    }
  });

  it('has no minimum for verifiers without amounts', () => {
    expect(minUsdOf(VERIFIERS['ink-gm'])).toBeNull();
    expect(minUsdOf(VERIFIERS['ink-gm-to-inkquests'])).toBeNull();
  });

  it('leaves verifiers without amounts, and null, untouched', () => {
    expect(withMinUsd(VERIFIERS['ink-gm'], 5)).toEqual(VERIFIERS['ink-gm']);
    expect(withMinUsd(VERIFIERS['uniswap-swap'], null)).toBe(
      VERIFIERS['uniswap-swap'],
    );
  });

  it('a $10 supply quest rejects $5 and accepts $10', async () => {
    const specs = withMinUsd(VERIFIERS['tydro-supply-usdt'], 10);
    const usdt = (units: bigint) =>
      tx(POOL, supply(USDT_ADDR, units * 10n ** 6n));
    expect(await matches(specs, usdt(5n))).toBe(false);
    expect(await matches(specs, usdt(10n))).toBe(true);
  });
});

describe('task types', () => {
  it('treats opening a page as a visit that pays no referral reward', () => {
    expect(taskTypeOf('visit-nado-arcade')).toBe('visit');
    expect(isOffchain(VERIFIERS['visit-nado-arcade'])).toBe(true);
  });

  it('counts a Nado futures trade as an onchain action for referrals', () => {
    expect(taskTypeOf('nado-perp-trade')).toBe('onchain');
    expect(isOffchain(VERIFIERS['nado-perp-trade'])).toBe(false);
  });
});

describe('uniswap-swap', () => {
  const [ROUTER] = UNISWAP_UNIVERSAL_ROUTERS;
  // A real 5.066669 USD₮0 -> ETH swap through a V4 pool (same UniversalRouter
  // encoding as Uniswap's), so no ETH was sent with it.
  const usdtToEth = tx(ROUTER, V4_USDT0_TO_ETH);

  it('counts USD₮0 paid into a V4 swap at $1', async () => {
    expect(
      await matches(withMinUsd(VERIFIERS['uniswap-swap'], 5), usdtToEth),
    ).toBe(true);
  });

  it('still needs the full amount', async () => {
    expect(
      await matches(withMinUsd(VERIFIERS['uniswap-swap'], 10), usdtToEth),
    ).toBe(false);
  });

  it('a swap worth $0.05 in ETH misses the $1 tier', async () => {
    const small = tx(ROUTER, V4_ETH_TO_USDT0, {
      value: V4_ETH_TO_USDT0_VALUE.toString(),
    });
    expect(await matches(VERIFIERS['uniswap-swap'], small)).toBe(false);
  });
});

describe('buy-anita', () => {
  const [spec] = VERIFIERS['buy-anita'];
  if (spec.type !== 'token-buy') throw new Error('unexpected spec type');
  const ANITA = '0x0606fc632ee812ba970af72f8489baaa443c4b98';
  const POOL = '0x00000000000000000000000000000000000000c0';
  const FRIEND = '0x00000000000000000000000000000000000000f0';
  // $0.001 a token, so $1 is 1000 tokens.
  const PRICE = 0.001;
  const isContract = (address: Address) =>
    Promise.resolve(address.toLowerCase() === POOL);
  const transfer = (
    tokens: bigint,
    over: Partial<ExplorerTokenTransfer> = {},
  ): ExplorerTokenTransfer => ({
    hash: '0xbuy',
    from: POOL,
    to: '0x00000000000000000000000000000000000000aa',
    contractAddress: ANITA,
    value: (tokens * ETH).toString(),
    tokenDecimal: '18',
    timeStamp: '0',
    ...over,
  });
  // The USD of ETH the user sent with each transaction; none by default.
  const find = (
    transfers: ExplorerTokenTransfer[],
    paid: Record<string, number> = {},
  ) =>
    findTokenBuy(spec, transfers, PRICE, isContract, (hash) =>
      Promise.resolve(paid[hash] ?? 0),
    );

  it('accepts $1 of the token received from a contract', async () => {
    expect(await find([transfer(1000n)])).toBe('0xbuy');
  });

  it('accepts $0.95, a few cents short of $1', async () => {
    expect(await find([transfer(950n)])).toBe('0xbuy');
    expect(await find([transfer(10n)], { '0xbuy': 0.95 })).toBe('0xbuy');
  });

  it('rejects less than $0.95, of tokens and of ETH paid', async () => {
    expect(await find([transfer(949n)])).toBeNull();
    expect(await find([transfer(949n)], { '0xbuy': 0.94 })).toBeNull();
  });

  // A real $1 buy on a launchpad DEX: fees and the explorer's price put the
  // tokens at $0.996.
  it('accepts $1 of ETH paid even when the tokens come out short', async () => {
    expect(await find([transfer(996n)], { '0xbuy': 1 })).toBe('0xbuy');
  });

  it('rejects the token sent from another wallet', async () => {
    expect(await find([transfer(5000n, { from: FRIEND })])).toBeNull();
  });

  it('ignores what a notFrom contract sends, however much', async () => {
    const dropped = { ...spec, notFrom: [POOL as Address] };
    expect(
      await findTokenBuy(
        dropped,
        [transfer(10n ** 6n)],
        PRICE,
        isContract,
        () => Promise.resolve(0),
      ),
    ).toBeNull();
  });

  // A buy paid on another chain through Relay: its solver sends the token.
  it("accepts the token from Relay's solver", async () => {
    const solver = '0xf70da97812cb96acdf810712aa562db8dfa3dbef';
    expect(await find([transfer(1000n, { from: solver })])).toBe('0xbuy');
  });

  it('rejects another token, whatever the amount', async () => {
    expect(
      await find([transfer(10n ** 9n, { contractAddress: `0x${USDC}` })]),
    ).toBeNull();
  });

  it('skips a small buy and finds a big enough one later', async () => {
    expect(
      await find([
        transfer(10n, { hash: '0xsmall' }),
        transfer(2000n, { hash: '0xbig' }),
      ]),
    ).toBe('0xbig');
  });

  it('is an onchain task with a $1 minimum', () => {
    expect(taskTypeOf('buy-anita')).toBe('onchain');
    expect(isOffchain(VERIFIERS['buy-anita'])).toBe(false);
    expect(minUsdOf(VERIFIERS['buy-anita'])).toBe(1);
  });

  describe('through a router (The Deep)', () => {
    const [deep] = VERIFIERS['deep-buy-wnvdax'];
    if (deep.type !== 'token-buy') throw new Error('unexpected spec type');
    const viaSpec = { ...deep, token: ANITA as Address };
    // No explorer price, as for the wrapped xStocks: only what was paid.
    const findVia = (
      transfers: ExplorerTokenTransfer[],
      paid: Record<string, number>,
      viaRouter: Record<string, boolean>,
    ) =>
      findTokenBuy(
        viaSpec,
        transfers,
        0,
        isContract,
        (hash) => Promise.resolve(paid[hash] ?? 0),
        (hash) => Promise.resolve(viaRouter[hash] ?? false),
      );

    it('accepts a buy sent to the router, valued by what was paid', async () => {
      expect(
        await findVia([transfer(1n)], { '0xbuy': 1.98 }, { '0xbuy': true }),
      ).toBe('0xbuy');
    });

    it('rejects a buy through another contract', async () => {
      expect(
        await findVia([transfer(1n)], { '0xbuy': 5 }, { '0xbuy': false }),
      ).toBeNull();
    });

    it('rejects less than $0.95 paid', async () => {
      expect(
        await findVia([transfer(1n)], { '0xbuy': 0.5 }, { '0xbuy': true }),
      ).toBeNull();
    });

    it('takes any OTO buy, from $1, with no router', () => {
      const [spec] = VERIFIERS['buy-oto'];
      expect(spec).toMatchObject({
        type: 'token-buy',
        token: '0x0e04Ca25B5cd15047946d89E21cBcDBaE43A323B',
      });
      expect('via' in spec).toBe(false);
      expect(minUsdOf(withMinUsd(VERIFIERS['buy-oto'], 3))).toBe(3);
      expect(isOnchainAction(VERIFIERS['buy-oto'])).toBe(true);
    });

    it('takes any buy of the Sentry and Hookit community tokens', () => {
      const tokens = {
        'buy-hornet': '0x33bd4905d53472C0dCcFBc0f04665537127E9250',
        'buy-mcq': '0xc5366Ff5961f147c019b7Dbea2906086a4D654f5',
        'buy-inkcels': '0x856F113a919221191CD95FB684e938674ac48A10',
        'buy-inkat': '0x2478725Cd920133Ab3D52c81C3143a4353877c68',
      };
      for (const [verifier, token] of Object.entries(tokens)) {
        const specs = VERIFIERS[verifier];
        expect(specs).toEqual([{ type: 'token-buy', token, minUsd: 1 }]);
        expect(minUsdOf(withMinUsd(specs, 3))).toBe(3);
        expect(isOnchainAction(specs)).toBe(true);
      }
    });

    it('checks QUOTRON buys through Calamari, from $1', () => {
      const [spec] = VERIFIERS['calamari-buy-quotron'];
      expect(spec).toMatchObject({
        type: 'token-buy',
        token: '0xfe858a0Dd13DB45Cc11E89902B44e139865e2012',
        // The router Calamari's app uses, and the one its docs list.
        via: [
          '0xDD6609FcE74BcD9093b0f1BED0d6Cb9F637FF798',
          '0x88B60D8d91457C297D50f3739481Db10c9097e5C',
        ],
      });
      expect(minUsdOf(VERIFIERS['calamari-buy-quotron'])).toBe(1);
      expect(minUsdOf(withMinUsd(VERIFIERS['calamari-buy-quotron'], 10))).toBe(
        10,
      );
      expect(isOnchainAction(VERIFIERS['calamari-buy-quotron'])).toBe(true);
    });

    it('has one onchain $1 quest per stock', () => {
      for (const symbol of ['wtslax', 'wnvdax', 'waaplx', 'wantx']) {
        const specs = VERIFIERS[`deep-buy-${symbol}`];
        expect(specs).toHaveLength(1);
        expect(taskTypeOf(`deep-buy-${symbol}`)).toBe('onchain');
        expect(isOnchainAction(specs)).toBe(true);
        expect(minUsdOf(specs)).toBe(1);
      }
    });
  });
});

describe('cow-swap', () => {
  const [spec] = VERIFIERS['cow-swap'];
  if (spec.type !== 'cow-swap') throw new Error('unexpected spec type');
  const since = new Date('2026-11-04T00:00:00Z');
  const NATIVE_ETH = '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee';
  const order = (over: Partial<CowOrder> = {}): CowOrder => ({
    uid: '0xorder',
    status: 'fulfilled',
    creationDate: '2026-11-04T06:45:08Z',
    sellToken: `0x${USDT}`,
    buyToken: `0x${WETH}`,
    executedSellAmount: String(USDT_UNIT),
    executedBuyAmount: '0',
    ...over,
  });
  const find = (o: CowOrder) => findCowSwap(spec, [o], since, prices);

  it('accepts a settled swap selling 1 USD₮0', async () => {
    expect(await find(order())).toBeDefined();
  });

  it('accepts $1 of ETH sold or WETH bought, at the oracle price', async () => {
    const dollar = (ETH / ETH_USD).toString();
    expect(
      await find(
        order({
          sellToken: NATIVE_ETH,
          executedSellAmount: dollar,
          buyToken: `0x${USDC}`,
        }),
      ),
    ).toBeDefined();
    expect(
      await find(order({ sellToken: `0x${USDC}`, executedBuyAmount: dollar })),
    ).toBeDefined();
  });

  it('rejects less than $1', async () => {
    expect(
      await find(order({ executedSellAmount: String(USDT_UNIT - 1n) })),
    ).toBeUndefined();
  });

  it('rejects unsettled orders and orders from before today', async () => {
    for (const status of ['open', 'cancelled', 'expired']) {
      expect(await find(order({ status }))).toBeUndefined();
    }
    expect(
      await find(order({ creationDate: '2026-11-03T23:59:59Z' })),
    ).toBeUndefined();
  });

  it('rejects swaps with neither ETH nor USD₮0, whatever the amount', async () => {
    expect(
      await find(
        order({
          sellToken: `0x${USDC}`,
          buyToken: '0x0000000000000000000000000000000000000abc',
          executedSellAmount: String(1000n * USDT_UNIT),
        }),
      ),
    ).toBeUndefined();
  });
});

describe('cow-buy-wspyx', () => {
  const [spec] = VERIFIERS['cow-buy-wspyx'];
  if (spec.type !== 'cow-swap') throw new Error('unexpected spec type');
  const since = new Date('2026-11-04T00:00:00Z');
  const WSPYX = '0xe7e553cd128f0011777323a0b44a7b96ea1cb540';
  const USDG = '0xe343167631d89b6ffc58b88d6b7fb0228795491d';
  const WTSLAX = '0xc3fdbe3a68ee5de461d30415a8165cf9aefe1171';
  const order = (over: Partial<CowOrder> = {}): CowOrder => ({
    uid: '0xorder',
    status: 'fulfilled',
    creationDate: '2026-11-04T08:00:00Z',
    sellToken: `0x${USDC}`,
    buyToken: WSPYX,
    executedSellAmount: String(5n * USDT_UNIT),
    executedBuyAmount: '6600000000000000',
    ...over,
  });
  const find = (o: CowOrder) => findCowSwap(spec, [o], since, prices);

  it('accepts $5 of wSPYx bought with USDC', async () => {
    expect(await find(order())).toBeDefined();
  });

  it('accepts $5 bought with USDG, ETH or USD₮0 too', async () => {
    const fiveDollars = ((5n * ETH) / ETH_USD).toString();
    expect(
      await find(
        order({ sellToken: `0x${WETH}`, executedSellAmount: fiveDollars }),
      ),
    ).toBeDefined();
    expect(await find(order({ sellToken: `0x${USDT}` }))).toBeDefined();
    expect(await find(order({ sellToken: USDG }))).toBeDefined();
  });

  it('rejects less than $5', async () => {
    expect(
      await find(order({ executedSellAmount: String(5n * USDT_UNIT - 1n) })),
    ).toBeUndefined();
  });

  it('rejects another stock, whatever the amount', async () => {
    expect(await find(order({ buyToken: WTSLAX }))).toBeUndefined();
  });

  it('rejects selling wSPYx', async () => {
    expect(
      await find(
        order({
          sellToken: WSPYX,
          buyToken: `0x${USDC}`,
          executedSellAmount: '6600000000000000',
          executedBuyAmount: String(5n * USDT_UNIT),
        }),
      ),
    ).toBeUndefined();
  });

  it('keeps USDC out of the plain CoW swap quest', async () => {
    const [plain] = VERIFIERS['cow-swap'];
    if (plain.type !== 'cow-swap') throw new Error('unexpected spec type');
    expect(
      await findCowSwap(
        plain,
        [order({ buyToken: '0x0000000000000000000000000000000000000abc' })],
        since,
        prices,
      ),
    ).toBeUndefined();
  });
});

describe('tokenOf', () => {
  it('is the token a quest buys or holds', () => {
    expect(tokenOf('buy-anita')).toBe(
      '0x0606FC632ee812bA970af72F8489baAa443C4B98',
    );
    expect(tokenOf('hold-krakmask-10k')).toBe(
      '0x32bCB803f696C99Eb263D60a05CAfD8689026575',
    );
    expect(tokenOf('cow-buy-wspyx')).toBe(
      '0xE7E553Cd128F0011777323A0b44a7b96EA1CB540',
    );
  });

  it('is null for quests without a token', () => {
    expect(tokenOf('cow-swap')).toBeNull();
    expect(tokenOf('velodrome-swap')).toBeNull();
    expect(tokenOf('x-follow-inkquests')).toBeNull();
    expect(tokenOf(null)).toBeNull();
    expect(tokenOf('no-such-verifier')).toBeNull();
  });
});

describe('VERIFIERS', () => {
  // viem refuses an address with a wrong checksum, so its claims would fail.
  it('has only valid addresses', () => {
    const addresses =
      JSON.stringify(VERIFIERS).match(/0x[0-9a-fA-F]{40}(?=")/g) ?? [];
    expect(addresses.length).toBeGreaterThan(0);
    expect(addresses.filter((address) => !isAddress(address))).toEqual([]);
  });
});

describe('buying an amount of tokens', () => {
  const buy = (tokens: string, from = `0x${'1'.repeat(40)}`) =>
    findTokenBuy(
      VERIFIERS['buy-sentry-100'][0] as TokenBuySpec,
      [
        {
          hash: '0xbuy',
          from,
          to: `0x${'2'.repeat(40)}`,
          contractAddress: '0x33Fff28D963ecD1aF7BFcfFD271B688a137D46B8',
          value: parseUnits(tokens, 18).toString(),
          tokenDecimal: '18',
          timeStamp: '1798547848',
        },
      ],
      // Neither the price nor what was paid matters.
      1000,
      () => Promise.resolve(true),
      () => Promise.resolve(1000),
    );

  it('counts the tokens, a little slippage allowed', async () => {
    expect(await buy('100')).toBe('0xbuy');
    expect(await buy('96')).toBe('0xbuy');
    expect(await buy('94')).toBeNull();
  });

  it("doesn't count unstaking", async () => {
    const staking = '0x99e618e0e55946ee071f1945f604460ed0e1ea90';
    expect(await buy('100', staking)).toBeNull();
  });

  it('has no dollar minimum', () => {
    expect(minUsdOf(VERIFIERS['buy-sentry-100'])).toBeNull();
  });
});

describe('Sentry staking', () => {
  it('is checked like a holding, not an action of the day', () => {
    expect(taskTypeOf('stake-sentry-100')).toBe('token-stake');
    expect(isOnchainAction(VERIFIERS['stake-sentry-100'])).toBe(false);
  });
});
