import { parseAbi, type Address } from 'viem';

// Sentry's SENTRY staking: stake(amount, tier) locks the tokens for the
// tier's 30, 60 or 90 days and opens a position, kept until it's unstaked.
export const tokenStakeAbi = parseAbi([
  'function userPositionCount(address user) view returns (uint256)',
  'function userPositions(address user, uint256 offset, uint256 limit) view returns (uint256[])',
  'function positions(uint256 id) view returns (address owner, uint8 tier, bool closed, uint64 stakedAt, uint64 unlockAt, uint256 amount, uint256 weight, uint256 rewardDebt)',
]);

// Positions looked at per wallet, newest first: a bound on RPC calls.
export const MAX_POSITIONS_CHECKED = 50;

export type StakePosition = readonly [
  owner: Address,
  tier: number,
  closed: boolean,
  stakedAt: bigint,
  unlockAt: bigint,
  amount: bigint,
  weight: bigint,
  rewardDebt: bigint,
];

const DAY_SECONDS = 24 * 60 * 60;

// How much `user` has staked in positions locked for at least `minDays`,
// counted from when each was staked, not from now.
export const stakedAmount = (
  positions: readonly StakePosition[],
  user: Address,
  minDays: number,
) =>
  positions
    .filter(
      ([owner, , closed, stakedAt, unlockAt]) =>
        owner.toLowerCase() === user.toLowerCase() &&
        !closed &&
        unlockAt - stakedAt >= BigInt(minDays * DAY_SECONDS),
    )
    .reduce((sum, position) => sum + position[5], 0n);
