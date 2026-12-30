import type { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env';

// Pages of the app that X linking can come back to.
const X_RETURN_PAGES = ['profile', 'nfts'] as const;
export type XReturnPage = (typeof X_RETURN_PAGES)[number];

// The page named in `value`, else the profile. Anyone can edit it in the
// URL, so only the pages above count.
export const xReturnPage = (value: unknown): XReturnPage =>
  X_RETURN_PAGES.find((page) => page === value) ?? 'profile';

// Whether an X app is set up (X_CLIENT_* env); without one, nothing that
// needs a linked X account asks for it.
export const xLinkingConfigured = (config: ConfigService<Env, true>) =>
  Boolean(
    config.get('X_CLIENT_ID', { infer: true }) &&
    config.get('X_CLIENT_SECRET', { infer: true }) &&
    config.get('X_REDIRECT_URI', { infer: true }),
  );
