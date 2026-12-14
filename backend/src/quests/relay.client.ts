import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ink } from 'viem/chains';
import type { Env } from '../config/env';

// One Relay request (a bridge or swap), from GET /published-requests,
// reduced to what the bridge check needs.
export type RelayRequest = {
  id: string;
  // 'success' once the funds arrived; also 'failure' and 'refund'.
  status: string;
  user: string;
  recipient: string | null;
  createdAt: string;
  inTxs: { chainId: number; hash: string }[];
  outTxs: { chainId: number; hash: string }[];
  // What arrived on Ink, or what was sent when Relay doesn't say; null when
  // it gives neither. Relay no longer gives a USD amount: the check prices
  // it (see relayAmountUsd).
  received: {
    address: string;
    symbol: string;
    decimals: number;
    // In the currency's smallest unit.
    amount: string;
  } | null;
};

type PublishedTx = { txHash?: string; chainId?: number };
type PublishedAmount = {
  currency?: {
    address?: string;
    symbol?: string;
    decimals?: number;
  };
  amount?: string;
} | null;

type PublishedRequest = {
  id: string;
  status: string;
  user: string;
  recipient: string | null;
  createdAt: string;
  data?: {
    inTxs?: PublishedTx[];
    outTxs?: PublishedTx[];
    route?: {
      actual?: {
        origin?: { inputCurrency?: PublishedAmount } | null;
        destination?: { outputCurrency?: PublishedAmount } | null;
      } | null;
    } | null;
  };
};

// Enough for one wallet's day; more would be a bot.
const PAGE_SIZE = '50';

const txs = (list: PublishedTx[] | undefined) =>
  (list ?? []).flatMap((t) =>
    t.txHash && t.chainId !== undefined
      ? [{ chainId: t.chainId, hash: t.txHash }]
      : [],
  );

const amountOf = (a: PublishedAmount | undefined) => {
  const c = a?.currency;
  if (!a?.amount || !c?.address || c.decimals === undefined) return null;
  return {
    address: c.address,
    symbol: c.symbol ?? '',
    decimals: c.decimals,
    amount: a.amount,
  };
};

const toRequest = (r: PublishedRequest): RelayRequest => {
  const route = r.data?.route?.actual;
  return {
    id: r.id,
    status: r.status,
    user: r.user,
    recipient: r.recipient,
    createdAt: r.createdAt,
    inTxs: txs(r.data?.inTxs),
    outTxs: txs(r.data?.outTxs),
    received:
      amountOf(route?.destination?.outputCurrency) ??
      amountOf(route?.origin?.inputCurrency),
  };
};

// Relay's API, for bridges to Ink. GET /requests/v2 was retired on Nov 24,
// 2026; /requests/v3 only lists requests made with our own API key, so
// bridges made on relay.link or elsewhere come from /published-requests,
// which lists finished requests (a minute old or more) across integrators.
// Both need an API key (RELAY_API_KEY, from the Relay dashboard).
@Injectable()
export class RelayClient {
  private readonly baseUrl: string;
  private readonly apiKey?: string;

  constructor(config: ConfigService<Env, true>) {
    this.baseUrl = config.get('RELAY_API_URL', { infer: true });
    this.apiKey = config.get('RELAY_API_KEY', { infer: true });
  }

  // Finished Relay requests to Ink since `from` that involve `address`. The
  // `user` filter matches the sender and also the recipient, so the caller
  // still has to check who received the funds.
  async requestsToInk(address: string, from: Date): Promise<RelayRequest[]> {
    if (!this.apiKey) throw new Error('RELAY_API_KEY is not set');
    const params = new URLSearchParams({
      user: address,
      destinationChainId: String(ink.id),
      startTimestamp: String(Math.floor(from.getTime() / 1000)),
      limit: PAGE_SIZE,
    });
    const res = await fetch(`${this.baseUrl}/published-requests?${params}`, {
      headers: { 'x-api-key': this.apiKey },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      // Relay's message says why (a bad key, a bad parameter…); it never
      // echoes the key.
      const reason = (await res.text().catch(() => '')).slice(0, 300);
      throw new Error(`Relay API responded with ${res.status}: ${reason}`);
    }

    const body = (await res.json()) as { requests?: PublishedRequest[] };
    return (body.requests ?? []).map(toRequest);
  }
}
