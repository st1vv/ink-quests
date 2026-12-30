# InkQuests backend

NestJS API for InkQuests: users (wallet addresses), quest catalog, quest completions and points.

## Stack

- NestJS 11
- PostgreSQL 17 (Docker for local dev)
- Drizzle ORM + drizzle-kit migrations
- zod for env validation

## Local setup

The usual way is the whole stack in Docker, see the [root README](../README.md).

To run only the backend on the host (Node 22+), with Postgres from the root `docker-compose.yml`:

```bash
npm install
cp .env.example .env   # defaults match the root docker-compose.yml
npm run db:up          # start only the postgres service and wait until healthy
npm run db:migrate     # apply migrations from ./drizzle
npm run db:seed        # upsert starter partners and daily quests
npm run start:dev
```

Check it: `GET http://localhost:3000/health` → `{"status":"ok","db":"up"}`.

## Database scripts

| Script                | What it does                                              |
| --------------------- | --------------------------------------------------------- |
| `npm run db:up`       | Start the Postgres container                              |
| `npm run db:down`     | Stop it (data is kept in the `postgres-data` volume)      |
| `npm run db:generate` | Create a migration after editing `src/database/schema.ts` |
| `npm run db:migrate`  | Apply pending migrations                                  |
| `npm run db:seed`     | Upsert the starter quest catalog (safe to re-run)         |
| `npm run db:studio`   | Open Drizzle Studio to browse data                        |

## Environment

See `.env.example`. The app refuses to start if a variable is missing or invalid.

| Variable           | Description                                                                         |
| ------------------ | ----------------------------------------------------------------------------------- |
| `PORT`             | HTTP port (default 3000)                                                            |
| `DATABASE_URL`     | Postgres connection string                                                          |
| `FRONTEND_ORIGIN`  | Origin allowed by CORS, with credentials; also the SIWE domain                      |
| `INK_RPC_URL`      | Optional Ink RPC for smart-wallet signature checks                                  |
| `EXPLORER_API_KEY` | Blockscout PRO API key for quest checks; required in production                     |
| `EXPLORER_API_URL` | Optional override of the Blockscout API base URL                                    |
| `RELAY_API_URL`    | Relay API for bridge quests (default: https://api.relay.link)                       |
| `NADO_ARCHIVE_URL` | Nado archive API for futures quests (default: https://api.prod.nado.xyz/archive/v1) |
| `CHECKIN_CONTRACT` | Paid CheckIn contract on Ink (`contracts/`); unset keeps check-ins free             |
| `ADMIN_ADDRESSES`  | Comma-separated wallets allowed to see the admin pages (`/admin`)                   |

## Auth (Sign-In with Ethereum)

The frontend signs a SIWE message with the connected wallet; the backend checks it and sets
an HttpOnly session cookie (`inkquests_session`, 30 days).

| Route               | What it does                                                        |
| ------------------- | ------------------------------------------------------------------- |
| `GET /auth/nonce`   | Single-use nonce, valid 10 minutes                                  |
| `POST /auth/verify` | `{ message, signature }` → creates the user if new, sets the cookie |
| `GET /auth/session` | `{ address }` of the current session, or `{ address: null }`        |
| `POST /auth/logout` | Deletes the session and clears the cookie                           |

The message must be for the `FRONTEND_ORIGIN` host and Ink's chain id (57073). To require a
signed-in user on a route, import `AuthModule` and add `@UseGuards(AuthGuard)`; read the user
with `@CurrentUser()`.

## Quest catalog

The catalog lives in code: `src/database/seed.ts` is the source of truth.

1. Add a partner to `PARTNERS` and/or a quest to `QUESTS` (`kind: 'daily'`, or
   `kind: 'partner'` with `partner: '<partner slug>'`).
2. Run `npm run db:seed` (from the repo root in Docker, or here on the host).
3. Commit the change.

Rows are matched by `slug`, so never rename one; every other field is overwritten on each run.
A partner or quest removed from the file is deactivated rather than deleted, since completions
reference it. A quest with `verifier: null` is listed but can't be claimed yet.

### Daily rotation

The daily quests in `seed.ts` are a pool: each UTC day shows **3** of them, picked from 3
different groups and avoiding the previous day's groups when possible (`src/catalog/rotation.ts`).
The pick depends only on the day, and the day's set is stored in `daily_quest_schedule` the first
time the day is requested, so it stays the same for everyone all day. Only quests with a verifier
are picked, and only the day's set can be claimed.

Amount quests (swap, supply, bridge) come in $1 / $5 / $10 variants built by `tiered()` in
`seed.ts`: each step is worth 10 XP more, sets `minUsd` on the quest (which overrides the
verifier's minimum), and shares a `groupKey`, so a day never shows two variants of one quest.

Public routes: `GET /quests/daily` (today's 3), `GET /partners`, `GET /partners/:slug` (with its quests).

## Claiming quests

`POST /quests/:id/claim` (signed in) looks the user's transactions up on the Ink explorer
(Blockscout) and records a completion when one matches the quest's verifier. Daily quests count
transactions since 00:00 UTC and can be claimed once per UTC day; partner quests count
transactions since the quest was added and can be claimed once. `GET /me/completions` returns the
ids completed for the current period.

To make a quest claimable, add an entry to `VERIFIERS` in `src/quests/verifiers.ts` and set the
quest's `verifier` in `seed.ts` to its key (the seed rejects unknown keys). An entry is a list of
accepted calls; the quest is done when any of them matches:

```ts
'tydro-supply-weth': [
  {
    type: 'contract-call',
    contracts: ['0x…'], // from the protocol's docs or onchain wiring
    methods: ['0x617ba037'], // optional: only these function selectors count
    firstArg: '0x4200…0006', // optional: the first argument must be this address
    // optional: the amount (tx value or the second argument) must be worth at least this much;
    // priced by Tydro's AaveOracle, or at $1 for stablecoins with `pegged: true`
    minUsd: { usd: 1, asset: '0x4200…0006', decimals: 18, amountFrom: 'secondArg' },
  },
  // …another way to do the same quest, e.g. through a gateway contract
],
```

The Uniswap swap quest uses `{ type: 'dex-swap', dex: 'uniswap', minUsd: 1 }`: a successful swap
through either of Uniswap's UniversalRouters on Ink (`0x1129…1fa0` and Universal Router 2.1.2
`0x661E…F08d`, from Uniswap's v4 deployments), through its v4, v3 or v2 pools. The swap is valued
by its WETH side (ETH sent, WETH in, or the guaranteed WETH out) at Tydro's oracle price or its
dollar side (USD₮0, USDC or USDG) at $1, whichever passes; swaps with neither can't be valued and
don't count. See `src/quests/swap.ts`.

Token buys (`token-buy`) link to Relay's ETH → token swap; any DEX or aggregator counts. A token
counts when it arrives from a contract, or from Relay's solver (`0xf70d…dbef`), which fills buys
paid on another chain with a plain transfer.

The Velodrome swap quest uses `{ type: 'velodrome-swap', minUsd: 1 }`: a successful swap through
Velodrome's UniversalRouter `0xcAF2…7c67`, the address its app is built with for Ink (the older
router in Velodrome's `deployment-addresses/ink.json` isn't used by the app). Slipstream (V3) and
V2 pools both count. The swap is valued by its WETH side at Tydro's oracle price or its dollar side
(USD₮0, USDC or USDG) at $1, whichever passes; swaps with neither token can't be valued and don't count. See
`src/quests/velodrome.ts`.

Holder quests use `{ type: 'nft-holder', contract: '0x…' }` instead: the claim passes when the
wallet holds at least one token of that ERC-721 collection (`balanceOf` over RPC), with no
transaction to find. Only the balance counts, so one NFT moved between wallets can be claimed by
each of them.

Bridge quests use `{ type: 'relay-bridge', fromChains: [1, 8453, …], minUsd: 1 }`: the claim asks
Relay's API (`RELAY_API_URL`) for today's bridges to Ink that involve the wallet and passes on a
successful one received by that wallet, from one of `fromChains`, worth at least `minUsd`. The Ink
transaction Relay names must also be found as successful over RPC, and its hash is stored.

Futures quests use `{ type: 'nado-perp-volume', minUsd: 50 }`: the claim asks Nado's archive API
(`NADO_ARCHIVE_URL`, `portfolio_calendar`) for the perp volume the wallet traded since the start of
the quest's window, summed over its four app subaccounts (`default` … `default_3`). Nado's stats can
run ~20 minutes behind its trades, and orderbook trades have no transaction of the user's own, so
no hash is stored.

Only transactions the wallet sent itself are found, so smart wallets that go through an ERC-4337
bundler can't claim yet.

## Progress and levels

`GET /me/progress` (signed in) returns `{ totalXp, level, levelXp, nextLevelXp, streak,
checkedInToday, week, checkInXp, streakBonusXp, streakBonusEvery, checkInsToBonus }`; `week` is Monday to Sunday of the current UTC
week, true where the user checked in. `totalXp` sums quest completions, check-ins, referral
rewards and campaign rewards. `levelXp` / `nextLevelXp` are the total XP at which the current and
next level start.

- **Level**: reaching level L takes `125 · L · (L − 1)` XP in total (0, 250, 750, 1500, 2500, …),
  so each level needs 250 XP more than the previous one. The curve lives in
  `src/progress/level.ts`.
- **Paid check-in**: with `CHECKIN_CONTRACT` set, a check-in is paid first on the CheckIn
  contract (`contracts/`, ~$0.05 in ETH). `POST /me/check-in` then reads the wallet's
  `lastCheckInDay` from the contract and credits that day, today or (for a payment just before
  midnight) yesterday; 422 until the payment is on chain. Reading the contract rather than a
  transaction means a paid check-in that never reached us is credited on the next try.
  `GET /me/progress` returns `checkInContract` (null while check-ins are free).
- **Check-in**: `POST /me/check-in` gives 10 XP, once per UTC day (409 on a repeat). Every 3rd
  day in a row (the 3rd, 6th, 9th… day of the streak) also gives a 10 XP streak bonus
  (`bonus_points`); `checkInsToBonus` says how many check-ins until the next one. The values are
  constants in `src/progress/progress.service.ts` and `streak.ts`; past check-ins keep what they
  paid (before, the bonus was for the Sunday check-in completing a Monday-Sunday week).
- **Streak**: consecutive UTC days with a check-in; quests don't count toward it. It stays alive
  through today if the last check-in was yesterday.

## Leaderboard

- `GET /leaderboard` (public): top 100 users by total XP (quests + check-ins) as
  `{ rank, address, name, xp, level }[]` (`name` is the display name, null when unset). Every user has their own rank: on equal XP, whoever reached
  it first (earlier last XP-earning action) is ahead, then whoever signed up first. Users without
  XP aren't listed.
- `GET /me/rank` (signed in): `{ rank, name, xp, xpToNextRank }`, also for users outside the top.
  `rank` is null until the user has XP; `xpToNextRank` is what it takes to pass the user one
  place above (1 XP if they have the same XP), null for first place.

Both aggregate all completions on every request, which is fine for now; cache or precompute the
totals once that gets slow.

## Profile

Signed-in extras for the profile page, next to `/me/progress` and `/me/rank`:

- `GET /me/stats`: `{ joinedAt, displayName, questsCompleted }`.
- `PUT /me/name` with `{ name }`: sets the display name shown instead of the address on the
  leaderboard; an empty name clears it. 3-20 of `A-Z a-z 0-9 _ -`, unique ignoring case (409 when
  taken), and names that could pass for the team (`admin`, `support`, `kraken`, …) are refused.
  Rules live in `src/profile/display-name.ts`.
- `GET /me/activity`: the latest 10 XP-earning actions, newest first, as
  `{ type: 'check-in' | 'quest' | 'referral' | 'campaign' | 'bonus', title, points, bonusPoints, at, txHash, day }[]`.

## Admin

Open only to signed-in wallets listed in `ADMIN_ADDRESSES`; everyone else gets a 404. The
frontend shows them in its admin pages (`/admin`, `/admin/posts`, `/admin/whitelist`, `/admin/xp`,
`/admin/users/:address`), which aren't linked anywhere.

- `GET /admin/stats`: the counts on the stat cards (`users`, `usersWithXp`, `questsCompleted`,
  `dailyQuestsCompleted`, `socialQuestsCompleted`, `partnerQuestsCompleted`,
  `weeklyMissionsClaimed`, `checkIns`, `transactions`, `transactionUsers`).
  `weeklyMissionsClaimed` counts claimed weekly missions and isn't part of `questsCompleted`. Social quests are daily quests tagged `Social` and
  count apart from the other daily quests. A partner quest counts once its whole campaign is
  done, so `questsCompleted` is daily + social + finished campaigns; `transactions` counts completions with a
  `tx_hash`.
- `GET /admin/stats/:view?page=&address=`: the list behind one card, 50 per page, as
  `{ total, page, pageSize, items }`. `view` is one of `users`, `users-with-xp`, `quests`,
  `daily-quests`, `social-quests`, `partner-quests`, `weekly-missions`, `check-ins`, `transactions`, `transaction-wallets` (see
  `STATS_VIEWS` in `statistics.service.ts` for each list's fields). `address` narrows it to one
  wallet.
- `GET /admin/xp-grants`: the latest 50 XP grants, newest first, as
  `{ id, address, name, points, reason, grantedBy, createdAt }[]`.
- `POST /admin/xp-grants` with `{ address, points, reason }`: gives a signed-up user XP by
  hand (`xp_grants`); negative `points` take it away. It counts everywhere XP does except
  challenge boards, and shows in the user's activity as a `bonus` row with the reason as title.
- `GET /admin/users/:address/activity?page=`: everything a user did, newest first, 50 per page,
  as `{ total, page, pageSize, items }`. Items are `GET /me/activity` rows plus `partner`, and
  campaign tasks (0 XP) are listed too. An unknown wallet is a 400, not a 404.

## Challenges

A challenge has its own leaderboard. Challenges are set by hand in `CHALLENGES` in `seed.ts`
(slug, title, `startsAt`, exclusive `endsAt`, prize `places`, `prize`, optional `postUrl`) and
upserted by slug on every seed. Prizes are handed out by hand from the final standings.

- Score: XP earned between `startsAt` and `endsAt` from daily quests (the "like & repost" quest
  included), check-ins with their streak bonus, weekly missions claimed, and each player's first 5 referral rewards
  (`CHALLENGE_REFERRAL_LIMIT`). Partner quests don't count. Total XP and the global leaderboard
  are unaffected; referrals past the limit still pay XP.
- Who takes part: wallets with a linked X account once X linking is set up (`X_CLIENT_*`),
  everyone until then. Our own wallets (`HIDDEN_ADDRESSES`) are left out, as on the leaderboard.
  Ties go to whoever reached the score first.
- `GET /challenge`: the running challenge, else the next one, else the last one that ended, with
  its top 100 as `{ challenge, top }`. `challenge` is null when none is set, else it has `slug`,
  `title`, `startsAt`, `endsAt`, `status` (`live`, `ended`, `upcoming`), `places`, `prize`,
  `postUrl`, `referralLimit` and `xRequired`; `top` is `{ rank, address, name, score }[]`.
- `GET /me/challenge`: `{ rank, score, eligible, xLinked, referralsCounted }`, or `null`.

**Like & repost.** The daily quest `daily-x-like-repost` (verifier `{ type: 'x-like-repost' }`)
isn't in the rotation: it shows, after the rotating quests, on every UTC day that has a post of
the day (`social_posts`), and that post is its link. Taken on trust like a follow, with the same
linked-X rule. Admins set the posts on the admin Social page (`/admin/social`):
`GET /admin/social-posts` (a week back to two weeks ahead) and `PUT /admin/social-posts/:day`
with `{ postUrl }` (an x.com or twitter.com post link; empty removes it).

**Quests on their own days.** Daily quests whose verifier lists `days` ("share your progress",
the daily Telegram join) stay out of the rotation and show on those days, plus any day an admin
turns them on from the same page (`social_quest_days`): `GET /admin/social-posts` also returns
`quests` (each with the `fixedDays` its verifier sets) and `questDays`, and
`PUT /admin/social-quests/:day` with `{ questId, on }` turns one on or off for that UTC day.

## Referrals

- Every user gets an 8-character invite code (no 0/O/1/I), created the first time
  `GET /me/referrals` is called; the invite link is `<frontend>/?ref=<code>`.
- `POST /auth/verify` takes an optional `ref`. It links the new user to the referrer only when
  that sign-in creates the account; existing users are never re-assigned, and a bad code is
  ignored rather than failing the login.
- The referrer gets 50 XP (`REFERRAL_XP` in `src/referrals/referrals.service.ts`) once the invited
  user has completed an onchain quest and, when X linking is set up (`X_CLIENT_*`), linked an X
  account. Either can come first: the check runs after every onchain quest claim and after an X
  link. Paid once per invited user (`referral_rewards`, unique `referred_id`). Waiting for an
  onchain quest and a unique X account keeps free sign-ups from farming it.
- `GET /me/referrals`: `{ code, invited, rewarded, xpEarned, rewardXp }`. Referral XP counts in
  `/me/progress`, the leaderboard and `/me/activity` (type `referral`).

## Whitelist

The form on the NFTs page for the InkQuests NFT mint. It stays "coming soon" until an admin sets the
post on X and opens it, and one row per user goes into `whitelist_entries`.

- `GET /whitelist` → `{ status: 'soon' | 'open' | 'closed', postUrl }`; `postUrl` only while open.
- `GET /me/whitelist` → `{ entry }`, null until the user joins.
- `POST /me/whitelist` with `{ commentUrl, address, gtdCode? }`: joins. Needs a linked X account (once
  `X_CLIENT_*` is set). `address` is the wallet to mint with, any wallet. The comment is checked like
  a shared stats post (X's oEmbed): written by the linked account, tags the post's author, newer than
  the post, and not used by anyone else. oEmbed doesn't say what a post replies to, so a separate
  post that tags the author passes too. The like and repost are taken on trust.
- `POST /me/whitelist/gtd` with `{ gtdCode }`: adds a code after joining, while the form is open.
- `GET /admin/whitelist`: the settings, everyone who joined with their total XP, and the GTD codes.
- `PUT /admin/whitelist` with `{ postUrl, isOpen }`: sets the post, opens or closes the form.
- `POST /admin/whitelist/codes` with `{ count, note }`: makes up to 200 one-time GTD codes
  (`GTD-XXXX-XXXX`). A code gives its user GTD, a guaranteed free mint.

The form doesn't ask for a GTD code: GTD spots get a form of their own later, and until then no page
takes the codes.

## X accounts and partner quests

Wallets link an X account with OAuth 2.0 + PKCE: `GET /auth/x/start` (signed in, opened as a
full-page navigation) redirects to X, X redirects back to `GET /auth/x/callback`, which stores the
X user id and handle and sends the browser to `<frontend>/profile?x=<result>` (`/auth/x/start?from=nfts`
returns to `/nfts` instead). No tokens are kept.
One X account per wallet (unique `x_user_id`), and a wallet can't switch to another X account, so
X tasks can't be farmed across wallets. `GET /me/x` → `{ available, username }`.

### Partner quests (campaigns)

The Quests page lists campaigns: partners (`PARTNERS` in `seed.ts`) with one-time tasks, which are
`kind: 'partner'` quests with `partner: '<slug>'`. `GET /partners` returns only partners with active
tasks, plus `tasks`, `rewardXp` and `isNew` (added in the last 7 days); `GET /partners/:slug` returns the tasks with a `type` for the UI
(`x-follow`, `nft-holder`, `token-stake`, `daily-quest`, `onchain`). A task uses any verifier; two are campaign
specific:

- `{ type: 'x-follow', handle }`: follow an X account. Not checked with X (its API charges per read
  and has no cheap "does A follow B" lookup): the follow is taken on trust. Once X linking is set
  up (`X_CLIENT_*`), the claim also needs a linked X account; without it, follows verify with no X
  account and the profile hides the X card.
- `{ type: 'daily-quest-done' }`: the user has completed at least one daily quest.

Neither is an onchain action by the user, so they don't pay referral rewards. A partner with an
empty `imageUrl` gets a gradient banner on the frontend.

**Reward.** Tasks are worth 0 XP and are only verified one by one (the usual
`POST /quests/:id/claim`, recording a 0 XP completion). The campaign pays the partner's
`rewardXp` once, when every active task is verified: `POST /partners/:slug/claim` (422 with how many
tasks are left, 409 if already claimed). Rewards live in `campaign_rewards` and count toward XP, the
leaderboard and activity (type `campaign`); `GET /me/campaigns` → `{ claimed: slug[] }`.

Setup: create a project and app on developer.x.com, turn on **OAuth 2.0** as a **Web App**
(confidential client), set the callback URL to `X_REDIRECT_URI` and the website to the frontend,
then set `X_CLIENT_ID`, `X_CLIENT_SECRET` and `X_REDIRECT_URI`. Linking reads `/2/users/me` once,
which X bills under its pay-per-use pricing.
