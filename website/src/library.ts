import { useCallback, useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "./client";
import type { Playlist, Profile } from "./types";
import { track } from "./analytics";
export type ListenerLibrary = {
  profile: Profile | null;
  playlists: Playlist[];
  likes: string[];
  follows: string[];
  history: string[];
  searches: string[];
};
const empty: ListenerLibrary = {
  profile: null,
  playlists: [],
  likes: [],
  follows: [],
  history: [],
  searches: [],
};
export function useLibrary(user: User | null) {
  const [data, setData] = useState<ListenerLibrary>(empty),
    [loading, setLoading] = useState(false),
    [error, setError] = useState("");
  const current = useRef(user?.id);
  const reload = useCallback(async () => {
    if (!user) {
      setData(empty);
      return;
    }
    const uid = user.id;
    setLoading(true);
    try {
      const result = await supabase.rpc("cl_listener_library");
      if (result.error) throw result.error;
      if (current.current !== uid) return;
      const snapshot = result.data as ListenerLibrary;
      const profile = snapshot.profile || {
        user_id: uid,
        display_name: String(
          user.user_metadata?.display_name ||
            user.user_metadata?.full_name ||
            user.user_metadata?.name ||
            "Listener",
        ).slice(0, 80),
        bio: "",
        avatar_path: null,
        banner_path: null,
        theme: "dark",
      };
      setData({ ...snapshot, profile });
      setError("");
    } catch (e) {
      if (current.current === uid)
        setError(
          e instanceof Error
            ? e.message
            : "Your library could not load. Please retry.",
        );
    } finally {
      if (current.current === uid) setLoading(false);
    }
  }, [user]);
  useEffect(() => {
    current.current = user?.id;
    void Promise.resolve().then(reload);
    return () => {
      current.current = undefined;
    };
  }, [reload, user]);
  async function change(
    query: PromiseLike<{ error: { message: string } | null }>,
  ) {
    const r = await query;
    if (r.error) throw new Error(r.error.message);
    await reload();
  }
  return {
    data: data.profile?.user_id === user?.id ? data : empty,
    loading,
    error,
    reload,
    like: async (id: string) => {
      const adding = !data.likes.includes(id);
      await change(
        data.likes.includes(id)
          ? supabase.from("cl_likes").delete().eq("track_id", id)
          : supabase
              .from("cl_likes")
              .upsert({ user_id: user!.id, track_id: id }),
      );
      if (adding) track("song_saved");
    },
    follow: async (username: string) => {
      const adding = !data.follows.includes(username);
      await change(
        data.follows.includes(username)
          ? supabase.from("cl_follows").delete().eq("username", username)
          : supabase.from("cl_follows").upsert({ user_id: user!.id, username }),
      );
      if (adding) track("creator_followed", { creator: username });
    },
    create: async (name: string, ids: string[] = []) => {
      const r = await supabase
        .from("cl_playlists")
        .insert({ user_id: user!.id, name: name.trim(), track_ids: ids })
        .select()
        .single();
      if (r.error) throw r.error;
      await reload();
      track("playlist_created", { track_count: ids.length });
      return r.data as Playlist;
    },
    rename: async (id: string, name: string, description: string) =>
      change(
        supabase
          .from("cl_playlists")
          .update({ name: name.trim(), description })
          .eq("id", id),
      ),
    delete: async (id: string) =>
      change(supabase.from("cl_playlists").delete().eq("id", id)),
    add: async (id: string, track_id: string, add = true) => {
      await change(
        supabase.rpc("cl_playlist_track", {
          playlist: id,
          track: track_id,
          adding: add,
        }),
      );
      if (add) track("playlist_song_added");
    },
    saveProfile: async (profile: Profile) =>
      change(
        supabase.from("cl_profiles").upsert({ ...profile, user_id: user!.id }),
      ),
    remember: async (track_id: string) => {
      const r = await supabase.from("cl_history").upsert({
        user_id: user!.id,
        track_id,
        played_at: new Date().toISOString(),
      });
      if (!r.error)
        setData((s) => ({
          ...s,
          history: [track_id, ...s.history.filter((t) => t !== track_id)].slice(
            0,
            50,
          ),
        }));
    },
    search: async (query: string) => {
      query = query.trim().slice(0, 150);
      if (!query) return;
      await change(
        supabase.from("cl_searches").upsert({
          user_id: user!.id,
          query,
          searched_at: new Date().toISOString(),
        }),
      );
    },
    clearSearch: async (query?: string) =>
      change(
        query
          ? supabase.from("cl_searches").delete().eq("query", query)
          : supabase.from("cl_searches").delete().eq("user_id", user!.id),
      ),
  };
}
export type Library = ReturnType<typeof useLibrary>;
