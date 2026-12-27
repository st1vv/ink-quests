import { useState, type PointerEvent } from "react";
import { Surface } from "@/shared/ui/surface";
import { buttonStyles } from "@/shared/ui/button-styles";
import { TelegramIcon, XLogoIcon } from "@/shared/ui/icons";
// #507 from the collection, pixel art.
import previewUrl from "./507.png";

// How far the NFT leans toward the pointer, in degrees.
const MAX_TILT = 14;

// The WL form for the InkQuests NFT collection mint, not open yet: one
// "coming soon" card with where to hear when it opens.
export const Whitelist = () => (
  <Surface>
    <div className="flex flex-col items-center gap-4 px-2 py-10 text-center">
      <TiltingNft />
      <p className="text-sm font-medium text-ink-light">
        InkQuests NFT collection
      </p>
      <h1 className="text-2xl font-semibold tracking-tight text-white md:text-3xl">
        InkQuests WL form is coming
      </h1>
      <p className="max-w-md text-sm leading-6 text-white/60 md:text-base">
        The form to get on the whitelist for the InkQuests NFT collection mint
        opens soon. Follow us on X and join our Telegram to hear the moment it
        does.
      </p>
      <div className="mt-2 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
        <a
          href="https://x.com/inkquests"
          target="_blank"
          rel="noreferrer"
          className={buttonStyles({ className: "w-full sm:w-auto" })}
        >
          <XLogoIcon />
          Follow on X
        </a>
        <a
          href="https://t.me/inkquests"
          target="_blank"
          rel="noreferrer"
          className={buttonStyles({
            variant: "ghost",
            className: "w-full sm:w-auto",
          })}
        >
          <TelegramIcon />
          Join Telegram
        </a>
      </div>
    </div>
  </Surface>
);

// The NFT leans toward the pointer, as if pressed where it points, and
// settles back when the pointer leaves. Still for reduced motion.
const TiltingNft = () => {
  const [tilt, setTilt] = useState<{ x: number; y: number } | null>(null);

  const lean = (e: PointerEvent<HTMLDivElement>) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = e.currentTarget.getBoundingClientRect();
    // -1 … 1 from the centre: right and down are positive.
    const x = ((e.clientX - box.left) / box.width) * 2 - 1;
    const y = ((e.clientY - box.top) / box.height) * 2 - 1;
    setTilt({ x, y });
  };

  return (
    <div
      className="[perspective:700px]"
      onPointerMove={lean}
      onPointerLeave={() => setTilt(null)}
    >
      <img
        src={previewUrl}
        alt="An NFT from the InkQuests collection"
        width={600}
        height={600}
        style={{
          // The side under the pointer sinks away from the viewer.
          transform: tilt
            ? `rotateX(${-tilt.y * MAX_TILT}deg) rotateY(${tilt.x * MAX_TILT}deg) scale(1.04)`
            : undefined,
        }}
        className={`h-40 w-40 rounded-3xl border border-white/10 [image-rendering:pixelated] transition-transform ease-out md:h-48 md:w-48 ${
          tilt ? "duration-100" : "duration-500"
        }`}
      />
    </div>
  );
};
