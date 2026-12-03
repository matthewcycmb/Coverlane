import type { CSSProperties } from "react";
export type IconName =
  | "home"
  | "search"
  | "library"
  | "plus"
  | "close"
  | "play"
  | "pause"
  | "next"
  | "previous"
  | "shuffle"
  | "repeat"
  | "heart"
  | "queue"
  | "sort"
  | "list"
  | "volume"
  | "mute"
  | "chevron"
  | "more"
  | "check"
  | "music"
  | "user"
  | "arrow"
  | "clock"
  | "settings"
  | "logout"
  | "share"
  | "edit"
  | "trash"
  | "video"
  | "nowPlaying"
  | "expand"
  | "back"
  | "mail";
const paths: Record<IconName, string> = {
  home: "m3 10 9-7 9 7v11h-6v-7H9v7H3Z",
  search: "M21 21l-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
  library: "M4 3v18M9 3v18m5-17 4-1 4 17-4 1Z",
  plus: "M12 4v16M4 12h16",
  close: "m6 6 12 12M6 18 18 6",
  play: "m7 3 15 9-15 9Z",
  pause: "M5 3h5v18H5Zm9 0h5v18h-5Z",
  next: "M18 4h3v16h-3ZM3 4l14 8-14 8Z",
  previous: "M3 4h3v16H3Zm4 8L21 4v16Z",
  shuffle:
    "M3 5h3c5 0 7 14 12 14h3m-4-4 4 4-4 4M3 19h3c2 0 4-3 6-7s4-7 6-7h3m-4-4 4 4-4 4",
  repeat:
    "m17 2 4 4-4 4M3 10V8a2 2 0 0 1 2-2h16M7 22l-4-4 4-4m14 0v2a2 2 0 0 1-2 2H3",
  heart: "M12 21 3 12C-3 5 6-2 12 5c6-7 15 0 9 7Z",
  queue: "M5 3h14a2 2 0 0 1 0 4H5a2 2 0 0 1 0-4ZM3 13h18M3 19h18",
  sort: "M7 21V3m-4 4 4-4 4 4m6-4v18m-4-4 4 4 4-4",
  list: "M3 5h.01M3 12h.01M3 19h.01M8 5h13M8 12h13M8 19h13",
  volume: "M3 9h4l5-5v16l-5-5H3Zm13-2a7 7 0 0 1 0 10",
  mute: "M3 9h4l5-5v16l-5-5H3Zm13 0 6 6m0-6-6 6",
  chevron: "m6 9 6 6 6-6",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  check: "m4 12 5 5L20 6",
  music:
    "M9 18V5l12-3v13M9 8l12-3M9 18a3 3 0 1 1-3-3c2 0 3 1 3 3Zm12-3a3 3 0 1 1-3-3c2 0 3 1 3 3Z",
  user: "M20 21v-2a6 6 0 0 0-6-6h-4a6 6 0 0 0-6 6v2M16 5a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  clock: "M12 7v5l4 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
  settings:
    "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm-3-6h6l1 3 3 1 3 3v6l-3 1-1 3-3 3H9l-1-3-3-1-3-3V9l3-1 1-3Z",
  logout: "M10 3H3v18h7m6-15 6 6-6 6M8 12h14",
  share: "M12 16V2m-5 5 5-5 5 5M5 11H3v11h18V11h-2",
  edit: "m14 4 6 6M3 21l5-1L22 6l-5-5L3 15Z",
  trash: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
  video: "M2 5h14v14H2Zm14 5 6-4v12l-6-4",
  nowPlaying: "M3 4h18v16H3Zm11 9 4 3-4 3Z",
  expand: "M8 3H3v5m0-5 6 6m7 12h5v-5m0 5-6-6M16 3h5v5m0-5-6 6M8 21H3v-5m0 5 6-6",
  back: "m15 4-8 8 8 8",
  mail: "M2 4h20v16H2ZM2 5l10 8L22 5",
};
export function Icon({
  name,
  size = 22,
  filled = false,
  style,
}: {
  name: IconName;
  size?: number;
  filled?: boolean;
  style?: CSSProperties;
}) {
  const playbackGlyph = ["play", "pause", "next", "previous"].includes(name);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled || playbackGlyph ? "currentColor" : "none"}
      stroke={playbackGlyph ? "none" : "currentColor"}
      strokeWidth={name === "more" ? 4 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={style}
    >
      <path d={paths[name]} />
    </svg>
  );
}
