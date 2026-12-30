import { PageIntro } from "@/shared/ui/page-intro";
import { Badge } from "@/shared/ui/badge";
import { buttonStyles } from "@/shared/ui/button-styles";
import { CopyIconSwap } from "@/shared/ui/copy-button";
import { useCopy } from "@/shared/ui/use-copy";
import { ExternalLinkIcon, XLogoIcon } from "@/shared/ui/icons";
import { tagVariant } from "@/app/quests/tag-colors";

type App = {
  title: string;
  // Square logo in frontend/public/ink-points.
  iconUrl: string;
  // Badge; the quests' tags share their colors (see tag-colors.ts).
  category: string;
  description: string;
  // Short facts under the description.
  facts: string[];
  // The app's points program is over.
  ended?: boolean;
  // Our referral code, when the links carry it; the card then says so and
  // lets it be copied.
  referralCode?: string;
  links: { label: string; url: string }[];
  // The app's own post on X announcing its points.
  postUrl?: string;
};

// Where to earn Ink Points, in the order shown. Each app runs its own
// program and can change it, so check these now and then.
const POINTS_APPS: App[] = [
  {
    title: "Kraken Pro",
    iconUrl: "/ink-points/kraken-pro.webp",
    category: "Exchange",
    description:
      "Earn Ink Points for trading, daily check-ins and staying active on Kraken's Pro exchange.",
    // The cashback and bonus come with our invite code.
    facts: [
      "With our referral link: 5% cashback on trading fees and a $10 sign-up bonus in BTC",
      "The bonus needs a $100 deposit and a trade. Kraken's terms apply",
    ],
    referralCode: "inkquests",
    links: [
      {
        label: "Join Kraken Pro",
        url: "https://www.kraken.com/sign-up?rfr=pro-web&inviteCode=inkquests",
      },
    ],
  },
  {
    title: "Tydro",
    iconUrl: "/ink-points/tydro.webp",
    category: "Lending",
    description:
      "Deposit or borrow, and Tydro Ink Points add up in your wallet automatically.",
    facts: [
      "Nothing to stake or sign up for",
      "Season 2 boosts multiply your points for onchain actions",
    ],
    links: [{ label: "Open Tydro", url: "https://app.tydro.com" }],
  },
  {
    title: "Hookit",
    iconUrl: "/ink-points/hookit.webp",
    category: "Launchpad",
    description:
      "Create, trade and hold tokens on Hookit to earn Hookit Ink Points.",
    facts: ["Has a leaderboard of the top wallets"],
    links: [{ label: "Open Hookit", url: "https://www.hookit.fun/points" }],
    postUrl: "https://x.com/hookitfun/status/2135045750635843965",
  },
  {
    title: "Otomate",
    iconUrl: "/ink-points/otomate.webp",
    category: "Launchpad",
    description:
      "Trade tokens launched on Otomate and mint their NFTs to earn OTO Ink Points.",
    facts: [
      "Double points on OTO and OTO pairs",
      "Bonuses for daily streaks and for holding OTO",
    ],
    links: [{ label: "Open Otomate", url: "https://www.otomate.fun/points" }],
    postUrl: "https://x.com/otomate_trade/status/2135787704965099696",
  },
  {
    title: "Sentry",
    iconUrl: "/ink-points/sentry.webp",
    category: "Launchpad",
    description:
      "Use Sentry's token launchpad and climb the Sentry Ink Points leaderboard.",
    facts: ["Shows your balance and rank on its points page"],
    referralCode: "INKQUESTS",
    links: [
      {
        label: "Open Sentry",
        url: "https://www.sentry.trading/sentry-ink-points?ref=INKQUESTS",
      },
    ],
    postUrl: "https://x.com/sentrylauncher/status/2133712223914635589",
  },
  {
    title: "Nado",
    iconUrl: "/ink-points/nado.webp",
    category: "Perp DEX",
    description:
      "Nado's points program ended on November 13, 2026, but the exchange is still up and running. It's a great perp DEX on Ink, so give it a try!",
    facts: [],
    ended: true,
    referralCode: "inkquests",
    links: [{ label: "Open Nado", url: "https://app.nado.xyz?join=inkquests" }],
  },
];

export const InkPoints = () => (
  <div className="flex flex-col gap-4">
    <PageIntro
      eyebrow="Ink Points"
      title="Where to earn Ink Points"
      description="Each app runs its own points program with its own rules. Points are separate from InkQuests XP and don't guarantee any reward or airdrop."
    />
    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {POINTS_APPS.map((app) => (
        <li key={app.title}>
          <AppCard app={app} />
        </li>
      ))}
    </ul>
  </div>
);

const AppCard = ({ app }: { app: App }) => (
  <article className="group flex h-full flex-col gap-4 rounded-[32px] border border-white/10 bg-white/5 p-6 transition duration-300 hover:-translate-y-1 hover:border-ink/40">
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        <img
          src={app.iconUrl}
          alt=""
          width={192}
          height={192}
          className="h-14 w-14 shrink-0 rounded-2xl border border-white/10 transition duration-500 group-hover:scale-105"
        />
        <div className="min-w-0">
          <h3 className="text-lg font-semibold text-white">{app.title}</h3>
          <div className="mt-1 flex flex-wrap gap-1.5">
            <Badge
              variant={tagVariant(app.category)}
              className="px-2 py-0.5 text-xs"
            >
              {app.category}
            </Badge>
            {app.ended ? (
              <Badge variant="neutral" className="px-2 py-0.5 text-xs">
                Points ended
              </Badge>
            ) : (
              <Badge
                variant={tagVariant("Points")}
                className="px-2 py-0.5 text-xs"
              >
                Points
              </Badge>
            )}
          </div>
        </div>
      </div>

      <p className="text-sm leading-6 text-white/65">{app.description}</p>
      {app.facts.length > 0 && (
        <ul className="flex flex-col gap-1.5 text-sm leading-6 text-white/55">
          {app.facts.map((fact) => (
            <li key={fact} className="flex gap-2.5">
              <span
                aria-hidden
                className="mt-2.5 h-1 w-1 shrink-0 rounded-full bg-ink-light"
              />
              {fact}
            </li>
          ))}
        </ul>
      )}
    </div>

    <div className="mt-auto flex flex-col gap-3 pt-1">
      {app.referralCode && (
        <>
          <p className="text-xs text-white/40">
            Our referral link: we may earn a reward if you use it.
          </p>
          <ReferralCode code={app.referralCode} />
        </>
      )}
      {/* On one line the main button takes the spare width; wrapped, each
          fills its own line. */}
      <div className="flex flex-wrap gap-2">
        {app.links.map((link) => (
          <a
            key={link.url}
            href={link.url}
            target="_blank"
            rel="noreferrer"
            className={buttonStyles({
              variant: app.ended ? "ghost" : "primary",
              className: "grow-[999] basis-0 whitespace-nowrap",
            })}
          >
            {link.label}
            <ExternalLinkIcon className="h-3.5 w-3.5" />
          </a>
        ))}
        {app.postUrl && (
          <a
            href={app.postUrl}
            target="_blank"
            rel="noreferrer"
            title="Official announcement on X"
            className={buttonStyles({ variant: "ghost", className: "grow" })}
          >
            <XLogoIcon className="h-3.5 w-3.5" />
            Announcement
          </a>
        )}
      </div>
    </div>
  </article>
);

// The code to type in by hand; the whole row copies it.
const ReferralCode = ({ code }: { code: string }) => {
  const { copied, copy } = useCopy(code, "referral code");
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={
        copied ? "Copied referral code" : `Copy referral code ${code}`
      }
      className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-full border border-dashed border-white/15 bg-black/20 px-4 py-2 text-sm text-white/50 transition hover:border-white/30 hover:text-white focus-visible:outline-2 focus-visible:outline-ink-light"
    >
      Referral code
      <span className="inline-flex items-center gap-2 font-mono font-semibold text-white">
        {code}
        <CopyIconSwap copied={copied} className="h-3.5 w-3.5" />
      </span>
    </button>
  );
};
