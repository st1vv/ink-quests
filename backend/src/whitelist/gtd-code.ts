import { randomInt } from 'node:crypto';

// No 0/O/1/I/L, so a code read aloud or retyped stays the same.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const PREFIX = 'GTD';
const GROUP = 4;

const randomGroup = () =>
  Array.from(
    { length: GROUP },
    () => ALPHABET[randomInt(ALPHABET.length)],
  ).join('');

// A new one-time code, e.g. GTD-7K2M-X9QD.
export const newGtdCode = () => `${PREFIX}-${randomGroup()}-${randomGroup()}`;

// The code as stored, however it was typed (case, spaces, missing dashes),
// or null if it can't be one.
export const normalizeGtdCode = (input: string) => {
  const bare = input.toUpperCase().replace(/[\s-]/g, '');
  const match = new RegExp(
    `^${PREFIX}([${ALPHABET}]{${GROUP}})([${ALPHABET}]{${GROUP}})$`,
  ).exec(bare);
  return match ? `${PREFIX}-${match[1]}-${match[2]}` : null;
};
