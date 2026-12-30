import nftUrl from "@/app/whitelist/507.png";

export type NewsItem = {
  // The day it went live, YYYY-MM-DD.
  date: string;
  title: string;
  text: string;
  // A page of the app.
  to: string;
  // Shown as a small square, cropped to its middle; a quest's campaign
  // banner works as is.
  imageUrl: string;
};

// What's new in the app, newest first. Add new items at the top; old
// ones drop out by themselves, so they can be left or removed.
const NEWS: NewsItem[] = [
  {
    date: "2026-12-30",
    title: "InkQuests NFT whitelist",
    text: "Apply for an FCFS or GTD spot",
    to: "/nfts",
    imageUrl: nftUrl,
  },
  {
    date: "2026-12-30",
    title: "New quest: Sentry",
    text: "Buy and stake SENTRY",
    to: "/quests/sentry",
    imageUrl: "/campaigns/sentry.webp",
  },
  {
    date: "2026-12-29",
    title: "Ink Points page",
    text: "See where to earn Ink Points",
    to: "/ink-points",
    imageUrl: "/ink-points/ink.svg",
  },
  {
    date: "2026-12-29",
    title: "New quest: WhenX Protocol",
    text: "Mint your WhenX Passport",
    to: "/quests/whenx",
    imageUrl: "/campaigns/whenx-icon.webp",
  },
  {
    date: "2026-12-28",
    title: "New quest: The Daily Ink",
    text: "Mint a paper and earn XP",
    to: "/quests/daily-ink",
    imageUrl: "/campaigns/daily-ink.webp",
  },
  {
    date: "2026-12-27",
    title: "NFTs page",
    text: "Two ways to get a Free Mint",
    to: "/nfts",
    imageUrl: nftUrl,
  },
  {
    date: "2026-12-23",
    title: "New quest: Wired",
    text: "Animated cats on Ink",
    to: "/quests/wired",
    imageUrl: "/campaigns/wired.webp",
  },
  {
    date: "2026-12-23",
    title: "New quest: Bloop",
    text: "A token and an NFT in one",
    to: "/quests/bloop",
    imageUrl: "/campaigns/bloop.webp",
  },
];

// How many are in the slider.
const SHOWN = 4;

// Older news is hidden, so the home page never looks abandoned.
const MAX_AGE_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

// The news to show now; empty when nothing is recent.
export const getLatestNews = () => {
  const oldest = Date.now() - MAX_AGE_DAYS * DAY_MS;
  return NEWS.filter((item) => Date.parse(item.date) >= oldest).slice(0, SHOWN);
};
