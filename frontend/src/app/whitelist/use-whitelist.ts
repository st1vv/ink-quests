import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Address } from "viem";
import { useAuth } from "@/app/auth/use-auth";
import { ApiError, apiFetch } from "@/lib/api";

export type WhitelistForm = {
  status: "soon" | "open" | "closed";
  // The X post to like, repost and comment on; null unless open.
  postUrl: string | null;
};

export type WhitelistEntry = {
  // The wallet to mint with.
  address: Address;
  commentUrl: string;
  createdAt: string;
  // Has a guaranteed free mint from a GTD code.
  gtd: boolean;
};

export const useWhitelistForm = () =>
  useQuery({
    queryKey: ["whitelist"],
    queryFn: async (): Promise<WhitelistForm> => {
      try {
        return await apiFetch<WhitelistForm>("/whitelist");
      } catch (err) {
        // An API deployed before the form existed.
        if (err instanceof ApiError && err.status === 404) {
          return { status: "soon", postUrl: null };
        }
        throw err;
      }
    },
  });

const entryKey = (address: Address | undefined) => ["whitelist-entry", address];

type EntryResponse = { entry: WhitelistEntry | null };

export const useWhitelistEntry = (enabled: boolean) => {
  const { address } = useAuth();
  return useQuery({
    queryKey: entryKey(address),
    queryFn: () => apiFetch<EntryResponse>("/me/whitelist"),
    enabled: enabled && Boolean(address),
  });
};

// Answers with the saved entry, which the page then shows.
export const useJoinWhitelist = () => {
  const { address } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { commentUrl: string; address: string }) =>
      apiFetch<EntryResponse>("/me/whitelist", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: (result) => queryClient.setQueryData(entryKey(address), result),
  });
};
