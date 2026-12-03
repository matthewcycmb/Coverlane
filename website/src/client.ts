import { createClient } from "@supabase/supabase-js";
import { boot } from "./types";
export const supabase = createClient(
  boot.config.supabaseUrl,
  boot.config.supabaseKey,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: "pkce",
    },
  },
);
export async function webRequest(
  route: string,
  body?: unknown,
  method = "POST",
) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session && !["preview", "listen", "listeners"].includes(route)) throw new Error("Sign in to continue.");
  const response = await fetch(
    `${boot.config.supabaseUrl}/functions/v1/web-player/${route}`,
    {
      method,
      headers: {
        ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}),
        apikey: boot.config.supabaseKey,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      ...(["listen", "listeners"].includes(route) ? { signal: AbortSignal.timeout(15000) } : {}),
    },
  );
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Please try again.");
  return result;
}
export function errorText(e: unknown) {
  return e instanceof Error
    ? e.message
    : "Something went wrong. Please try again.";
}
