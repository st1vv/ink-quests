import { isAddress, zeroAddress } from 'viem';
import { z } from 'zod';

const mintAddress = z
  .string({ error: 'Enter the wallet to mint with' })
  .trim()
  // Strict: a mixed-case address with a wrong checksum has a typo in it.
  .refine((a) => isAddress(a), "This isn't a valid wallet address")
  .refine((a) => a !== zeroAddress, "This isn't a valid wallet address")
  .transform((a) => a.toLowerCase());

const gtdCode = z.string().max(40, 'This GTD code is too long');

// What the WL form sends. An empty GTD code is the same as none.
export const whitelistBody = z.object({
  commentUrl: z
    .string({ error: 'Paste the link to your comment' })
    .trim()
    .min(1, 'Paste the link to your comment')
    .max(500, 'This link is too long'),
  address: mintAddress,
  gtdCode: gtdCode
    .optional()
    .transform((code) => (code?.trim() ? code : undefined)),
});
export type WhitelistInput = z.infer<typeof whitelistBody>;

export const redeemBody = z.object({
  gtdCode: gtdCode.refine((c) => c.trim().length > 0, 'Enter a GTD code'),
});

export const MAX_CODES_AT_ONCE = 200;

export const newCodesBody = z.object({
  count: z
    .number()
    .int('The count must be a whole number')
    .min(1, 'Make at least one code')
    .max(MAX_CODES_AT_ONCE, `At most ${MAX_CODES_AT_ONCE} codes at once`),
  // Who they're for, e.g. "Challenge #5"; only admins see it.
  note: z.string().trim().max(100, 'Keep the note under 100 characters'),
});

export const settingsBody = z.object({
  postUrl: z.string().trim(),
  isOpen: z.boolean(),
});
