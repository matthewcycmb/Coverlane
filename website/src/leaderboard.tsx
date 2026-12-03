import { AppLink, Footer, useApp } from "./App";
import { Art } from "./components";
import { Icon } from "./icons";
import { useLeaderboardListeners } from "./listeners";
import { LEADERBOARD_DESCRIPTION, rankCreators } from "../lib/leaderboard.mjs";

export function Leaderboard() {
  const { creators, catalog } = useApp();
  const rankings = rankCreators(creators);
  const refresh = useLeaderboardListeners(rankings.map(({ creator }) => creator.username));
  return <div className="page leaderboard-page">
    <header className="leaderboard-header">
      <span className="leaderboard-eyebrow">COVERLANE CHARTS</span>
      <h1>Creator leaderboard</h1>
      <p>The creators you’re listening to.</p>
      <div className="leaderboard-summary">
        <span>{rankings.length} creators · Last 30 days</span>
        <span className="leaderboard-status" data-state={refresh.state} role="status"
          title={refresh.updatedAt ? `Last updated ${new Date(refresh.updatedAt).toLocaleTimeString()}` : undefined}>
          <i aria-hidden="true" />
          {refresh.state === "current" ? "Live · Updates every 30s" : refresh.state === "stale" ? "Reconnecting · Last known counts" : "Updating rankings…"}
        </span>
      </div>
    </header>
    <div className="leaderboard-columns" aria-hidden="true"><span>#</span><span>Creator</span><span>Monthly listeners</span></div>
    <ol className="leaderboard-list" aria-label="Creator rankings by monthly listeners">
      {rankings.map(({ creator, rank }) => <li key={creator.username} value={rank}>
        <AppLink className={`leaderboard-row${rank === 1 ? " leaderboard-leader" : ""}`} href={`/artist/${encodeURIComponent(creator.username)}/`}
          aria-label={`Rank ${rank}: ${creator.name}, ${creator.monthlyListeners.toLocaleString("en-US")} monthly listeners`}>
          <span className="leaderboard-rank">{rank}</span>
          <Art file={creator.avatar} catalog={catalog} priority />
          <span className="leaderboard-creator"><strong>{creator.name}</strong><span>@{creator.username}</span></span>
          <strong className="leaderboard-count">{creator.monthlyListeners.toLocaleString("en-US")}</strong>
          <Icon name="arrow" size={18} />
        </AppLink>
      </li>)}
    </ol>
    {!rankings.length && <p className="leaderboard-empty">Rankings are unavailable right now. Please try again shortly.</p>}
    <p className="leaderboard-explanation">{LEADERBOARD_DESCRIPTION}</p>
    <Footer />
  </div>;
}
