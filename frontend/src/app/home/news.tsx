import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Surface } from "@/shared/ui/surface";
import type { NewsItem } from "@/app/home/news-items";

// How long each slide stays.
const SLIDE_MS = 5000;

// "Dec 29", the same day in every time zone.
const formatDay = (date: string) =>
  new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

// A slider next to the intro: moves on by itself, waits while the pointer or
// focus is on it, and stays put for reduced motion. It loops forward: the
// first slide is repeated after the last one, and once that copy has slid in,
// the track jumps back to the real first slide unseen.
// Needs at least one slide.
export const HomeNews = ({ slides }: { slides: NewsItem[] }) => {
  // Up to slides.length, where the copy of the first slide is.
  const [position, setPosition] = useState(0);
  // Off only for the unseen jump back.
  const [animated, setAnimated] = useState(true);
  const current = position % slides.length;
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;

  const slideTo = (next: number) => {
    setAnimated(true);
    setPosition(next);
  };
  const jumpToStart = () => {
    setAnimated(false);
    setPosition(0);
  };

  // Starts over on every slide, so one picked by hand stays its full time.
  useEffect(() => {
    if (paused || slides.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setTimeout(() => {
      // Still on the copy: its transition never ended, e.g. in a hidden tab.
      const onCopy = position === slides.length;
      setAnimated(!onCopy);
      setPosition(onCopy ? 0 : position + 1);
    }, SLIDE_MS);
    return () => clearTimeout(timer);
  }, [position, paused, slides.length]);

  return (
    <Surface>
      <section
        aria-label="Latest updates"
        className="flex h-full flex-col gap-3"
        // Touch has no hover to leave, so it never pauses.
        onPointerEnter={(e) => setHovered(e.pointerType === "mouse")}
        onPointerLeave={() => setHovered(false)}
        // Only keyboard focus: a clicked dot would keep it paused.
        onFocus={(e) => setFocused(e.target.matches(":focus-visible"))}
        onBlur={() => setFocused(false)}
      >
        <h2 className="text-sm font-medium text-ink-light">Latest updates</h2>

        <div className="my-auto overflow-hidden">
          <ul
            className={`flex ${animated ? "transition-transform duration-500 ease-out motion-reduce:transition-none" : ""}`}
            style={{ transform: `translateX(-${position * 100}%)` }}
            onTransitionEnd={(e) => {
              // Not the links' own transitions, which bubble up here.
              if (e.target === e.currentTarget && position === slides.length) {
                jumpToStart();
              }
            }}
          >
            {[...slides, slides[0]].map((item, i) => (
              <li key={i} inert={i !== position} className="w-full shrink-0">
                <Slide item={item} />
              </li>
            ))}
          </ul>
        </div>

        {slides.length > 1 && (
          <div className="flex gap-1.5">
            {slides.map((item, i) => (
              <button
                key={`${item.date} ${item.title}`}
                type="button"
                aria-label={`Show update ${i + 1}: ${item.title}`}
                aria-current={i === current}
                onClick={() => slideTo(i)}
                // The padding makes the small dot easier to hit.
                className="group/dot -my-2 cursor-pointer rounded-full py-2 focus-visible:outline-2 focus-visible:outline-ink-light"
              >
                <span
                  className={`block h-1.5 rounded-full transition-all duration-300 ${
                    i === current
                      ? "w-6 bg-ink-light"
                      : "w-1.5 bg-white/20 group-hover/dot:bg-white/50"
                  }`}
                />
              </button>
            ))}
          </div>
        )}
      </section>
    </Surface>
  );
};

const Slide = ({ item }: { item: NewsItem }) => (
  <Link
    to={item.to}
    className="group flex items-center gap-4 rounded-2xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink-light"
  >
    <img
      src={item.imageUrl}
      alt=""
      className="h-16 w-16 shrink-0 rounded-2xl border border-white/10 object-cover"
    />
    <span className="min-w-0">
      <span className="block text-base leading-5 font-semibold text-white transition group-hover:text-ink-light">
        {item.title}
      </span>
      <span className="mt-1 block text-sm leading-5 text-white/60">
        {item.text}
      </span>
      <time dateTime={item.date} className="mt-1 block text-xs text-white/40">
        {formatDay(item.date)}
      </time>
    </span>
  </Link>
);
