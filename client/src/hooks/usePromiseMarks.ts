import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useUser } from "@/contexts/UserContext";
import { highlights, inks, type PromiseMarks, type PromiseStyle } from "@shared/promise-marks";

const endpoint = "/api/user/bible/promise-marks";

export function promiseAppearance(style: PromiseStyle, dark: boolean) {
  const background = highlights[style.highlight];
  return {
    background: background || undefined,
    color: inks[style.ink][dark && !background ? 1 : 0],
    fontWeight: style.bold ? 700 : undefined,
  };
}

export function usePromiseMarks() {
  const { user, emailVerified, loading } = useUser();
  const uid = user?.email && emailVerified ? user.uid : null;
  const client = useQueryClient();
  const queryKey = [endpoint, uid];
  async function request(method: string, body?: object, signal?: AbortSignal) {
    if (!user || !uid) throw new Error("Sign in with your verified email to continue.");
    const send = async (refresh: boolean) => {
      const token = await user.getIdToken(refresh);
      return fetch(endpoint, {
        method, cache: "no-store", signal,
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
    };
    let response = await send(false);
    if (response.status === 401) response = await send(true);
    if (response.status === 401) throw new Error("Please sign in again with a verified email.");
    if (!response.ok || (method !== "GET" && response.status !== 204)) {
      throw new Error("Could not sync with your Bible. Please try again.");
    }
    return response;
  }
  const query = useQuery<PromiseMarks>({
    queryKey,
    enabled: !!uid,
    queryFn: async ({signal}) => (await request("GET", undefined, signal)).json(),
    refetchOnMount: "always",
    gcTime: 0,
  });

  async function change(keys: string[], style?: PromiseStyle) {
    if (style) await request("PUT", {keys, style});
    else await request("DELETE", {key: keys[0]});
    await client.cancelQueries({queryKey});
    client.setQueryData<PromiseMarks>(queryKey, previous => {
      const next = {...previous};
      for (const key of keys) {
        if (style) next[key] = style;
        else delete next[key];
      }
      return next;
    });
    void client.invalidateQueries({queryKey});
  }

  return {
    uid, loading, marks: uid ? query.data : undefined, syncError: !!uid && query.isError,
    save: (keys: string[], style: PromiseStyle) => change(keys, style),
    remove: (key: string) => change([key]),
  };
}
