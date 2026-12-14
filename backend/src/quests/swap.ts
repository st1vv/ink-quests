import {
  decodeAbiParameters,
  decodeFunctionData,
  parseAbi,
  type Address,
  type Hex,
} from 'viem';
import type { ExplorerTx } from './explorer.client';
import { addV4SwapLegs, DOLLAR_STABLES } from './v4-swap';

// Uniswap's UniversalRouters on Ink (developers.uniswap.org, v4
// deployments): the one its app has used most, and Universal Router 2.1.2.
// Uniswap runs only v4 pools on Ink.
export const UNISWAP_UNIVERSAL_ROUTERS = [
  '0x112908daC86e20e7241B0927479Ea3Bf935d1fa0',
  '0x661E93cca42AfacB172121EF892830cA3b70F08d',
];
const WETH = '0x4200000000000000000000000000000000000006';

// What a swap is known to have moved in the two assets we can price: WETH
// (ETH counts as WETH; priced by the oracle) and dollars (`usdt0`: USD₮0,
// USDC or USDG, at $1; see DOLLAR_STABLES). Wei and
// 6-decimal units. Used by the Velodrome check.
export type SwapValue = { weth: bigint; usdt0: bigint };

const universalRouterAbi = parseAbi([
  'function execute(bytes commands, bytes[] inputs, uint256 deadline)',
  'function execute(bytes commands, bytes[] inputs)',
]);

// UniversalRouter command bytes (the low 6 bits; the top bit only marks a
// command as allowed to revert).
const V3_SWAP_EXACT_IN = 0x00;
const V3_SWAP_EXACT_OUT = 0x01;
const V2_SWAP_EXACT_IN = 0x08;
const V2_SWAP_EXACT_OUT = 0x09;
const V4_SWAP = 0x10;
const COMMAND_MASK = 0x3f;

// "Use the router's whole balance", e.g. right after WRAP_ETH. Not an
// amount: the ETH sent with the transaction is the real one.
const CONTRACT_BALANCE = 1n << 255n;

const v2SwapParams = [
  { type: 'address' }, // recipient
  { type: 'uint256' }, // exact in: amountIn    | exact out: amountOut
  { type: 'uint256' }, // exact in: amountOutMin | exact out: amountInMax
  { type: 'address[]' }, // path
  { type: 'bool' }, // payerIsUser
] as const;

// Like V2's, but the path is packed bytes: token, 3-byte fee, token, …
// For an exact-out swap it runs backwards, from the token bought.
const v3SwapParams = [
  { type: 'address' }, // recipient
  { type: 'uint256' }, // exact in: amountIn    | exact out: amountOut
  { type: 'uint256' }, // exact in: amountOutMin | exact out: amountInMax
  { type: 'bytes' }, // path
  { type: 'bool' }, // payerIsUser
] as const;

// The tokens of a packed V3 path, in its own order.
const v3PathTokens = (path: Hex): Address[] => {
  const hex = path.slice(2);
  const tokens: Address[] = [];
  // 20 bytes of token, then 3 of fee before the next one.
  for (let i = 0; i + 40 <= hex.length; i += 46) {
    tokens.push(`0x${hex.slice(i, i + 40)}`);
  }
  return tokens;
};

const max = (a: bigint, b: bigint) => (a > b ? a : b);

const addLeg = (value: SwapValue, token: Address, moved: bigint) => {
  const t = token.toLowerCase();
  if (t === WETH) value.weth = max(value.weth, moved);
  if (DOLLAR_STABLES.has(t)) value.usdt0 = max(value.usdt0, moved);
};

// What one V2 swap moved, counting only amounts known to have moved: what
// went in on an exact-in swap (unless it's the router's balance), the
// guaranteed minimum out, or the exact amount out. amountInMax is only a
// cap, so it doesn't count.
const addV2Legs = (
  value: SwapValue,
  exactIn: boolean,
  amount: bigint,
  bound: bigint,
  path: readonly Address[],
) => {
  if (path.length < 2) return;
  const last = path[path.length - 1];
  if (exactIn) {
    if (amount !== CONTRACT_BALANCE) addLeg(value, path[0], amount);
    addLeg(value, last, bound);
  } else {
    addLeg(value, last, amount);
  }
};

const universalRouterValue = (tx: ExplorerTx, paid: bigint) => {
  const { args } = decodeFunctionData({
    abi: universalRouterAbi,
    data: tx.input as Hex,
  });
  const [commands, inputs] = args;
  const value: SwapValue = { weth: paid, usdt0: 0n };

  let swapped = false;
  [...Buffer.from(commands.slice(2), 'hex')].forEach((raw, i) => {
    const command = raw & COMMAND_MASK;
    if (command === V4_SWAP) {
      swapped = true;
      try {
        addV4SwapLegs(value, inputs[i]);
      } catch {
        // Unreadable V4 data: only the ETH sent with it is known.
      }
    }
    if (command === V3_SWAP_EXACT_IN || command === V3_SWAP_EXACT_OUT) {
      swapped = true;
      const exactIn = command === V3_SWAP_EXACT_IN;
      const [, amount, bound, path] = decodeAbiParameters(
        v3SwapParams,
        inputs[i],
      );
      const tokens = v3PathTokens(path);
      // Same legs as V2 once the path runs from what's paid to what's bought.
      addV2Legs(
        value,
        exactIn,
        amount,
        bound,
        exactIn ? tokens : tokens.reverse(),
      );
      return;
    }
    if (command !== V2_SWAP_EXACT_IN && command !== V2_SWAP_EXACT_OUT) return;
    swapped = true;
    const [, amount, bound, path] = decodeAbiParameters(
      v2SwapParams,
      inputs[i],
    );
    addV2Legs(value, command === V2_SWAP_EXACT_IN, amount, bound, path);
  });
  // A call with no swap command (e.g. only a permit) is not a swap.
  return swapped ? value : null;
};

// The WETH (ETH counts as WETH) and USD₮0 a successful swap through one of
// Uniswap's UniversalRouters moved; null when the transaction isn't one. A
// swap with neither asset gives zeros: its value can't be told.
export const uniswapValue = (tx: ExplorerTx): SwapValue | null => {
  if (tx.isError !== '0') return null;
  const to = tx.to.toLowerCase();
  if (!UNISWAP_UNIVERSAL_ROUTERS.some((r) => r.toLowerCase() === to)) {
    return null;
  }
  try {
    return universalRouterValue(tx, BigInt(tx.value || '0'));
  } catch {
    // Some other function on the router (not a swap), or bad calldata.
    return null;
  }
};

// The ETH/WETH side alone (wei), 0n when it isn't a swap or has none.
export const uniswapWethValue = (tx: ExplorerTx): bigint =>
  uniswapValue(tx)?.weth ?? 0n;
