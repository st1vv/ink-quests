import type { ComponentType } from "react";
import { Link, NavLink } from "react-router";
import { ConnectWallet } from "@/app/layout/connect-wallet";
import logoUrl from "@/img/logo.svg";
import {
  GiftIcon,
  HomeIcon,
  ImageIcon,
  QuestsIcon,
  TrophyIcon,
  UserIcon,
  type IconProps,
} from "@/shared/ui/icons";

const NAVIGATION_ITEMS = [
  {
    id: "home",
    label: "Home",
    link: "/",
    icon: HomeIcon,
  },
  {
    id: "quests",
    label: "Quests",
    link: "/quests",
    icon: QuestsIcon,
  },
  {
    id: "leaderboard",
    label: "Leaderboard",
    link: "/leaderboard",
    icon: TrophyIcon,
  },
  {
    id: "nfts",
    label: "NFTs",
    link: "/nfts",
    icon: ImageIcon,
  },
  {
    id: "profile",
    label: "Profile",
    link: "/profile",
    icon: UserIcon,
  },
];

// The bottom bar on phones has no room for a sixth item: there, Ink Points is
// linked from the Quests page and the footer.
const HEADER_ITEMS = [
  ...NAVIGATION_ITEMS.slice(0, -1),
  {
    id: "ink-points",
    label: "Ink Points",
    link: "/ink-points",
    icon: GiftIcon,
  },
  ...NAVIGATION_ITEMS.slice(-1),
];

export const LayoutHeader = () => {
  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-canvas/80 backdrop-blur-lg">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4">
        <Link
          to="/"
          // Keeps the link named on phones, where only the logo is shown.
          aria-label="InkQuests"
          className="flex items-center gap-2 text-lg font-semibold tracking-tight text-white"
        >
          <img src={logoUrl} alt="" className="h-8 w-8" />
          <span className="hidden sm:inline">InkQuests</span>
        </Link>

        {/* The labelled links don't fit next to the logo and wallet button
            below xl, so smaller screens get icons only. FAQ lives in the footer. */}
        <nav className="hidden items-center gap-1 md:flex">
          {HEADER_ITEMS.map((item) => (
            <HeaderLink
              key={item.id}
              to={item.link}
              label={item.label}
              icon={item.icon}
              labelClassName="hidden xl:inline"
            />
          ))}
        </nav>

        <ConnectWallet />
      </div>
    </header>
  );
};

// Rendered outside <header>: its backdrop-blur would become the containing
// block for this fixed element and pin it to the header instead of the viewport.
export const LayoutMobileNav = () => {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 min-w-80 border-t border-white/10 bg-canvas/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden">
      <div className="mx-auto flex h-16 max-w-md items-stretch gap-1 px-2 py-1.5">
        {NAVIGATION_ITEMS.map((item) => (
          <HeaderLink
            key={item.id}
            to={item.link}
            label={item.label}
            icon={item.icon}
            className="min-w-0 flex-1 flex-col justify-center gap-1 rounded-xl px-2 text-xs"
          />
        ))}
      </div>
    </nav>
  );
};

type HeaderLinkProps = {
  to: string;
  label: string;
  icon: ComponentType<IconProps>;
  className?: string;
  labelClassName?: string;
};

const HeaderLink = ({
  to,
  label,
  icon: IconComponent,
  className = "gap-2 rounded-full px-3 py-2 text-sm xl:px-4",
  labelClassName = "",
}: HeaderLinkProps) => {
  return (
    <NavLink
      to={to}
      end={to === "/"}
      // Keeps the link named when the visible label is hidden.
      aria-label={label}
      title={label}
      className={({ isActive }) =>
        `inline-flex items-center font-medium transition focus-visible:outline-2 focus-visible:outline-ink-light ${className} ${
          isActive
            ? "bg-ink text-white"
            : "text-white/60 hover:bg-white/5 hover:text-white"
        }`
      }
    >
      <IconComponent />
      <span className={`max-w-full truncate ${labelClassName}`}>{label}</span>
    </NavLink>
  );
};
