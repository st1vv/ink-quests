// The quest catalog lives here, in code: edit the lists below and run
// `npm run db:seed`. Rows are matched by slug and every field is overwritten,
// so this file is the source of truth. A partner or quest removed from the
// file is deactivated, not deleted, because completions still point at it.
import { getTableColumns, notInArray, sql } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import { createDatabase } from './client';
import { challenges, partners, quests } from './schema';
import { loadEnvFile } from '../config/load-env-file';
import { VERIFIERS } from '../quests/verifiers';

loadEnvFile();

// Badges on a partner's card. Add new ones here so every partner spells
// them the same way.
type PartnerTag =
  | 'NFT'
  | 'Token'
  | 'Perp DEX'
  | 'Lending'
  | 'xStocks'
  | 'Launchpad'
  // Has its own Ink Points program (see the app's Ink Points page).
  | 'Points';

type SeedPartner = Omit<
  typeof partners.$inferInsert,
  'id' | 'createdAt' | 'tags'
> & { tags?: PartnerTag[] };

// Badges on a daily quest: what the user does. Add new ones here so every
// quest spells them the same way.
type QuestTag =
  | 'GM'
  | 'DEX'
  | 'Lending'
  | 'Bridge'
  | 'NFT'
  | 'Perp DEX'
  | 'Social'
  | 'Token'
  | 'xStocks';

type SeedQuest = Omit<
  typeof quests.$inferInsert,
  'id' | 'createdAt' | 'partnerId' | 'tags'
> & {
  // Slug of the partner, required for kind 'partner'.
  partner?: string;
  tags?: QuestTag[];
};

// Every Nado link carries our referral code.
const NADO_URL = 'https://app.nado.xyz?join=inkquests';

// Added to the description of every campaign task whose link carries our
// referral, so users know before they open it.
const REFERRAL_NOTE = 'The link includes our InkQuests referral.';

// Relay's swap page on Ink, ETH -> `token`, from Relay's deep-link format
// (docs.relay.link, Deep Linking). Relay routes the buy through whatever
// pools hold the token, and takes ETH from other chains too.
const relayBuyUrl = (token: string) =>
  `https://relay.link/bridge/ink?fromChainId=57073&fromCurrency=0x0000000000000000000000000000000000000000&toCurrency=${token}`;

// A token's page on Sentry, with our referral code.
const sentryTokenUrl = (token: string) =>
  `https://www.sentry.trading/desktop/v2/tokens?chain=ink&token=${token}&ref=INKQUESTS`;

// Tydro's ETH (WETH) market, where ETH supply quests point.
const TYDRO_WETH_URL =
  'https://app.tydro.com/reserve-overview/?underlyingAsset=0x4200000000000000000000000000000000000006&marketName=proto_ink_v3';

// BOI's W.O.R.K. app, routed by the hash (#guide, #merge, …).
const BOI_WORK_URL = 'https://work.boi.market/';
// Its Referrals page with our wallet as the referrer, filled in for the
// user to register. Only the optional referral task uses it.
const BOI_REFERRAL_URL =
  'https://work.boi.market/?ref=0x99014f787Fa9b21112194E9C8C0A3E4a22D33670#referrals';

const PARTNERS: SeedPartner[] = [
  {
    slug: 'inkquests',
    title: 'InkQuests',
    description:
      'Get started with InkQuests: follow us on X, join our Telegram and complete your first daily quest.',
    imageUrl: '/campaigns/inkquests.webp',
    websiteUrl: 'https://inkquests.xyz',
    rewardXp: 100,
  },
  {
    slug: 'inkhornet',
    title: 'Ink Hornet',
    description: '2,222 Hornets on Ink Chain. Angry. Unfriendly. Unexplained.',
    imageUrl: '/campaigns/ink-hornet.webp',
    websiteUrl: 'https://www.inkhornet.com/',
    rewardXp: 100,
    tags: ['NFT'],
  },
  {
    slug: 'boink',
    title: 'Boink',
    description: 'Collection of 777 Boinks.',
    imageUrl: '/campaigns/boink.webp',
    websiteUrl: 'https://www.boinkverse.ink/',
    rewardXp: 100,
    tags: ['NFT'],
  },
  {
    slug: 'inky-squad',
    title: 'Inky Squad',
    description:
      "A bunch of drippy sea punks having fun. We're here to ink the game, not play it.",
    imageUrl: '/campaigns/inky-squad.webp',
    rewardXp: 100,
    tags: ['NFT'],
  },
  {
    slug: 'nado',
    title: 'Nado',
    description:
      'All in one CLOB DEX on Ink: spot, perps and money markets with unified margin.',
    imageUrl: '/campaigns/nado.webp',
    websiteUrl: NADO_URL,
    rewardXp: 100,
    tags: ['Perp DEX'],
  },
  {
    slug: 'tydro',
    title: 'Tydro',
    description:
      'Lending market on Ink: supply crypto to earn, or borrow against it.',
    imageUrl: '/campaigns/tydro.webp',
    websiteUrl: 'https://app.tydro.com',
    rewardXp: 100,
    tags: ['Lending', 'Points'],
  },
  {
    slug: 'inkverse',
    title: 'INKverse',
    description:
      'INKverse is a community art collection for Ink: 1,000 animated loops, each a one-of-one artwork created in code from the INK mark — puns, geometry, retro screens, design movements and living systems.',
    imageUrl: '/campaigns/inkverse.webp',
    websiteUrl: 'https://inkside.fun/inkverse',
    rewardXp: 100,
    tags: ['NFT'],
  },
  {
    slug: 'ink-bunnies',
    title: 'Ink Bunnies',
    description: '2,222 Unique Bunnies NFTs on Ink Chain',
    imageUrl: '/campaigns/ink-bunnies.webp',
    websiteUrl: 'https://inkbunnies.xyz/',
    rewardXp: 100,
    tags: ['NFT'],
  },
  {
    slug: 'krak-mask',
    title: 'Krak Mask',
    description:
      'The mask stays on. A community meme token on Ink, and the home of 888 Krak Heads pulled straight from its daily memes.',
    imageUrl: '/campaigns/krak-mask.webp',
    websiteUrl: 'https://www.krakmask.ink/',
    rewardXp: 100,
    tags: ['Token', 'NFT'],
  },
  {
    slug: 'xstocks',
    title: 'xStocks',
    description:
      'Tokenized US stocks and ETFs, backed 1:1 and tradable 24/7 onchain. Hold xStocks or put them to work in DeFi to earn xPoints.',
    imageUrl: '/campaigns/xstocks.webp',
    // Our referral link to the xPoints program.
    websiteUrl: 'https://defi.xstocks.fi/points?ref=INKQUESTS',
    rewardXp: 100,
    tags: ['xStocks'],
  },
  // BOI, one campaign per feature of its protocol: S.E.X. first, Merge and
  // the rest to follow.
  {
    slug: 'boi-part-1',
    title: 'BOI Part 1: S.E.X.',
    description:
      'An NFT economy on Ink. Start with S.E.X.: pair a BOI with a LadyBOI to birth a SmolBoi.',
    imageUrl: '/campaigns/boi-part-1.webp',
    websiteUrl: BOI_WORK_URL,
    rewardXp: 100,
    tags: ['NFT'],
  },
  {
    slug: 'boi-part-2',
    title: 'BOI Part 2: Merge',
    description:
      'Level up your SmolBois: merge two of the same level into one stronger Smol.',
    // Until this file is added the card shows its gradient fallback.
    imageUrl: '/campaigns/boi-part-2.webp',
    websiteUrl: BOI_WORK_URL,
    rewardXp: 100,
    tags: ['NFT'],
  },
  {
    slug: 'beast',
    title: 'Beast',
    description:
      "Kraken's friendly purple plushie, now a community meme token on Ink, with Ink-exclusive tools, Beast Cinema and Beast Photography.",
    imageUrl: '/campaigns/beast.webp',
    websiteUrl: 'https://www.beastmeme.ink/',
    rewardXp: 100,
    tags: ['Token'],
  },
  {
    slug: 'rekt-ink',
    title: 'Rekt Ink',
    description:
      'Unapologetically rekt: the first animated NFT project on Ink.',
    imageUrl: '/campaigns/rekt-ink.webp',
    websiteUrl: 'https://www.rektink.com/',
    rewardXp: 100,
    tags: ['NFT'],
  },
  {
    slug: 'quotrons',
    title: 'Quotrons',
    description:
      '4,444 machines that carried stock prices through history. Burn to hardwire; lit terminals earn real tokenized stock.',
    imageUrl: '/campaigns/quotrons.webp',
    websiteUrl: 'https://www.quotrons.cash/',
    rewardXp: 100,
    tags: ['NFT'],
  },
  {
    slug: 'auranodes',
    title: 'AuraNodes',
    description:
      'Generative art on Ink where integer harmonics become energy fields, ribbon vortices and interference lattices.',
    imageUrl: '/campaigns/auranodes.webp',
    websiteUrl: 'https://www.auranodes.ink/',
    rewardXp: 100,
    tags: ['NFT'],
  },
  {
    slug: 'thinkers',
    title: 'Thinkers_',
    description:
      'A world inside a thought: 3,333 early-internet characters on Ink, the first NFTs paired with a stock.',
    imageUrl: '/campaigns/thinkers.webp',
    websiteUrl: 'https://thinkers.club/',
    rewardXp: 100,
    tags: ['NFT'],
  },
  {
    slug: 'boinkerage',
    title: 'Boinkerage',
    description:
      '1,222 pixel art NFTs on Ink, each with its own onchain vault for tokenized stocks.',
    imageUrl: '/campaigns/boinkerage.webp',
    websiteUrl: 'https://www.boinkverse.ink/',
    rewardXp: 100,
    tags: ['NFT'],
  },
  {
    slug: 'anita',
    title: 'Anita',
    description:
      'Anita, the mascot of Ink on chain: a community token with its own NFT collection.',
    imageUrl: '/campaigns/anita.webp',
    websiteUrl: 'https://anita.ink/',
    rewardXp: 100,
    tags: ['Token', 'NFT'],
  },
  {
    slug: 'hookit',
    title: 'Hookit',
    description:
      'A permissionless launchpad on Ink: bonding-curve launches, locked liquidity and tokenized stocks.',
    // Until this file is added the card shows its gradient fallback.
    imageUrl: '/campaigns/hookit.webp',
    websiteUrl: 'https://www.hookit.fun/',
    rewardXp: 100,
    tags: ['Launchpad', 'Points', 'Token'],
  },
  {
    slug: 'otomate',
    title: 'Otomate',
    description:
      'A launchpad on Ink: launch a token with a companion NFT collection that earns a share of its trading fees.',
    // Until this file is added the card shows its gradient fallback.
    imageUrl: '/campaigns/otomate.webp',
    websiteUrl: 'https://www.otomate.fun/',
    rewardXp: 100,
    tags: ['Launchpad', 'Points', 'Token', 'NFT'],
  },
  {
    slug: 'bloop',
    title: 'Bloop',
    description:
      'A token and an NFT in one on Ink: hold 1,000,000 BLOOP and a line-art creature from the deep forms in your wallet.',

    imageUrl: '/campaigns/bloop.webp',
    websiteUrl: 'https://www.bloopink.fun/',
    rewardXp: 100,
    tags: ['Token', 'NFT'],
  },
  {
    slug: 'wired',
    title: 'Wired',
    description:
      'An independent collection of 999 animated cats on Ink, with its own WIRED token.',
    // Until this file is added the card shows its gradient fallback.
    imageUrl: '/campaigns/wired.webp',
    websiteUrl: 'https://www.wired.art/',
    rewardXp: 100,
    tags: ['NFT', 'Token'],
  },
  {
    slug: 'daily-ink',
    title: 'The Daily Ink',
    description:
      'The Ink community chat, printed as a newspaper every day. Comics on Fridays.',
    imageUrl: '/campaigns/daily-ink.webp',
    websiteUrl: 'https://www.thedailynft.ink/',
    rewardXp: 100,
    tags: ['NFT'],
  },
  {
    slug: 'whenx',
    title: 'WhenX Protocol',
    description:
      'Your activity on Ink becomes your identity: earn Lifetime XP and mint your WhenX Passport.',
    imageUrl: '/campaigns/whenx.webp',
    websiteUrl: 'https://whenx.live/',
    rewardXp: 100,
    tags: ['NFT'],
  },
  {
    slug: 'sentry',
    title: 'Sentry',
    description:
      'A launchpad and trading app on Ink: launch and trade tokens, and stake SENTRY to earn ETH rewards.',
    imageUrl: '/campaigns/sentry.webp',
    websiteUrl: 'https://www.sentry.trading/?ref=INKQUESTS',
    rewardXp: 100,
    tags: ['Launchpad', 'Points', 'Token'],
  },
];

// Amount quests come in $1 / $5 / $10 variants (or the quest's own
// `tiers`), each 10 XP more than the last. They share a group, so the daily
// rotation picks only one of them a day. The first variant keeps the
// original slug and its completion history.
const AMOUNT_TIERS = [1, 5, 10];
const TIER_BONUS_XP = 10;

const tiered = (quest: {
  slug: string;
  title: (usd: number) => string;
  description: (usd: number) => string;
  actionUrl: string;
  points: number;
  sortOrder: number;
  verifier: string;
  tags: QuestTag[];
  tiers?: number[];
  // A group shared with other quests, so the rotation picks one of them a
  // day; by default the quest's tiers are a group of their own.
  group?: string;
}): SeedQuest[] =>
  (quest.tiers ?? AMOUNT_TIERS).map((usd, i) => ({
    slug: i === 0 ? quest.slug : `${quest.slug}-${usd}usd`,
    kind: 'daily',
    title: quest.title(usd),
    description: quest.description(usd),
    actionUrl: quest.actionUrl,
    points: quest.points + i * TIER_BONUS_XP,
    sortOrder: quest.sortOrder,
    verifier: quest.verifier,
    minUsd: usd,
    groupKey: quest.group ?? quest.slug,
    tags: quest.tags,
  }));

// The daily pool: each day shows 3 of these (see catalog/rotation.ts), from
// 3 different groups.
const QUESTS: SeedQuest[] = [
  // Not in the rotation: shown every day that has a post of the day (set on
  // the statistics page), which also becomes its link.
  {
    slug: 'daily-x-like-repost',
    kind: 'daily',
    title: 'Like & repost on X',
    description: "Like and repost today's InkQuests post on X.",
    actionUrl: 'https://x.com/inkquests',
    points: 20,
    sortOrder: 0,
    verifier: 'x-like-repost',
    tags: ['Social'],
  },
  // Not in the rotation either: shown on the days listed in its verifier.
  // The user posts their progress card and pastes the post's link to claim.
  {
    slug: 'daily-x-share-progress',
    kind: 'daily',
    title: 'Share your progress on X',
    description:
      'Post your InkQuests progress card on X, tagging @inkquests, then paste the link to your post.',
    actionUrl: 'https://x.com/compose/post',
    points: 30,
    sortOrder: 0,
    verifier: 'x-share-progress',
    tags: ['Social'],
  },
  // Also on the days listed in its verifier. Checked with the Telegram bot,
  // so it needs a linked Telegram account.
  {
    slug: 'daily-telegram-join',
    kind: 'daily',
    title: 'Join our Telegram group',
    description:
      'Join the InkQuests group on Telegram to chat with the community and get news first.',
    actionUrl: 'https://t.me/inkquests',
    points: 30,
    sortOrder: 0,
    verifier: 'telegram-join-daily',
    tags: ['Social'],
  },
  {
    slug: 'daily-gm',
    kind: 'daily',
    title: 'Say GM',
    description: 'Say GM on the official platform.',
    actionUrl: 'https://gm.inkonchain.com/',
    points: 20,
    sortOrder: 1,
    verifier: 'ink-gm',
    tags: ['GM'],
    // Shares a group with the GM to InkQuests: a plain GM and a gmTo share
    // one 24h cooldown on the GM contract, so they never show together.
    groupKey: 'daily-gm',
  },
  {
    slug: 'daily-gm-to-inkquests',
    kind: 'daily',
    title: 'Send a GM to InkQuests',
    description:
      'Send a GM to the InkQuests wallet 0x99014f787Fa9b21112194E9C8C0A3E4a22D33670 on the official platform.',
    actionUrl:
      'https://www.gm.ink?to=0x99014f787Fa9b21112194E9C8C0A3E4a22D33670',
    points: 20,
    sortOrder: 1,
    verifier: 'ink-gm-to-inkquests',
    tags: ['GM'],
    groupKey: 'daily-gm',
  },
  ...tiered({
    slug: 'daily-uniswap-swap',
    title: (usd) => `Swap $${usd} on Uniswap`,
    description: (usd) =>
      `Swap at least $${usd} worth on Uniswap on Ink to complete this daily quest.`,
    actionUrl: 'https://app.uniswap.org/swap?chain=ink',
    points: 30,
    sortOrder: 2,
    verifier: 'uniswap-swap',
    tags: ['DEX'],
  }),
  ...tiered({
    slug: 'daily-velodrome-swap',
    title: (usd) => `Swap $${usd} on Velodrome`,
    description: (usd) =>
      `Swap at least $${usd} worth on Velodrome to complete this daily quest. Swaps to or from ETH or USD₮0 count.`,
    actionUrl:
      'https://velodrome.finance/swap?from=eth&to=0x0200c29006150606b650577bbe7b6248f58470c1&chain0=57073&chain1=57073',
    points: 30,
    sortOrder: 3,
    verifier: 'velodrome-swap',
    tags: ['DEX'],
  }),
  ...tiered({
    slug: 'daily-cow-swap',
    title: (usd) => `Swap $${usd} on CoW Swap`,
    description: (usd) =>
      `Swap at least $${usd} worth on CoW Swap to complete this daily quest. Swaps to or from ETH or USD₮0 count.`,
    // Our referral code, on CoW Swap's Ink ETH → USD₮0 page.
    actionUrl: 'https://swap.cow.fi/?ref=INKQUESTS#/57073/swap/ETH/USDT0',
    points: 30,
    sortOrder: 6,
    verifier: 'cow-swap',
    tags: ['DEX'],
  }),
  // Buy a tokenized stock: one group, so at most one of them a day. These
  // are Backed's wrapped xStocks, the ones with real pools on Ink (see the
  // cow-buy-* verifiers), so $5 trades fine both ways.
  ...[
    {
      symbol: 'wSPYx',
      name: 'S&P 500',
      token: '0xE7E553Cd128F0011777323A0b44a7b96EA1CB540',
    },
    {
      symbol: 'wQQQx',
      name: 'Nasdaq',
      token: '0x4C1AE29c159838fC1b224636E28E086EB69101f7',
    },
    {
      symbol: 'wMSTRx',
      name: 'MicroStrategy',
      token: '0x30987adF0B11dc698438a99BA04ec3a1AB2c7EaB',
    },
    {
      symbol: 'wAAPLx',
      name: 'Apple',
      token: '0x943BF64D566c32A2Bcd41AC92FB63C111cC9De8f',
    },
  ].map(
    ({ symbol, name, token }): SeedQuest => ({
      slug: `daily-buy-${symbol.toLowerCase()}`,
      kind: 'daily',
      title: `Buy $5 of ${symbol}`,
      description: `Buy at least $5 of ${symbol}, the ${name} tokenized stock, on CoW Swap to complete this daily quest. Pay with USDG for the best price: the stock pools on Ink trade against it.`,
      // Our referral code, on CoW Swap's Ink USDG → stock page.
      actionUrl: `https://swap.cow.fi/?ref=INKQUESTS#/57073/swap/USDG/${token}`,
      points: 40,
      sortOrder: 6,
      verifier: `cow-buy-${symbol.toLowerCase()}`,
      minUsd: 5,
      groupKey: 'daily-buy-stock',
      tags: ['DEX', 'xStocks'],
    }),
  ),
  // Buy a tokenized stock on The Deep: one group, so at most one of them a
  // day. Checked through The Deep's router (see the deep-buy-* verifiers).
  ...[
    { symbol: 'wTSLAx', name: 'Tesla' },
    { symbol: 'wNVDAx', name: 'NVIDIA' },
    { symbol: 'wAAPLx', name: 'Apple' },
    { symbol: 'wANTx', name: 'Anthropic' },
  ].map(
    ({ symbol, name }): SeedQuest => ({
      slug: `daily-deep-buy-${symbol.toLowerCase()}`,
      kind: 'daily',
      title: `Buy $1 of ${symbol} on The Deep`,
      description: `Swap at least $1 into ${symbol}, the ${name} tokenized stock, on The Deep to complete this daily quest.`,
      actionUrl: 'https://app.thedeep.ink/swap',
      points: 30,
      sortOrder: 6,
      verifier: `deep-buy-${symbol.toLowerCase()}`,
      groupKey: 'daily-deep-buy-stock',
      tags: ['DEX', 'xStocks'],
    }),
  ),
  // Supplies on Tydro: one group, so at most one of them a day.
  ...tiered({
    slug: 'daily-tydro-supply-weth',
    title: (usd) => `Supply $${usd} of ETH on Tydro`,
    description: (usd) =>
      `Supply at least $${usd} of ETH (or WETH) to the Tydro lending market to complete this daily quest.`,
    actionUrl: TYDRO_WETH_URL,
    points: 30,
    sortOrder: 4,
    verifier: 'tydro-supply-weth',
    tags: ['Lending'],
    group: 'daily-tydro-supply',
  }),
  ...tiered({
    slug: 'daily-tydro-supply-usdt',
    title: (usd) => `Supply ${usd} USD₮0 on Tydro`,
    description: (usd) =>
      `Supply at least ${usd} USD₮0 to the Tydro lending market to complete this daily quest.`,
    actionUrl:
      'https://app.tydro.com/reserve-overview/?underlyingAsset=0x0200c29006150606b650577bbe7b6248f58470c1&marketName=proto_ink_v3',
    points: 30,
    sortOrder: 5,
    verifier: 'tydro-supply-usdt',
    tags: ['Lending'],
    group: 'daily-tydro-supply',
  }),
  ...tiered({
    slug: 'daily-tydro-supply-usdc',
    title: (usd) => `Supply ${usd} USDC on Tydro`,
    description: (usd) =>
      `Supply at least ${usd} USDC to the Tydro lending market to complete this daily quest.`,
    actionUrl:
      'https://app.tydro.com/reserve-overview/?underlyingAsset=0x2d270e6886d130d724215a266106e6832161eaed&marketName=proto_ink_v3',
    points: 30,
    sortOrder: 5,
    verifier: 'tydro-supply-usdc',
    tags: ['Lending'],
    group: 'daily-tydro-supply',
  }),
  ...tiered({
    slug: 'daily-relay-bridge',
    title: (usd) => `Bridge $${usd} to Ink with Relay`,
    description: (usd) =>
      `Bridge at least $${usd} to Ink from Ethereum, Base, Arbitrum or Robinhood Chain with Relay.`,
    actionUrl: 'https://relay.link/bridge/ink',
    points: 50,
    sortOrder: 9,
    verifier: 'relay-bridge-to-ink',
    tags: ['Bridge'],
  }),
  ...tiered({
    slug: 'daily-nado-futures',
    title: (usd) => `Trade $${usd} of futures on Nado`,
    description: (usd) =>
      `Trade at least $${usd} of futures (perps) on Nado today. Volume counts with leverage. Nado's stats can take up to 20 minutes to update.`,
    actionUrl: NADO_URL,
    points: 50,
    sortOrder: 12,
    verifier: 'nado-perp-trade',
    tags: ['Perp DEX'],
    tiers: [100, 150, 200],
  }),
  // Checked through Calamari's router (see calamari-buy-quotron).
  ...tiered({
    slug: 'daily-calamari-buy-quotron',
    title: (usd) => `Buy $${usd} of QUOTRON on Calamari`,
    description: (usd) =>
      `Swap at least $${usd} of ETH into QUOTRON, the Quotrons token, on Calamari to complete this daily quest.`,
    // Opens the ETH → QUOTRON swap.
    actionUrl:
      'https://calamari.trade/?in=q%3Aeth&out=t%3A0xfe858a0dd13db45cc11e89902b44e139865e2012',
    points: 30,
    sortOrder: 13,
    verifier: 'calamari-buy-quotron',
    tags: ['Token'],
    tiers: [1, 2, 3],
  }),
  // Any buy of OTO counts (see buy-oto); the link is Otomate's swap page.
  ...tiered({
    slug: 'daily-buy-oto',
    title: (usd) => `Buy $${usd} of OTO on Otomate`,
    description: (usd) =>
      `Buy at least $${usd} of OTO, the Otomate token, on Otomate to complete this daily quest.`,
    actionUrl:
      'https://www.otomate.fun/swap?network=ink&token=0x0e04ca25b5cd15047946d89e21cbcdbae43a323b',
    points: 30,
    sortOrder: 13,
    verifier: 'buy-oto',
    tags: ['Token'],
    tiers: [1, 2, 3],
    // With HKT's: one launchpad token buy a day.
    group: 'daily-buy-launchpad-token',
  }),
  // Token buys on Sentry, linked with our referral: one group, so at most
  // one of them a day. Any buy counts (see buy-bloop, buy-wired,
  // buy-quotron, buy-sentry, buy-hornet, buy-mcq, buy-inkcels).
  ...[
    {
      symbol: 'BLOOP',
      token: '0xbff795017ea6f7fbb2cc30cba4a22d123901ef79',
      about: 'the token that forms BLOOP creatures',
    },
    {
      symbol: 'WIRED',
      token: '0xC7d264d906B488ef6660005af5450c979F58006c',
      about: 'the token of the WIRED cats',
    },
    {
      symbol: 'QUOTRON',
      token: '0xfe858a0Dd13DB45Cc11E89902B44e139865e2012',
      about: 'the Quotrons token',
    },
    {
      symbol: 'SENTRY',
      token: '0x33Fff28D963ecD1aF7BFcfFD271B688a137D46B8',
      about: "Sentry's own token",
    },
    {
      symbol: 'HORNET',
      token: '0x33bd4905d53472C0dCcFBc0f04665537127E9250',
      about: 'the Ink Hornet token',
    },
    {
      symbol: 'MCQ',
      token: '0xc5366Ff5961f147c019b7Dbea2906086a4D654f5',
      about: 'the McQuonalds token',
    },
    {
      symbol: 'INKCELS',
      token: '0x856F113a919221191CD95FB684e938674ac48A10',
      about: 'the Inkcels token',
    },
  ].flatMap(({ symbol, token, about }) =>
    tiered({
      slug: `daily-buy-${symbol.toLowerCase()}`,
      title: (usd) => `Buy $${usd} of ${symbol} on Sentry`,
      description: (usd) =>
        `Buy at least $${usd} of ${symbol}, ${about}, on Sentry or any DEX to complete this daily quest. ${REFERRAL_NOTE}`,
      actionUrl: sentryTokenUrl(token),
      points: 30,
      sortOrder: 13,
      verifier: `buy-${symbol.toLowerCase()}`,
      tags: ['Token'],
      tiers: [1, 2, 3],
      group: 'daily-buy-sentry',
    }),
  ),
  // Any buy of HKT counts (see buy-hkt); the link is its page on Hookit.
  ...tiered({
    slug: 'daily-buy-hkt',
    title: (usd) => `Buy $${usd} of HKT on Hookit`,
    description: (usd) =>
      `Buy at least $${usd} of HKT, the Hookit token, on Hookit to complete this daily quest.`,
    actionUrl:
      'https://www.hookit.fun/token/0xcf010BA185Fd6ee6027b141e2C32614D673f8258',
    points: 30,
    sortOrder: 13,
    verifier: 'buy-hkt',
    tags: ['Token'],
    tiers: [1, 2, 3],
    group: 'daily-buy-launchpad-token',
  }),
  // Any buy of INKAT counts too (see buy-inkat).
  ...tiered({
    slug: 'daily-buy-inkat',
    title: (usd) => `Buy $${usd} of INKAT on Hookit`,
    description: (usd) =>
      `Buy at least $${usd} of INKAT, the Inkat token, on Hookit to complete this daily quest.`,
    actionUrl:
      'https://www.hookit.fun/token/0x2478725Cd920133Ab3D52c81C3143a4353877c68',
    points: 30,
    sortOrder: 13,
    verifier: 'buy-inkat',
    tags: ['Token'],
    tiers: [1, 2, 3],
    group: 'daily-buy-launchpad-token',
  }),
  // Buy a community token: one group, so at most one of them a day.
  ...[
    { symbol: 'KRAKMASK', token: '0x32bCB803f696C99Eb263D60a05CAfD8689026575' },
    { symbol: 'ANITA', token: '0x0606FC632ee812bA970af72F8489baAa443C4B98' },
    { symbol: 'BEAST', token: '0xD95B9A5Fa7C2708fD4FE0E07E59bDE1Ef35b194a' },
  ].map(
    ({ symbol, token }): SeedQuest => ({
      slug: `daily-buy-${symbol.toLowerCase()}`,
      kind: 'daily',
      title: `Buy $1 of ${symbol}`,
      description: `Buy at least $1 worth of ${symbol} on Ink, with Relay or any DEX, to complete this daily quest.`,
      // Relay's ETH -> token swap; any other DEX or aggregator counts too.
      actionUrl: relayBuyUrl(token),
      points: 30,
      sortOrder: 15,
      verifier: `buy-${symbol.toLowerCase()}`,
      minUsd: 1,
      groupKey: 'daily-buy-token',
      tags: ['Token'],
    }),
  ),
  // Daily holder quests. The ones with isActive: false are paused: remove the
  // line to put them back in the rotation.
  // {
  //   slug: 'daily-hold-templars-of-the-storm',
  //   kind: 'daily',
  //   title: 'Hold a Templars of the Storm NFT',
  //   description:
  //     'Hold at least one Templars of the Storm NFT in your wallet to claim this daily reward.',
  //   actionUrl: 'https://opensea.io/collection/templars-of-the-storm',
  //   points: 100,
  //   sortOrder: 6,
  //   verifier: 'hold-templars-of-the-storm',
  //   tags: ['NFT'],
  // },
  {
    slug: 'daily-hold-rekt-ink',
    kind: 'daily',
    title: 'Hold a Rekt Ink NFT',
    description:
      'Hold at least one Rekt Ink NFT in your wallet to claim this daily reward.',
    actionUrl: 'https://opensea.io/collection/rekt-ink',
    points: 50,
    sortOrder: 7,
    verifier: 'hold-rekt-ink',
    tags: ['NFT'],
  },
  {
    slug: 'daily-hold-ink-bunnies',
    kind: 'daily',
    title: 'Hold an INK Bunnies NFT',
    description:
      'Hold at least one INK Bunnies NFT in your wallet or staked on stake.inkbunnies.xyz to claim this daily reward.',
    actionUrl: 'https://opensea.io/collection/inkbunnies',
    points: 50,
    sortOrder: 8,
    verifier: 'hold-ink-bunnies',
    tags: ['NFT'],
    isActive: false,
  },
  {
    slug: 'daily-hold-ink-hornet',
    kind: 'daily',
    title: 'Hold an Ink Hornet NFT',
    description:
      'Hold at least one Ink Hornet NFT in your wallet to claim this daily reward.',
    actionUrl: 'https://opensea.io/collection/ink-hornet',
    points: 50,
    sortOrder: 10,
    verifier: 'hold-ink-hornet',
    tags: ['NFT'],
    isActive: false,
  },
  {
    slug: 'daily-hold-boink',
    kind: 'daily',
    title: 'Hold a Boink NFT',
    description:
      'Hold at least one Boink NFT in your wallet or staked on boinkverse.ink/boink-staking to claim this daily reward.',
    actionUrl: 'https://opensea.io/collection/boinknfts',
    points: 50,
    sortOrder: 11,
    verifier: 'hold-boink',
    tags: ['NFT'],
    isActive: false,
  },
  {
    slug: 'daily-hold-eye-of-the-seeker',
    kind: 'daily',
    title: 'Hold an Eye of the Seeker NFT',
    description:
      'Hold at least one Eye of the Seeker NFT in your wallet to claim this daily reward.',
    actionUrl: 'https://opensea.io/collection/eye-of-the-seeker',
    points: 30,
    sortOrder: 13,
    verifier: 'hold-eye-of-the-seeker',
    tags: ['NFT'],
  },
  {
    slug: 'daily-hold-inkverse',
    kind: 'daily',
    title: 'Hold an INKverse NFT',
    description:
      'Hold at least one INKverse NFT in your wallet to claim this daily reward.',
    actionUrl: 'https://opensea.io/collection/inkverse-920024436',
    points: 50,
    sortOrder: 14,
    verifier: 'hold-inkverse',
    tags: ['NFT'],
    isActive: false,
  },
  {
    slug: 'daily-hold-auranodes',
    kind: 'daily',
    title: 'Hold an AuraNode',
    description:
      'Hold at least one AuraNode in your wallet to claim this daily reward.',
    actionUrl: 'https://opensea.io/collection/auranodes',
    points: 50,
    sortOrder: 15,
    verifier: 'hold-auranodes',
    tags: ['NFT'],
  },
  {
    slug: 'daily-hold-boinkerage',
    kind: 'daily',
    title: 'Hold a Boinkerage NFT',
    description:
      'Hold at least one Boinkerage NFT in your wallet to claim this daily reward.',
    actionUrl: 'https://opensea.io/collection/boinkeragenfts',
    points: 50,
    sortOrder: 16,
    verifier: 'hold-boinkerage',
    tags: ['NFT'],
    isActive: false,
  },
  {
    slug: 'daily-hold-fresh-ink',
    kind: 'daily',
    title: 'Hold Fresh Ink NFT',
    description:
      'Hold at least one Fresh Ink NFT, a collaboration between OpenSea and Ink, in your wallet to claim this daily reward.',
    actionUrl: 'https://opensea.io/collection/fresh-ink-opensea-x-ink',
    points: 30,
    sortOrder: 17,
    verifier: 'hold-fresh-ink',
    tags: ['NFT'],
  },
  // Campaigns (partner quests): one-time tasks grouped under a partner,
  // shown on the Quests page. Tasks are worth 0 XP; the partner's rewardXp
  // is paid once all of them are verified. Follows on X need a linked X
  // account and are taken on trust; the rest are checked.
  {
    // The slug keeps the old handle on purpose: renaming it would make a new
    // task and send everyone who already verified it back to redo it.
    slug: 'inkquests-follow-stanislav1w',
    kind: 'partner',
    partner: 'inkquests',
    title: 'Follow @stivcrypto on X',
    description: 'Follow the builder behind InkQuests on X.',
    actionUrl: 'https://x.com/intent/follow?screen_name=stivcrypto',
    points: 0,
    sortOrder: 1,
    verifier: 'x-follow-stivcrypto',
  },
  {
    slug: 'inkquests-follow-inkquests',
    kind: 'partner',
    partner: 'inkquests',
    title: 'Follow @inkquests on X',
    description: 'Follow InkQuests on X for news, new quests and rewards.',
    actionUrl: 'https://x.com/intent/follow?screen_name=inkquests',
    points: 0,
    sortOrder: 2,
    verifier: 'x-follow-inkquests',
  },
  {
    slug: 'inkquests-join-telegram',
    kind: 'partner',
    partner: 'inkquests',
    title: 'Join our Telegram group',
    description:
      'Join the InkQuests group on Telegram to chat with the community and get news first.',
    actionUrl: 'https://t.me/inkquests',
    points: 0,
    sortOrder: 3,
    verifier: 'telegram-join-inkquests',
  },
  {
    slug: 'inkquests-complete-daily-quest',
    kind: 'partner',
    partner: 'inkquests',
    title: 'Complete any daily quest',
    description: "Finish any of today's daily quests on the home page.",
    actionUrl: '/',
    points: 0,
    sortOrder: 4,
    verifier: 'any-daily-quest',
  },
  // Ink Hornet
  {
    slug: 'inkhornet-hold-inkhornet',
    kind: 'partner',
    partner: 'inkhornet',
    title: 'Hold an Ink Hornet NFT',
    description: 'Hold at least one Ink Hornet NFT in your wallet.',
    actionUrl: 'https://opensea.io/collection/ink-hornet',
    points: 0,
    sortOrder: 1,
    verifier: 'hold-ink-hornet',
  },
  {
    slug: 'inkhornet-follow-inkhornet',
    kind: 'partner',
    partner: 'inkhornet',
    title: 'Follow @inkthehornet on X',
    description:
      'Follow Ink Hornet on X to keep up with announcements and community news.',
    actionUrl: 'https://x.com/intent/follow?screen_name=inkthehornet',
    points: 0,
    sortOrder: 2,
    verifier: 'x-follow-inkhornet',
  },
  {
    slug: 'inkhornet-complete-daily-quest',
    kind: 'partner',
    partner: 'inkhornet',
    title: 'Complete any daily quest',
    description: "Finish any of today's daily quests on the home page.",
    actionUrl: '/',
    points: 0,
    sortOrder: 3,
    verifier: 'any-daily-quest',
  },
  // Boink
  {
    slug: 'boink-hold-boink',
    kind: 'partner',
    partner: 'boink',
    title: 'Hold a Boink NFT',
    description:
      'Hold at least one Boink NFT in your wallet or staked on boinkverse.ink/boink-staking.',
    actionUrl: 'https://opensea.io/collection/boinknfts',
    points: 0,
    sortOrder: 1,
    verifier: 'hold-boink',
  },
  {
    slug: 'boink-follow-boinkverse',
    kind: 'partner',
    partner: 'boink',
    title: 'Follow @boinkverse on X',
    description:
      'Follow Boink on X to keep up with announcements and community news.',
    actionUrl: 'https://x.com/intent/follow?screen_name=boinkverse',
    points: 0,
    sortOrder: 2,
    verifier: 'x-follow-boinkverse',
  },
  {
    slug: 'boink-complete-daily-quest',
    kind: 'partner',
    partner: 'boink',
    title: 'Complete any daily quest',
    description: "Finish any of today's daily quests on the home page.",
    actionUrl: '/',
    points: 0,
    sortOrder: 3,
    verifier: 'any-daily-quest',
  },
  // Inky Squad
  {
    slug: 'inky-squad-hold-inky-squad',
    kind: 'partner',
    partner: 'inky-squad',
    title: 'Hold an Inky Squad NFT',
    description: 'Hold at least one Inky Squad NFT in your wallet.',
    actionUrl: 'https://opensea.io/collection/inkysquad',
    points: 0,
    sortOrder: 1,
    verifier: 'hold-inky-squad',
  },
  {
    slug: 'inky-squad-follow-squidsonink',
    kind: 'partner',
    partner: 'inky-squad',
    title: 'Follow @squidsonink on X',
    description:
      'Follow Inky Squad on X to keep up with announcements and community news.',
    actionUrl: 'https://x.com/intent/follow?screen_name=squidsonink',
    points: 0,
    sortOrder: 2,
    verifier: 'x-follow-squidsonink',
  },
  {
    slug: 'inky-squad-complete-daily-quest',
    kind: 'partner',
    partner: 'inky-squad',
    title: 'Complete any daily quest',
    description: "Finish any of today's daily quests on the home page.",
    actionUrl: '/',
    points: 0,
    sortOrder: 3,
    verifier: 'any-daily-quest',
  },
  // Nado
  {
    slug: 'nado-follow-nadohq',
    kind: 'partner',
    partner: 'nado',
    title: 'Follow @nadoHQ on X',
    description:
      'Follow Nado on X to keep up with announcements and community news.',
    actionUrl: 'https://x.com/intent/follow?screen_name=nadoHQ',
    points: 0,
    sortOrder: 1,
    verifier: 'x-follow-nadohq',
  },
  {
    slug: 'nado-trade-futures',
    kind: 'partner',
    partner: 'nado',
    title: 'Trade futures on Nado',
    description: `Make any futures (perps) trade on Nado. Nado's stats can take up to 20 minutes to update. ${REFERRAL_NOTE}`,
    actionUrl: NADO_URL,
    points: 0,
    sortOrder: 2,
    verifier: 'nado-perp-trade',
  },
  {
    slug: 'nado-explore-arcade',
    kind: 'partner',
    partner: 'nado',
    title: 'Explore Nado Arcade',
    description: 'Open Nado Arcade and take a look around.',
    actionUrl: 'https://arcade.nado.xyz/',
    points: 0,
    sortOrder: 3,
    verifier: 'visit-nado-arcade',
  },
  {
    slug: 'nado-complete-daily-quest',
    kind: 'partner',
    partner: 'nado',
    title: 'Complete any daily quest',
    description: "Finish any of today's daily quests on the home page.",
    actionUrl: '/',
    points: 0,
    sortOrder: 4,
    verifier: 'any-daily-quest',
  },
  // Tydro
  {
    slug: 'tydro-follow-tydrohq',
    kind: 'partner',
    partner: 'tydro',
    title: 'Follow @tydrohq on X',
    description:
      'Follow Tydro on X to keep up with announcements and community news.',
    actionUrl: 'https://x.com/intent/follow?screen_name=tydrohq',
    points: 0,
    sortOrder: 1,
    verifier: 'x-follow-tydrohq',
  },
  {
    // Same check as the daily ETH supply quest, with its own minimum.
    slug: 'tydro-supply-weth-20usd',
    kind: 'partner',
    partner: 'tydro',
    title: 'Supply $20 of ETH on Tydro',
    description:
      'Supply at least $20 of ETH (or WETH) to the Tydro lending market in one transaction.',
    actionUrl: TYDRO_WETH_URL,
    points: 0,
    sortOrder: 2,
    verifier: 'tydro-supply-weth',
    minUsd: 20,
  },
  {
    slug: 'tydro-complete-daily-quest',
    kind: 'partner',
    partner: 'tydro',
    title: 'Complete any daily quest',
    description: "Finish any of today's daily quests on the home page.",
    actionUrl: '/',
    points: 0,
    sortOrder: 3,
    verifier: 'any-daily-quest',
  },
  // INKverse
  {
    slug: 'inkverse-hold-inkverse',
    kind: 'partner',
    partner: 'inkverse',
    title: 'Hold an INKverse NFT',
    description: 'Hold at least one INKverse NFT in your wallet.',
    actionUrl: 'https://opensea.io/collection/inkverse-920024436',
    points: 0,
    sortOrder: 1,
    verifier: 'hold-inkverse',
  },
  {
    slug: 'inkverse-follow-0x-snatch',
    kind: 'partner',
    partner: 'inkverse',
    title: 'Follow @0x_snatch on X',
    description: 'Follow the artist behind INKverse on X.',
    actionUrl: 'https://x.com/intent/follow?screen_name=0x_snatch',
    points: 0,
    sortOrder: 2,
    verifier: 'x-follow-0x-snatch',
  },
  {
    slug: 'inkverse-explore',
    kind: 'partner',
    partner: 'inkverse',
    title: 'Explore INKverse',
    description: 'Open the INKverse gallery and take a look around.',
    actionUrl: 'https://inkside.fun/inkverse',
    points: 0,
    sortOrder: 3,
    verifier: 'visit-inkverse',
  },
  {
    slug: 'inkverse-complete-daily-quest',
    kind: 'partner',
    partner: 'inkverse',
    title: 'Complete any daily quest',
    description: "Finish any of today's daily quests on the home page.",
    actionUrl: '/',
    points: 0,
    sortOrder: 4,
    verifier: 'any-daily-quest',
  },
  // Ink Bunnies
  {
    slug: 'ink-bunnies-hold-ink-bunnies',
    kind: 'partner',
    partner: 'ink-bunnies',
    title: 'Hold an Ink Bunnies NFT',
    description:
      'Hold at least one Ink Bunnies NFT in your wallet or staked on stake.inkbunnies.xyz.',
    actionUrl: 'https://opensea.io/collection/inkbunnies',
    points: 0,
    sortOrder: 1,
    verifier: 'hold-ink-bunnies',
  },
  {
    slug: 'ink-bunnies-follow-inkbunniesnft',
    kind: 'partner',
    partner: 'ink-bunnies',
    title: 'Follow @InkBunniesNFT on X',
    description:
      'Follow Ink Bunnies on X to keep up with announcements and community news.',
    actionUrl: 'https://x.com/intent/follow?screen_name=InkBunniesNFT',
    points: 0,
    sortOrder: 2,
    verifier: 'x-follow-inkbunniesnft',
  },
  {
    slug: 'ink-bunnies-complete-daily-quest',
    kind: 'partner',
    partner: 'ink-bunnies',
    title: 'Complete any daily quest',
    description: "Finish any of today's daily quests on the home page.",
    actionUrl: '/',
    points: 0,
    sortOrder: 3,
    verifier: 'any-daily-quest',
  },
  // Krak Mask
  {
    slug: 'krak-mask-follow-krakmask',
    kind: 'partner',
    partner: 'krak-mask',
    title: 'Follow @KrakMask on X',
    description: 'Follow Krak Mask on X for the daily memes and news.',
    actionUrl: 'https://x.com/intent/follow?screen_name=KrakMask',
    points: 0,
    sortOrder: 1,
    verifier: 'x-follow-krakmask',
  },
  {
    slug: 'krak-mask-hold-10k-krakmask',
    kind: 'partner',
    partner: 'krak-mask',
    title: 'Hold 10,000 KRAKMASK',
    description: 'Hold at least 10,000 KRAKMASK tokens in your wallet.',
    actionUrl: relayBuyUrl('0x32bCB803f696C99Eb263D60a05CAfD8689026575'),
    points: 0,
    sortOrder: 2,
    verifier: 'hold-krakmask-10k',
  },
  {
    slug: 'krak-mask-explore-krak-heads',
    kind: 'partner',
    partner: 'krak-mask',
    title: 'Explore Krak Heads',
    description:
      'Open the Krak Heads collection on OpenSea and take a look around.',
    actionUrl: 'https://opensea.io/collection/krak-heads-285086705',
    points: 0,
    sortOrder: 3,
    verifier: 'visit-krak-heads',
  },
  {
    slug: 'krak-mask-complete-daily-quest',
    kind: 'partner',
    partner: 'krak-mask',
    title: 'Complete any daily quest',
    description: "Finish any of today's daily quests on the home page.",
    actionUrl: '/',
    points: 0,
    sortOrder: 4,
    verifier: 'any-daily-quest',
  },
  // xStocks
  {
    slug: 'xstocks-join-xpoints',
    kind: 'partner',
    partner: 'xstocks',
    title: 'Join xStocks xPoints',
    description: `Open the xPoints page and connect your wallet to start earning points for your xStocks. ${REFERRAL_NOTE}`,
    actionUrl: 'https://defi.xstocks.fi/points?ref=INKQUESTS',
    points: 0,
    sortOrder: 1,
    verifier: 'visit-xstocks-points',
  },
  {
    slug: 'xstocks-follow-xstocksfi',
    kind: 'partner',
    partner: 'xstocks',
    title: 'Follow @xStocksFi on X',
    description: 'Follow xStocks on X for new listings and xPoints news.',
    actionUrl: 'https://x.com/intent/follow?screen_name=xStocksFi',
    points: 0,
    sortOrder: 2,
    verifier: 'x-follow-xstocksfi',
  },
  {
    slug: 'xstocks-hold-10usd-wspyx',
    kind: 'partner',
    partner: 'xstocks',
    title: 'Hold $10 of wSPYx',
    description: `Buy wSPYx, the S&P 500 xStock, and hold at least $10 of it in your wallet. Pay with USDG for the best price. ${REFERRAL_NOTE}`,
    // Our referral code, on CoW Swap's Ink USDG → wSPYx page.
    actionUrl:
      'https://swap.cow.fi/?ref=INKQUESTS#/57073/swap/USDG/0xE7E553Cd128F0011777323A0b44a7b96EA1CB540',
    points: 0,
    sortOrder: 3,
    verifier: 'hold-wspyx-10usd',
  },
  // BOI Part 1: S.E.X.
  {
    slug: 'boi-1-join-referral',
    kind: 'partner',
    partner: 'boi-part-1',
    title: 'Join BOI with our referral',
    description:
      "Connect your wallet on BOI's Referrals page and confirm InkQuests as your referrer. It's one onchain transaction, filled in for you.",
    actionUrl: BOI_REFERRAL_URL,
    points: 0,
    // First, so the referral is set before the user does anything else.
    sortOrder: 1,
    // A nice-to-have: someone already referred by another wallet can't do it.
    optional: true,
    verifier: 'register-boi-referral',
  },
  {
    slug: 'boi-1-follow-boi-market',
    kind: 'partner',
    partner: 'boi-part-1',
    title: 'Follow @boi_market on X',
    description: 'Follow BOI Market on X for BOI news and updates.',
    actionUrl: 'https://x.com/intent/follow?screen_name=boi_market',
    points: 0,
    sortOrder: 2,
    verifier: 'x-follow-boi-market',
  },
  {
    slug: 'boi-1-hold-boi',
    kind: 'partner',
    partner: 'boi-part-1',
    title: 'Hold a BOI',
    description:
      'Hold at least one BOI in your wallet. It pairs with a LadyBOI.',
    actionUrl: 'https://opensea.io/collection/boi-ink',
    points: 0,
    sortOrder: 3,
    verifier: 'hold-boi',
  },
  {
    slug: 'boi-1-hold-ladyboi',
    kind: 'partner',
    partner: 'boi-part-1',
    title: 'Hold a LadyBOI',
    description:
      'Hold at least one LadyBOI in your wallet. It pairs with a BOI.',
    actionUrl: 'https://opensea.io/collection/ladyboi',
    points: 0,
    sortOrder: 4,
    verifier: 'hold-ladyboi',
  },
  {
    slug: 'boi-1-sex',
    kind: 'partner',
    partner: 'boi-part-1',
    title: 'Start a S.E.X. event',
    description:
      'Pair your BOI with your LadyBOI on the S.E.X. page and start the event to birth a SmolBoi. It takes a small ETH fee.',
    actionUrl: `${BOI_WORK_URL}#sex`,
    points: 0,
    sortOrder: 5,
    verifier: 'sex-boi',
  },
  // BOI Part 2: Merge
  {
    slug: 'boi-2-join-referral',
    kind: 'partner',
    partner: 'boi-part-2',
    title: 'Join BOI with our referral',
    description:
      "Connect your wallet on BOI's Referrals page and confirm InkQuests as your referrer. Already did it in Part 1? Just verify.",
    actionUrl: BOI_REFERRAL_URL,
    points: 0,
    sortOrder: 1,
    // The same check as in Part 1, read from BOI's registry.
    optional: true,
    verifier: 'register-boi-referral',
  },
  {
    slug: 'boi-2-follow-boi-market',
    kind: 'partner',
    partner: 'boi-part-2',
    title: 'Follow @boi_market on X',
    description: 'Follow BOI Market on X for BOI news and updates.',
    actionUrl: 'https://x.com/intent/follow?screen_name=boi_market',
    points: 0,
    sortOrder: 2,
    verifier: 'x-follow-boi-market',
  },
  {
    slug: 'boi-2-hold-smolboi',
    kind: 'partner',
    partner: 'boi-part-2',
    title: 'Hold a SmolBoi',
    description:
      'Hold at least one SmolBoi in your wallet. To merge, you need two of the same level.',
    actionUrl: 'https://boi.market/collections/smolboi',
    points: 0,
    sortOrder: 3,
    verifier: 'hold-smolboi',
  },
  {
    slug: 'boi-2-merge',
    kind: 'partner',
    partner: 'boi-part-2',
    title: 'Merge your SmolBois',
    description:
      'Start a merge of two SmolBois of the same level on the Merge page. A success levels one up; an unshielded failure burns the fuel Smol.',
    actionUrl: `${BOI_WORK_URL}#merge`,
    points: 0,
    sortOrder: 4,
    verifier: 'merge-smolboi',
  },
  // Beast
  {
    slug: 'beast-follow-beastthemascot',
    kind: 'partner',
    partner: 'beast',
    title: 'Follow @BeastTheMascot on X',
    description: 'Follow Beast on X for the memes and community news.',
    actionUrl: 'https://x.com/intent/follow?screen_name=BeastTheMascot',
    points: 0,
    sortOrder: 1,
    verifier: 'x-follow-beastthemascot',
  },
  {
    slug: 'beast-hold-5k-beast',
    kind: 'partner',
    partner: 'beast',
    title: 'Hold 5,000 BEAST',
    description: 'Hold at least 5,000 BEAST tokens in your wallet.',
    actionUrl: relayBuyUrl('0xD95B9A5Fa7C2708fD4FE0E07E59bDE1Ef35b194a'),
    points: 0,
    sortOrder: 2,
    verifier: 'hold-beast-5k',
  },
  {
    slug: 'beast-complete-daily-quest',
    kind: 'partner',
    partner: 'beast',
    title: 'Complete any daily quest',
    description: "Finish any of today's daily quests on the home page.",
    actionUrl: '/',
    points: 0,
    sortOrder: 3,
    verifier: 'any-daily-quest',
  },
  // Rekt Ink
  {
    slug: 'rekt-ink-hold-rekt-ink',
    kind: 'partner',
    partner: 'rekt-ink',
    title: 'Hold a Rekt Ink NFT',
    description: 'Hold at least one Rekt Ink NFT in your wallet.',
    actionUrl: 'https://opensea.io/collection/rekt-ink',
    points: 0,
    sortOrder: 1,
    verifier: 'hold-rekt-ink',
  },
  {
    slug: 'rekt-ink-follow-rektink',
    kind: 'partner',
    partner: 'rekt-ink',
    title: 'Follow @RektInk on X',
    description:
      'Follow Rekt Ink on X to keep up with announcements and community news.',
    actionUrl: 'https://x.com/intent/follow?screen_name=RektInk',
    points: 0,
    sortOrder: 2,
    verifier: 'x-follow-rektink',
  },
  {
    slug: 'rekt-ink-complete-daily-quest',
    kind: 'partner',
    partner: 'rekt-ink',
    title: 'Complete any daily quest',
    description: "Finish any of today's daily quests on the home page.",
    actionUrl: '/',
    points: 0,
    sortOrder: 3,
    verifier: 'any-daily-quest',
  },
  // QUOTRONS
  {
    slug: 'quotrons-hold-quotron',
    kind: 'partner',
    partner: 'quotrons',
    title: 'Hold a Quotrons',
    description: 'Hold at least one Quotrons terminal in your wallet.',
    actionUrl: 'https://opensea.io/collection/quotrons404',
    points: 0,
    sortOrder: 1,
    verifier: 'hold-quotrons',
  },
  {
    slug: 'quotrons-follow-quotrons404',
    kind: 'partner',
    partner: 'quotrons',
    title: 'Follow @quotrons404 on X',
    description: 'Follow Quotrons on X for terminal news and updates.',
    actionUrl: 'https://x.com/intent/follow?screen_name=quotrons404',
    points: 0,
    sortOrder: 2,
    verifier: 'x-follow-quotrons404',
  },
  {
    slug: 'quotrons-explore-site',
    kind: 'partner',
    partner: 'quotrons',
    title: 'Explore Quotrons',
    description:
      'Open the Quotrons website and see how terminals are hardwired and lit.',
    actionUrl: 'https://www.quotrons.cash/',
    points: 0,
    sortOrder: 3,
    verifier: 'visit-quotrons',
  },
  {
    slug: 'quotrons-complete-daily-quest',
    kind: 'partner',
    partner: 'quotrons',
    title: 'Complete any daily quest',
    description: "Finish any of today's daily quests on the home page.",
    actionUrl: '/',
    points: 0,
    sortOrder: 4,
    verifier: 'any-daily-quest',
  },
  // AuraNodes
  {
    slug: 'auranodes-hold-auranode',
    kind: 'partner',
    partner: 'auranodes',
    title: 'Hold an AuraNode',
    description: 'Hold at least one AuraNode in your wallet.',
    actionUrl: 'https://opensea.io/collection/auranodes',
    points: 0,
    sortOrder: 1,
    verifier: 'hold-auranodes',
  },
  {
    // The slug keeps the old handle on purpose: renaming it would make a new
    // task and send everyone who already verified it back to redo it.
    slug: 'auranodes-follow-inkednodes',
    kind: 'partner',
    partner: 'auranodes',
    title: 'Follow @auranodes on X',
    description: 'Follow AuraNodes on X for drops and news.',
    actionUrl: 'https://x.com/intent/follow?screen_name=auranodes',
    points: 0,
    sortOrder: 2,
    verifier: 'x-follow-auranodes',
  },
  {
    slug: 'auranodes-explore-aftermint',
    kind: 'partner',
    partner: 'auranodes',
    title: 'Explore AfterMint',
    description:
      "Open AfterMint, powered by AuraNodes: swipe through Ink's NFTs and tokens to HODL or JEET and earn AM points.",
    actionUrl: 'https://www.aftermint.trade/welcome',
    points: 0,
    sortOrder: 3,
    verifier: 'visit-aftermint',
  },
  {
    slug: 'auranodes-complete-daily-quest',
    kind: 'partner',
    partner: 'auranodes',
    title: 'Complete any daily quest',
    description: "Finish any of today's daily quests on the home page.",
    actionUrl: '/',
    points: 0,
    sortOrder: 4,
    verifier: 'any-daily-quest',
  },
  // Thinkers_
  {
    slug: 'thinkers-hold-thinker',
    kind: 'partner',
    partner: 'thinkers',
    title: 'Hold a Thinker',
    description: 'Hold at least one Thinker NFT in your wallet.',
    actionUrl: 'https://opensea.io/collection/thinkers_',
    points: 0,
    sortOrder: 1,
    verifier: 'hold-thinkers',
  },
  {
    slug: 'thinkers-follow-thinkersclub',
    kind: 'partner',
    partner: 'thinkers',
    title: 'Follow @ThinkersClub_ on X',
    description: 'Follow Thinkers_ on X for news and updates.',
    actionUrl: 'https://x.com/intent/follow?screen_name=ThinkersClub_',
    points: 0,
    sortOrder: 2,
    verifier: 'x-follow-thinkersclub',
  },
  {
    slug: 'thinkers-explore-nftx',
    kind: 'partner',
    partner: 'thinkers',
    title: 'Explore Thinkers on NFTX',
    description:
      'Open the Thinkers_ collection on NFTX, where Thinkers trade through its liquidity pool.',
    actionUrl: 'https://nftx.io/ink/collections/thinkers',
    points: 0,
    sortOrder: 3,
    verifier: 'visit-nftx-thinkers',
  },
  {
    slug: 'thinkers-complete-daily-quest',
    kind: 'partner',
    partner: 'thinkers',
    title: 'Complete any daily quest',
    description: "Finish any of today's daily quests on the home page.",
    actionUrl: '/',
    points: 0,
    sortOrder: 4,
    verifier: 'any-daily-quest',
  },
  // Boinkerage
  {
    slug: 'boinkerage-hold-boinkerage',
    kind: 'partner',
    partner: 'boinkerage',
    title: 'Hold a Boinkerage NFT',
    description: 'Hold at least one Boinkerage NFT in your wallet.',
    actionUrl: 'https://opensea.io/collection/boinkeragenfts',
    points: 0,
    sortOrder: 1,
    verifier: 'hold-boinkerage',
  },
  {
    // Its own task, so it's done once more here even after the Boink
    // campaign's; the check is the same.
    slug: 'boinkerage-follow-boinkverse',
    kind: 'partner',
    partner: 'boinkerage',
    title: 'Follow @boinkverse on X',
    description:
      'Follow the Boinkverse on X for news on Boinkerage, Boink Critters and more.',
    actionUrl: 'https://x.com/intent/follow?screen_name=boinkverse',
    points: 0,
    sortOrder: 2,
    verifier: 'x-follow-boinkverse',
  },
  {
    slug: 'boinkerage-explore-boink-critters',
    kind: 'partner',
    partner: 'boinkerage',
    title: 'Explore Boink Critters',
    description:
      'Open Boink Critters, the Boinkverse online pixel game, linked with Boinkerage by the $BV token.',
    actionUrl: 'https://www.boinkverse.ink/boinkcritters/start',
    points: 0,
    sortOrder: 3,
    verifier: 'visit-boink-critters',
  },
  {
    slug: 'boinkerage-explore-boinkerage',
    kind: 'partner',
    partner: 'boinkerage',
    title: 'Explore Boinkerage',
    description:
      'Open Boinkerage and see how each NFT holds tokenized stocks in its own onchain vault (ERC-6551).',
    actionUrl: 'https://www.boinkverse.ink/boinkerage',
    points: 0,
    sortOrder: 4,
    verifier: 'visit-boinkerage',
  },
  {
    slug: 'boinkerage-complete-daily-quest',
    kind: 'partner',
    partner: 'boinkerage',
    title: 'Complete any daily quest',
    description: "Finish any of today's daily quests on the home page.",
    actionUrl: '/',
    points: 0,
    sortOrder: 5,
    verifier: 'any-daily-quest',
  },
  // ANITA
  {
    slug: 'anita-hold-5k-anita',
    kind: 'partner',
    partner: 'anita',
    title: 'Hold 5,000 ANITA',
    description: 'Hold at least 5,000 ANITA tokens in your wallet.',
    actionUrl: relayBuyUrl('0x0606FC632ee812bA970af72F8489baAa443C4B98'),
    points: 0,
    sortOrder: 1,
    verifier: 'hold-anita-5k',
  },
  {
    slug: 'anita-follow-anitaoninkcto',
    kind: 'partner',
    partner: 'anita',
    title: 'Follow @ANITAONINKCTO on X',
    description: 'Follow Anita on X for news and memes.',
    actionUrl: 'https://x.com/intent/follow?screen_name=ANITAONINKCTO',
    points: 0,
    sortOrder: 2,
    verifier: 'x-follow-anitaoninkcto',
  },
  {
    slug: 'anita-explore-nfts',
    kind: 'partner',
    partner: 'anita',
    title: 'Explore Anita NFTs',
    description: 'Open the Anita NFT collection on OpenSea.',
    actionUrl: 'https://opensea.io/collection/anitaonink',
    points: 0,
    sortOrder: 3,
    verifier: 'visit-anita-nfts',
  },
  {
    slug: 'anita-complete-daily-quest',
    kind: 'partner',
    partner: 'anita',
    title: 'Complete any daily quest',
    description: "Finish any of today's daily quests on the home page.",
    actionUrl: '/',
    points: 0,
    sortOrder: 4,
    verifier: 'any-daily-quest',
  },
  // Hookit
  {
    slug: 'hookit-explore-launchpad',
    kind: 'partner',
    partner: 'hookit',
    title: 'Explore Hookit',
    description:
      'Open the Hookit launchpad and browse the tokens launching on Ink.',
    actionUrl: 'https://www.hookit.fun/',
    points: 0,
    sortOrder: 1,
    verifier: 'visit-hookit',
  },
  {
    slug: 'hookit-follow-hookitfun',
    kind: 'partner',
    partner: 'hookit',
    title: 'Follow @hookitfun on X',
    description: 'Follow Hookit on X for new launches and news.',
    actionUrl: 'https://x.com/intent/follow?screen_name=hookitfun',
    points: 0,
    sortOrder: 2,
    verifier: 'x-follow-hookitfun',
  },
  {
    slug: 'hookit-hold-5k-hkt',
    kind: 'partner',
    partner: 'hookit',
    title: 'Hold 5,000 HKT',
    description: 'Hold at least 5,000 HKT, the Hookit token, in your wallet.',
    actionUrl:
      'https://www.hookit.fun/token/0xcf010BA185Fd6ee6027b141e2C32614D673f8258',
    points: 0,
    sortOrder: 3,
    verifier: 'hold-hookit-5k',
  },
  {
    slug: 'hookit-complete-daily-quest',
    kind: 'partner',
    partner: 'hookit',
    title: 'Complete any daily quest',
    description: "Finish any of today's daily quests on the home page.",
    actionUrl: '/',
    points: 0,
    sortOrder: 4,
    verifier: 'any-daily-quest',
  },
  // Otomate
  {
    slug: 'otomate-explore-launchpad',
    kind: 'partner',
    partner: 'otomate',
    title: 'Explore Otomate',
    description:
      'Open the Otomate launchpad and browse the tokens and NFT collections launching on Ink.',
    actionUrl: 'https://www.otomate.fun/',
    points: 0,
    sortOrder: 1,
    verifier: 'visit-otomate',
  },
  {
    slug: 'otomate-follow-otomate-trade',
    kind: 'partner',
    partner: 'otomate',
    title: 'Follow @otomate_trade on X',
    description: 'Follow Otomate on X for new launches and news.',
    actionUrl: 'https://x.com/intent/follow?screen_name=otomate_trade',
    points: 0,
    sortOrder: 2,
    verifier: 'x-follow-otomate-trade',
  },
  {
    slug: 'otomate-hold-500-oto',
    kind: 'partner',
    partner: 'otomate',
    title: 'Hold 500 OTO',
    description: 'Hold at least 500 OTO, the Otomate token, in your wallet.',
    actionUrl:
      'https://www.otomate.fun/swap?network=ink&token=0x0e04ca25b5cd15047946d89e21cbcdbae43a323b',
    points: 0,
    sortOrder: 3,
    verifier: 'hold-oto-500',
  },
  {
    slug: 'otomate-explore-nfts',
    kind: 'partner',
    partner: 'otomate',
    title: 'Explore 404 Machine NFTs',
    description: "Open 404 Machine, Otomate's NFT collection, on OpenSea.",
    actionUrl: 'https://opensea.io/collection/404-machine',
    points: 0,
    sortOrder: 4,
    verifier: 'visit-otomate-nfts',
  },
  {
    slug: 'otomate-complete-daily-quest',
    kind: 'partner',
    partner: 'otomate',
    title: 'Complete any daily quest',
    description: "Finish any of today's daily quests on the home page.",
    actionUrl: '/',
    points: 0,
    sortOrder: 5,
    verifier: 'any-daily-quest',
  },
  // BLOOP
  {
    slug: 'bloop-explore-site',
    kind: 'partner',
    partner: 'bloop',
    title: 'Explore Bloop',
    description: 'Open the Bloop website and meet the creatures from the deep.',
    actionUrl: 'https://www.bloopink.fun/',
    points: 0,
    sortOrder: 1,
    verifier: 'visit-bloop',
  },
  {
    slug: 'bloop-follow-bloophq',
    kind: 'partner',
    partner: 'bloop',
    title: 'Follow @BLOOPhq on X',
    description: 'Follow Bloop on X for news and updates.',
    actionUrl: 'https://x.com/intent/follow?screen_name=BLOOPhq',
    points: 0,
    sortOrder: 2,
    verifier: 'x-follow-bloophq',
  },
  {
    slug: 'bloop-buy-1-bloop',
    kind: 'partner',
    partner: 'bloop',
    title: 'Buy $1 of BLOOP',
    description: `Buy at least $1 of BLOOP on Ink, on Sentry or any DEX. ${REFERRAL_NOTE}`,
    actionUrl: sentryTokenUrl('0xbff795017ea6f7fbb2cc30cba4a22d123901ef79'),
    points: 0,
    sortOrder: 3,
    verifier: 'buy-bloop',
  },
  {
    slug: 'bloop-hold-nft',
    kind: 'partner',
    partner: 'bloop',
    title: 'Hold a Bloop NFT',
    description:
      'Hold at least one Bloop creature in your wallet. One forms when you hold 1,000,000 BLOOP.',
    actionUrl: 'https://www.bloopink.fun/app',
    points: 0,
    sortOrder: 4,
    verifier: 'hold-bloop-nft',
  },
  {
    slug: 'bloop-complete-daily-quest',
    kind: 'partner',
    partner: 'bloop',
    title: 'Complete any daily quest',
    description: "Finish any of today's daily quests on the home page.",
    actionUrl: '/',
    points: 0,
    sortOrder: 5,
    verifier: 'any-daily-quest',
  },
  // WIRED
  {
    slug: 'wired-explore-site',
    kind: 'partner',
    partner: 'wired',
    title: 'Explore Wired',
    description: 'Open the Wired website and plug in.',
    actionUrl: 'https://www.wired.art/',
    points: 0,
    sortOrder: 1,
    verifier: 'visit-wired',
  },
  {
    slug: 'wired-follow-wiredonink',
    kind: 'partner',
    partner: 'wired',
    title: 'Follow @WiredonInk on X',
    description: 'Follow Wired on X for news and updates.',
    actionUrl: 'https://x.com/intent/follow?screen_name=WiredonInk',
    points: 0,
    sortOrder: 2,
    verifier: 'x-follow-wiredonink',
  },
  {
    slug: 'wired-buy-1-wired',
    kind: 'partner',
    partner: 'wired',
    title: 'Buy $1 of WIRED',
    description: `Buy at least $1 of WIRED on Ink, on Sentry or any DEX. ${REFERRAL_NOTE}`,
    actionUrl: sentryTokenUrl('0xC7d264d906B488ef6660005af5450c979F58006c'),
    points: 0,
    sortOrder: 3,
    verifier: 'buy-wired',
  },
  {
    slug: 'wired-hold-nft',
    kind: 'partner',
    partner: 'wired',
    title: 'Hold a Wired NFT',
    description: 'Hold at least one Wired cat in your wallet.',
    actionUrl: 'https://opensea.io/collection/wiredonink',
    points: 0,
    sortOrder: 4,
    verifier: 'hold-wired-nft',
  },
  {
    slug: 'wired-complete-daily-quest',
    kind: 'partner',
    partner: 'wired',
    title: 'Complete any daily quest',
    description: "Finish any of today's daily quests on the home page.",
    actionUrl: '/',
    points: 0,
    sortOrder: 5,
    verifier: 'any-daily-quest',
  },
  // The Daily Ink
  {
    slug: 'daily-ink-explore-site',
    kind: 'partner',
    partner: 'daily-ink',
    title: 'Read The Daily Ink',
    description: "Open The Daily Ink and read today's paper.",
    actionUrl: 'https://www.thedailynft.ink/',
    points: 0,
    sortOrder: 1,
    verifier: 'visit-daily-ink',
  },
  {
    slug: 'daily-ink-follow-thedailyinknft',
    kind: 'partner',
    partner: 'daily-ink',
    title: 'Follow @thedailyinknft on X',
    description: 'Follow The Daily Ink on X for new papers and comics.',
    actionUrl: 'https://x.com/intent/follow?screen_name=thedailyinknft',
    points: 0,
    sortOrder: 2,
    verifier: 'x-follow-thedailyinknft',
  },
  {
    slug: 'daily-ink-mint-paper',
    kind: 'partner',
    partner: 'daily-ink',
    title: 'Mint a Daily Ink paper',
    description:
      "Mint today's paper, the weekly comic or a Project paper as an NFT on The Daily Ink.",
    actionUrl: 'https://www.thedailynft.ink/',
    points: 0,
    sortOrder: 3,
    verifier: 'mint-daily-ink',
  },
  {
    slug: 'daily-ink-complete-daily-quest',
    kind: 'partner',
    partner: 'daily-ink',
    title: 'Complete any daily quest',
    description: "Finish any of today's daily quests on the home page.",
    actionUrl: '/',
    points: 0,
    sortOrder: 4,
    verifier: 'any-daily-quest',
  },
  // WhenX Protocol
  {
    slug: 'whenx-explore-site',
    kind: 'partner',
    partner: 'whenx',
    title: 'Explore WhenX Protocol',
    description:
      'Open WhenX Protocol and see how your activity on Ink earns XP.',
    actionUrl: 'https://whenx.live/',
    points: 0,
    sortOrder: 1,
    verifier: 'visit-whenx',
  },
  {
    slug: 'whenx-follow-whenxink',
    kind: 'partner',
    partner: 'whenx',
    title: 'Follow @WhenXInk on X',
    description: 'Follow WhenX Protocol on X for news and updates.',
    actionUrl: 'https://x.com/intent/follow?screen_name=WhenXInk',
    points: 0,
    sortOrder: 2,
    verifier: 'x-follow-whenxink',
  },
  {
    slug: 'whenx-mint-passport',
    kind: 'partner',
    partner: 'whenx',
    title: 'Mint a WhenX Passport',
    description:
      'Connect your wallet on the Passport page and mint your WhenX Passport NFT for 0.0005 ETH. Already have one? Just verify.',
    actionUrl: 'https://whenx.live/passport',
    points: 0,
    sortOrder: 3,
    verifier: 'hold-whenx-passport',
  },
  {
    slug: 'whenx-complete-daily-quest',
    kind: 'partner',
    partner: 'whenx',
    title: 'Complete any daily quest',
    description: "Finish any of today's daily quests on the home page.",
    actionUrl: '/',
    points: 0,
    sortOrder: 4,
    verifier: 'any-daily-quest',
  },
  // Sentry
  {
    slug: 'sentry-follow-sentrylauncher',
    kind: 'partner',
    partner: 'sentry',
    title: 'Follow @sentrylauncher on X',
    description: 'Follow Sentry on X for news and updates.',
    actionUrl: 'https://x.com/intent/follow?screen_name=sentrylauncher',
    points: 0,
    sortOrder: 1,
    verifier: 'x-follow-sentrylauncher',
  },
  {
    slug: 'sentry-buy-100-sentry',
    kind: 'partner',
    partner: 'sentry',
    title: 'Buy 100 SENTRY',
    description: `Buy at least 100 SENTRY in one go on Ink, on Sentry or any DEX. ${REFERRAL_NOTE}`,
    actionUrl: sentryTokenUrl('0x33Fff28D963ecD1aF7BFcfFD271B688a137D46B8'),
    points: 0,
    sortOrder: 2,
    verifier: 'buy-sentry-100',
  },
  {
    slug: 'sentry-stake-100-sentry',
    kind: 'partner',
    partner: 'sentry',
    title: 'Stake 100 SENTRY for 30 days',
    description: `Stake at least 100 SENTRY with a 30-day lock or longer. You can verify right after staking, but the tokens can't be withdrawn until the lock ends. ${REFERRAL_NOTE}`,
    actionUrl: 'https://www.sentry.trading/stake?ref=INKQUESTS',
    points: 0,
    sortOrder: 3,
    verifier: 'stake-sentry-100',
  },
  {
    slug: 'sentry-complete-daily-quest',
    kind: 'partner',
    partner: 'sentry',
    title: 'Complete any daily quest',
    description: "Finish any of today's daily quests on the home page.",
    actionUrl: '/',
    points: 0,
    sortOrder: 4,
    verifier: 'any-daily-quest',
  },
];

type SeedChallenge = Omit<typeof challenges.$inferInsert, 'id' | 'createdAt'>;

// Challenges, each with its own leaderboard (see
// leaderboard/challenge.service.ts). Times are UTC; `endsAt` is exclusive.
// Only daily quests, check-ins and up to 5 referrals made during the
// challenge count, and only for wallets with a linked X account. Prizes are
// handed out by hand from the final standings.
const CHALLENGES: SeedChallenge[] = [
  {
    slug: 'challenge-2-inkverse',
    title: 'Leaderboard Challenge #2',
    // Oct 22 00:00 UTC through the Oct 28 23:59 UTC snapshot.
    startsAt: new Date('2026-10-22T00:00:00Z'),
    endsAt: new Date('2026-10-29T00:00:00Z'),
    places: 3,
    prize: '1 INKverse NFT',
    postUrl: 'https://x.com/inkquests/status/2112889305555235118',
    // First frames of the animated originals, in frontend/public/challenges.
    prizeItems: [
      {
        place: 2,
        name: 'INKverse #873',
        imageUrl: '/challenges/inkverse-873.webp',
        url: 'https://opensea.io/item/ink/0xfffbd67f37e1e9fd9d9ebef9b687daa72a33da64/873',
      },
      {
        place: 3,
        name: 'INKverse #428',
        imageUrl: '/challenges/inkverse-428.webp',
        url: 'https://opensea.io/item/ink/0xfffbd67f37e1e9fd9d9ebef9b687daa72a33da64/428',
      },
      {
        place: 1,
        name: 'INKverse #442',
        imageUrl: '/challenges/inkverse-442.webp',
        url: 'https://opensea.io/item/ink/0xfffbd67f37e1e9fd9d9ebef9b687daa72a33da64/442',
      },
    ],
  },
  {
    slug: 'challenge-3-boi',
    title: 'Leaderboard Challenge #3',
    // Nov 9 00:00 UTC through the Nov 15 23:59 UTC snapshot.
    startsAt: new Date('2026-11-09T00:00:00Z'),
    endsAt: new Date('2026-11-16T00:00:00Z'),
    places: 5,
    prize: '1 SmolBoi',
    prizeUrl: 'https://opensea.io/collection/smolboiwork',
    // The announcement on X; set once it's posted.
    postUrl:
      'https://x.com/inkquests/status/2119369201718583604?a=YfdQ-MEnFb5X9EqS2_U&s=20',
    // Same prize for every place, so no per-place cards; the prize's
    // picture is frontend/public/challenges/challenge-3-boi.png.
    prizeItems: null,
  },
  {
    slug: 'challenge-4-auranodes',
    title: 'Leaderboard Challenge #4',
    // Nov 23 00:00 UTC through the Nov 29 23:59 UTC snapshot.
    startsAt: new Date('2026-11-23T00:00:00Z'),
    endsAt: new Date('2026-11-30T00:00:00Z'),
    places: 11,
    prize: '1 AuraNode',
    prizeUrl: 'https://opensea.io/collection/auranodes',
    postUrl:
      'https://x.com/inkquests/status/2123779861042839784?a=edoDqSg56eA2NrJmAVY&s=20',
    // Same prize for every place; the picture is
    // frontend/public/challenges/challenge-4-auranodes.png.
    prizeItems: null,
  },
  {
    slug: 'challenge-5-gtd-auranodes',
    title: 'Leaderboard Challenge #5',
    // Dec 28 00:00 UTC through the Jan 3 23:59 UTC snapshot.
    startsAt: new Date('2026-12-28T00:00:00Z'),
    endsAt: new Date('2027-01-04T00:00:00Z'),
    places: 10,
    prize: 'InkQuests GTD + 1 AuraNode NFT',
    prizeUrl: 'https://opensea.io/collection/auranodes',
    postUrl: 'https://x.com/inkquests/status/2137450970950844500',
    // Same prize for every place; the picture, once added, is
    // frontend/public/challenges/challenge-5-gtd-auranodes.png.
    prizeItems: null,
  },
];

// Fail before touching the DB instead of half-applying a broken catalog.
const validate = () => {
  const partnerSlugs = new Set(PARTNERS.map((p) => p.slug));
  const errors: string[] = [];

  for (const list of [PARTNERS, QUESTS, CHALLENGES]) {
    const seen = new Set<string>();
    for (const { slug } of list) {
      if (seen.has(slug)) errors.push(`duplicate slug "${slug}"`);
      seen.add(slug);
    }
  }

  for (const c of CHALLENGES) {
    const starts = new Date(c.startsAt).getTime();
    const ends = new Date(c.endsAt).getTime();
    if (Number.isNaN(starts) || Number.isNaN(ends) || ends <= starts) {
      errors.push(`challenge "${c.slug}": endsAt must be after startsAt`);
    }
    if (c.places < 1) errors.push(`challenge "${c.slug}": places must be 1+`);
  }

  for (const q of QUESTS) {
    if (q.kind === 'partner' && !q.partner) {
      errors.push(`quest "${q.slug}": partner quests need a partner`);
    }
    if (q.kind !== 'partner' && q.partner) {
      errors.push(`quest "${q.slug}": only partner quests have a partner`);
    }
    if (q.verifier && !(q.verifier in VERIFIERS)) {
      errors.push(`quest "${q.slug}": unknown verifier "${q.verifier}"`);
    }
    if (q.partner && !partnerSlugs.has(q.partner)) {
      errors.push(`quest "${q.slug}": unknown partner "${q.partner}"`);
    }
  }

  if (errors.length) {
    throw new Error(`Invalid seed data:\n- ${errors.join('\n- ')}`);
  }
};

const toSnake = (s: string) =>
  s.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);

// On conflict, overwrite every column except the key and bookkeeping ones.
// A field left out of a seed entry resets to its column default.
const overwriteAll = (table: PgTable) =>
  Object.fromEntries(
    Object.keys(getTableColumns(table))
      .filter((c) => !['id', 'slug', 'createdAt'].includes(c))
      .map((c) => [c, sql.raw(`excluded.${toSnake(c)}`)]),
  );

async function main() {
  validate();

  const { db, pool } = createDatabase(process.env.DATABASE_URL!);
  try {
    await db.transaction(async (tx) => {
      const partnerRows = await tx
        .insert(partners)
        .values(PARTNERS)
        .onConflictDoUpdate({
          target: partners.slug,
          set: overwriteAll(partners),
        })
        .returning({ id: partners.id, slug: partners.slug });
      const partnerIds = new Map(partnerRows.map((p) => [p.slug, p.id]));

      await tx
        .update(partners)
        .set({ isActive: false })
        .where(notInArray(partners.slug, [...partnerIds.keys()]));

      await tx
        .insert(quests)
        .values(
          QUESTS.map(({ partner, ...q }) => ({
            ...q,
            partnerId: partner ? partnerIds.get(partner)! : null,
          })),
        )
        .onConflictDoUpdate({
          target: quests.slug,
          set: overwriteAll(quests),
        });

      await tx
        .update(quests)
        .set({ isActive: false })
        .where(
          notInArray(
            quests.slug,
            QUESTS.map((q) => q.slug),
          ),
        );

      // Removing a challenge from the list keeps its row, so past standings
      // stay; edit its dates instead to change it.
      if (CHALLENGES.length) {
        await tx
          .insert(challenges)
          .values(CHALLENGES)
          .onConflictDoUpdate({
            target: challenges.slug,
            set: overwriteAll(challenges),
          });
      }
    });

    console.log(
      `Seeded ${PARTNERS.length} partners, ${QUESTS.length} quests and ${CHALLENGES.length} challenges.`,
    );
  } finally {
    await pool.end();
  }
}

void main();
