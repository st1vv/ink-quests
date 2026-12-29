import type { BadgeVariant } from "@/shared/ui/badge-colors";

// Partner and daily quest tags (set in the backend's seed.ts) and their
// badge colors; a tag missing here shows in grey.
const TAG_COLORS: Record<string, BadgeVariant> = {
  NFT: "blue",
  Token: "pink",
  GM: "amber",
  DEX: "orange",
  Lending: "sage",
  Bridge: "violet",
  "Perp DEX": "lime",
  // Twitter's classic sky blue.
  Social: "cyan",
  xStocks: "turquoise",
  Launchpad: "rose",
  // Runs an Ink Points program.
  Points: "gold",
  // Only on the Ink Points page: Kraken's purple.
  Exchange: "ink",
};

export const tagVariant = (tag: string): BadgeVariant =>
  TAG_COLORS[tag] ?? "neutral";
