// Report: had our users used Ink before they signed up? For each user it
// reads their wallet at the last block before their signup, over RPC: the
// transactions it had sent (its nonce) and whether it held any ETH. Prints
// a summary, all time and by signup week, and writes one CSV row per user.
// Reads only; nothing is stored.
//
//   npm run report:ink-history [-- out.csv]          (ts-node, e.g. locally)
//   node dist/database/report-ink-history.js [out.csv] (the production image)
//
// Needs DATABASE_URL; INK_RPC_URL is optional. Smart wallets send through a
// relayer, so some active ones show 0 transactions and count as new.
import { writeFileSync } from 'node:fs';
import { asc } from 'drizzle-orm';
import type { Address } from 'viem';
import { createInkClient } from '../chain/ink-client';
import { loadEnvFile } from '../config/load-env-file';
import { createDatabase } from './client';
import { users } from './schema';

loadEnvFile();

// RPC reads in flight at once, and attempts per wallet.
const CONCURRENCY = 8;
const ATTEMPTS = 3;

const GROUPS = [
  ['new', 'New to Ink (no transactions, no ETH)'],
  ['funded', 'Had ETH, never transacted'],
  ['light', '1-9 transactions'],
  ['active', '10-99 transactions'],
  ['heavy', '100+ transactions'],
] as const;
type Group = (typeof GROUPS)[number][0];

const groupOf = (txs: number, hadEth: boolean): Group =>
  txs === 0
    ? hadEth
      ? 'funded'
      : 'new'
    : txs < 10
      ? 'light'
      : txs < 100
        ? 'active'
        : 'heavy';

type Row = {
  address: string;
  signedUpAt: Date;
  block: number;
  txs: number;
  hadEth: boolean;
  group: Group;
};

const client = createInkClient(process.env.INK_RPC_URL);

// The last block before `at`. Ink makes a block about every second, so it's
// estimated from the latest block, then corrected from the estimate's own
// timestamp.
async function blockBefore(at: Date, ref: { number: number; time: number }) {
  const target = Math.floor(at.getTime() / 1000) - 1;
  let number = Math.max(0, ref.number - (ref.time - target));
  for (let i = 0; i < 4; i++) {
    const { timestamp } = await client.getBlock({
      blockNumber: BigInt(number),
    });
    const off = Number(timestamp) - target;
    if (off <= 0 && off > -2) break;
    number = Math.max(0, number - off);
  }
  return number;
}

async function read(
  user: { address: string; createdAt: Date },
  ref: { number: number; time: number },
): Promise<Row> {
  const block = await blockBefore(user.createdAt, ref);
  const blockNumber = BigInt(block);
  const address = user.address as Address;
  const [txs, balance] = await Promise.all([
    client.getTransactionCount({ address, blockNumber }),
    client.getBalance({ address, blockNumber }),
  ]);
  return {
    address: user.address,
    signedUpAt: user.createdAt,
    block,
    txs,
    hadEth: balance > 0n,
    group: groupOf(txs, balance > 0n),
  };
}

async function readWithRetries(
  user: { address: string; createdAt: Date },
  ref: { number: number; time: number },
) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await read(user, ref);
    } catch (err) {
      if (attempt >= ATTEMPTS) throw err;
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

// The Monday of the signup's UTC week, YYYY-MM-DD.
const weekOf = (at: Date) => {
  const day = new Date(
    Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()),
  );
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
};

const share = (part: number, whole: number) =>
  whole ? `${((part / whole) * 100).toFixed(1)}%` : '0%';

async function main() {
  const out = process.argv[2] ?? 'ink-history.csv';
  const { db, pool } = createDatabase(process.env.DATABASE_URL!);
  try {
    const all = await db
      .select({ address: users.address, createdAt: users.createdAt })
      .from(users)
      .orderBy(asc(users.id));
    console.log(`Reading ${all.length} wallets on Ink…`);

    const latest = await client.getBlock();
    const ref = {
      number: Number(latest.number),
      time: Number(latest.timestamp),
    };

    const rows: Row[] = [];
    const failed: string[] = [];
    for (let i = 0; i < all.length; i += CONCURRENCY) {
      await Promise.all(
        all.slice(i, i + CONCURRENCY).map(async (user) => {
          try {
            rows.push(await readWithRetries(user, ref));
          } catch (err) {
            failed.push(user.address);
            console.warn(`  ${user.address}: ${(err as Error).message}`);
          }
        }),
      );
      const done = Math.min(i + CONCURRENCY, all.length);
      if (done % 100 < CONCURRENCY || done === all.length) {
        console.log(`  ${done} / ${all.length}`);
      }
    }

    // All time.
    console.log(`\nBefore signing up (${rows.length} wallets):`);
    console.table(
      GROUPS.map(([key, label]) => {
        const n = rows.filter((r) => r.group === key).length;
        return { group: label, wallets: n, share: share(n, rows.length) };
      }),
    );

    // By signup week, oldest first.
    const weeks = new Map<string, Row[]>();
    for (const r of rows) {
      const week = weekOf(r.signedUpAt);
      weeks.set(week, [...(weeks.get(week) ?? []), r]);
    }
    console.log('By signup week (share of that week):');
    console.table(
      [...weeks]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([week, list]) => ({
          week,
          wallets: list.length,
          ...Object.fromEntries(
            GROUPS.map(([key]) => [
              key,
              share(list.filter((r) => r.group === key).length, list.length),
            ]),
          ),
        })),
    );

    // One row per wallet, oldest signup first.
    const csv = [
      'address,signed_up_at,block,txs_before_signup,had_eth,group',
      ...rows
        .sort((a, b) => a.signedUpAt.getTime() - b.signedUpAt.getTime())
        .map((r) =>
          [
            r.address,
            r.signedUpAt.toISOString(),
            r.block,
            r.txs,
            r.hadEth,
            r.group,
          ].join(','),
        ),
    ].join('\n');
    writeFileSync(out, `${csv}\n`);
    console.log(`Wrote ${rows.length} rows to ${out}`);

    if (failed.length) {
      console.warn(
        `${failed.length} wallets couldn't be read (the RPC failed); run again to retry them.`,
      );
    }
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
