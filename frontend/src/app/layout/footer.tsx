import { Link } from "react-router";
import { TelegramIcon, XLogoIcon } from "@/shared/ui/icons";

const X_URL = "https://x.com/inkquests";
const TELEGRAM_URL = "https://t.me/inkquests";

export const LayoutFooter = () => {
  return (
    <footer className="border-t border-white/10">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-6 text-sm text-white/50 sm:flex-row">
        <span>© {new Date().getFullYear()} InkQuests</span>

        <div className="flex items-center gap-4">
          <Link to="/ink-points" className="transition hover:text-white">
            Ink Points
          </Link>
          <Link to="/faq" className="transition hover:text-white">
            FAQ
          </Link>
          <a
            href={X_URL}
            target="_blank"
            rel="noreferrer"
            aria-label="InkQuests on X"
            title="InkQuests on X"
            className="inline-flex items-center transition hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-light"
          >
            <XLogoIcon className="h-4 w-4" />
          </a>
          <a
            href={TELEGRAM_URL}
            target="_blank"
            rel="noreferrer"
            aria-label="InkQuests on Telegram"
            title="InkQuests on Telegram"
            className="inline-flex items-center transition hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-light"
          >
            <TelegramIcon className="h-4 w-4" />
          </a>
        </div>
      </div>
    </footer>
  );
};
