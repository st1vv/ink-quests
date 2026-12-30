import { parseUnits, type Address } from 'viem';
import { stakedAmount, type StakePosition } from './token-stake';

const USER: Address = '0xD0eC58BF62B16803f4Fb82Ee1E61583b237B126F';
const SOMEONE: Address = '0x2222222222222222222222222222222222222222';
const STAKED_AT = 1_798_547_848n;

const position = (
  amount: string,
  { owner = USER, days = 30, closed = false } = {},
): StakePosition => [
  owner,
  0,
  closed,
  STAKED_AT,
  STAKED_AT + BigInt(days * 24 * 60 * 60),
  parseUnits(amount, 18),
  0n,
  0n,
];

describe('stakedAmount', () => {
  it('adds up positions locked for the days or longer', () => {
    expect(
      stakedAmount([position('60'), position('40', { days: 90 })], USER, 30),
    ).toBe(parseUnits('100', 18));
  });

  it('ignores letter case in addresses', () => {
    expect(
      stakedAmount([position('1')], USER.toLowerCase() as Address, 30),
    ).toBe(parseUnits('1', 18));
  });

  it('not unstaked, not locked for less, not of someone else', () => {
    expect(
      stakedAmount(
        [
          position('100', { closed: true }),
          position('100', { days: 29 }),
          position('100', { owner: SOMEONE }),
        ],
        USER,
        30,
      ),
    ).toBe(0n);
  });
});
