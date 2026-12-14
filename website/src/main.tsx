import { Component, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { analyticsError, analyticsPage } from "./analytics";
import "./styles.css";
import './privacy-controls';
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  componentDidCatch() { analyticsError("render"); }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="fatal">
        <img src="/assets/coverlane-mark-v2.png" alt="Coverlane" />
        <h1>Let’s try that again.</h1>
        <p>The player couldn’t load. Your library is still saved.</p>
        <button onClick={() => location.reload()}>Reload Coverlane</button>
      </main>
    ) : (
      this.props.children
    );
  }
}
// Count the landing before React/player setup; the route observer deduplicates
// this same initial URL and continues counting subsequent SPA navigation.
analyticsPage(location.href);
createRoot(document.getElementById("web-player")!).render(
  <Boundary>
    <App />
  </Boundary>,
);
