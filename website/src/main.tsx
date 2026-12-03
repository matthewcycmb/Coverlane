import { Component, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Analytics } from "@vercel/analytics/react";
import App from "./App";
import { analyticsError } from "./analytics";
import "./styles.css";
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  componentDidCatch() { analyticsError("render"); }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="fatal">
        <img src="/assets/coverlane-mark.png" alt="Coverlane" />
        <h1>Let’s try that again.</h1>
        <p>The player couldn’t load. Your library is still saved.</p>
        <button onClick={() => location.reload()}>Reload Coverlane</button>
      </main>
    ) : (
      this.props.children
    );
  }
}
createRoot(document.getElementById("web-player")!).render(
  <Boundary>
    <App />
    <Analytics />
  </Boundary>,
);
