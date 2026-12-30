import type { ReactNode } from "react";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { useForm, useWatch } from "react-hook-form";
import { isAddress, zeroAddress, type Address } from "viem";
import { useAuth } from "@/app/auth/use-auth";
import { connectX, useXAccount } from "@/app/x/use-x";
import { useJoinWhitelist } from "@/app/whitelist/use-whitelist";
import { shortAddress } from "@/lib/format";
import { toast } from "@/lib/notify";
import { Button } from "@/shared/ui/button";
import { CheckIcon, XLogoIcon } from "@/shared/ui/icons";
import { inputStyle } from "@/shared/ui/input-style";

type Fields = {
  // Taken on trust, like every like and repost here: true once opened.
  liked: boolean;
  reposted: boolean;
  commentUrl: string;
  address: string;
};

// A post's link: https://x.com/<handle>/status/<id>, maybe with more after.
const POST_LINK =
  /^https:\/\/(?:www\.)?(?:x|twitter)\.com\/(\w{1,15})\/status\/(\d+)/;

const postParts = (url: string) => {
  const match = POST_LINK.exec(url);
  return match && { handle: match[1], id: match[2] };
};

const intentUrl = (action: string, params: Record<string, string>) =>
  `https://x.com/intent/${action}?${new URLSearchParams(params)}`;

// The whitelist form. Everything is required; the backend checks the
// comment. Remount it (key) when the wallet changes.
export const WhitelistForm = ({ postUrl }: { postUrl: string }) => {
  const { address } = useAuth();
  const { openConnectModal } = useConnectModal();
  const x = useXAccount();
  const join = useJoinWhitelist();
  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<Fields>({
    defaultValues: {
      liked: false,
      reposted: false,
      commentUrl: "",
      address: address ?? "",
    },
  });
  // Not inputs: set by the buttons that open X.
  register("liked", { validate: (v) => v || "Like and repost the post" });
  register("reposted", { validate: (v) => v || "Repost the post" });
  const [liked, reposted, mintAddress] = useWatch({
    control,
    name: ["liked", "reposted", "address"],
  });

  // The backend only lets a post link be saved.
  const { handle, id } = postParts(postUrl)!;
  const xLinked = Boolean(x.data?.username);
  // Without an X app on the backend there's nothing to connect.
  const xNeeded = x.data?.available !== false;
  const ready = Boolean(address) && (xLinked || !xNeeded);

  const open = (url: string, field?: "liked" | "reposted") => {
    window.open(url, "_blank", "noopener,noreferrer");
    if (field) setValue(field, true, { shouldValidate: true });
  };

  const submit = handleSubmit(({ commentUrl, address }) =>
    join.mutate(
      { commentUrl, address },
      { onSuccess: () => toast.success("Application received") },
    ),
  );

  return (
    <form
      onSubmit={submit}
      noValidate
      className="divide-y divide-white/10 rounded-3xl border border-white/10 bg-black/20"
    >
      <div
        className={`grid divide-y divide-white/10 ${xNeeded ? "sm:grid-cols-2 sm:divide-x sm:divide-y-0" : ""}`}
      >
        <Step number={1} title="Connect wallet" done={Boolean(address)}>
          {address ? (
            <p className="font-mono text-sm text-white/60">
              {shortAddress(address)}
            </p>
          ) : (
            <Button onClick={openConnectModal}>Connect wallet</Button>
          )}
        </Step>

        {xNeeded && (
          <Step number={2} title="Connect X" done={xLinked}>
            {xLinked ? (
              <p className="text-sm text-white/60">@{x.data?.username}</p>
            ) : (
              <Button
                disabled={!address || x.isPending}
                onClick={() => connectX("nfts")}
              >
                <XLogoIcon />
                Connect X
              </Button>
            )}
          </Step>
        )}
      </div>

      {/* Locked until both accounts are connected. */}
      <fieldset
        disabled={!ready}
        className="min-w-0 divide-y divide-white/10 transition disabled:opacity-50"
      >
        <Step
          number={xNeeded ? 3 : 2}
          title="Like, repost and comment"
          description={`Your comment has to tag @${handle}. Then paste the link to it.`}
          done={liked && reposted}
        >
          <div className="flex flex-wrap gap-2">
            <EngageButton
              label="Like"
              done={liked}
              onClick={() => open(intentUrl("like", { tweet_id: id }), "liked")}
            />
            <EngageButton
              label="Repost"
              done={reposted}
              onClick={() =>
                open(intentUrl("retweet", { tweet_id: id }), "reposted")
              }
            />
            <EngageButton
              label="Comment"
              onClick={() =>
                open(
                  intentUrl("post", { in_reply_to: id, text: `@${handle} ` }),
                )
              }
            />
          </div>
          <FieldError
            message={errors.liked?.message ?? errors.reposted?.message}
          />

          <input
            type="url"
            aria-label="Link to your comment"
            placeholder="Link to your comment: https://x.com/…"
            autoComplete="off"
            aria-invalid={Boolean(errors.commentUrl)}
            className={`${inputStyle} w-full`}
            {...register("commentUrl", {
              setValueAs: (v: string) => v.trim(),
              required: "Paste the link to your comment",
              validate: (v) => {
                const comment = postParts(v);
                if (!comment) return "This isn't a link to a post on X";
                return (
                  comment.id !== id ||
                  "This is our post. Paste the link to your comment"
                );
              },
            })}
          />
          <FieldError message={errors.commentUrl?.message} />
        </Step>

        <Step number={xNeeded ? 4 : 3} title="Wallet to mint with">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              aria-label="Wallet to mint with"
              placeholder="0x…"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={Boolean(errors.address)}
              className={`${inputStyle} flex-1 font-mono`}
              {...register("address", {
                setValueAs: (v: string) => v.trim(),
                required: "Enter the wallet to mint with",
                validate: (v) =>
                  (isAddress(v) && v !== zeroAddress) ||
                  "This isn't a valid wallet address",
              })}
            />
            {address && !sameAddress(mintAddress, address) && (
              <Button
                variant="ghost"
                onClick={() =>
                  setValue("address", address, { shouldValidate: true })
                }
              >
                Use connected
              </Button>
            )}
          </div>
          <FieldError message={errors.address?.message} />
        </Step>

        <div className="p-4">
          <Button
            type="submit"
            disabled={!ready || join.isPending}
            className="w-full"
          >
            {join.isPending ? "Checking your comment…" : "Submit"}
          </Button>
        </div>
      </fieldset>
    </form>
  );
};

const sameAddress = (a: string, b: Address) =>
  a.trim().toLowerCase() === b.toLowerCase();

const Step = ({
  number,
  title,
  description,
  done = false,
  children,
}: {
  number: number;
  title: string;
  description?: string;
  done?: boolean;
  children: ReactNode;
}) => (
  <section className="flex gap-3 p-4 text-left">
    <span
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
        done
          ? "bg-emerald-400/15 text-emerald-300"
          : "bg-white/[0.06] text-white/60"
      }`}
    >
      {done ? <CheckIcon className="h-4 w-4" /> : number}
    </span>
    <div className="flex min-w-0 flex-1 flex-col items-start gap-2.5 *:max-w-full [&>div]:w-full">
      <div className="pt-1">
        <h3 className="font-semibold text-white">{title}</h3>
        {description && (
          <p className="mt-0.5 text-sm text-white/60">{description}</p>
        )}
      </div>
      {children}
    </div>
  </section>
);

const EngageButton = ({
  label,
  done = false,
  onClick,
}: {
  label: string;
  done?: boolean;
  onClick: () => void;
}) => (
  <Button variant="ghost" onClick={onClick}>
    {done ? <CheckIcon className="h-4 w-4 text-emerald-300" /> : <XLogoIcon />}
    {label}
  </Button>
);

const FieldError = ({ message }: { message?: string }) =>
  message ? (
    <p role="alert" className="text-sm text-red-300">
      {message}
    </p>
  ) : null;
