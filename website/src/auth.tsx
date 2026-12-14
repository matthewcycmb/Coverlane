import { useEffect, useRef, useState, type FormEvent } from "react";
import { supabase, errorText } from "./client";
import { Icon } from "./icons";
import { authCallbackUrl } from "./auth-intent";
import { analyticsAuthStarted, track } from "./analytics";
import { browserHandoffUrl, consumeBrowserHandoff, embeddedBrowser, externalBrowserLink, externalBrowserName, hasBrowserHandoff } from "./auth-browser";
import { termsVersion } from './legal-acceptance';

async function requestGoogleAuth() {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: authCallbackUrl(), queryParams: { prompt: "select_account" } },
  });
  if (error) throw error;
}
export function Auth({
  mode,
  onNavigate,
  onDone,
}: {
  mode: string;
  onNavigate: (path: string) => void;
  onDone: () => void;
}) {
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [name, setName] = useState(""),
    [busy, setBusy] = useState(hasBrowserHandoff),
    [error, setError] = useState(""),
    [sent, setSent] = useState(false),
    [show, setShow] = useState(false),
    [handoff, setHandoff] = useState(""),
    [openingBrowser, setOpeningBrowser] = useState(false),
    [confirmingGoogle, setConfirmingGoogle] = useState(false),
    [browserHelp, setBrowserHelp] = useState(false),
    [copyStatus, setCopyStatus] = useState("");
  const handoffTimer = useRef<number | null>(null);
  const handoffHeading = useRef<HTMLHeadingElement>(null);
  const embedded = embeddedBrowser();
  const browserName = externalBrowserName();
  const signup = mode === "signup",
    reset = mode === "reset",
    recover = mode === "recover";
  useEffect(() => () => {
    if (handoffTimer.current !== null) window.clearTimeout(handoffTimer.current);
  }, []);
  useEffect(() => {
    if (handoff && document.activeElement?.tagName !== "INPUT") {
      handoffHeading.current?.focus({ preventScroll: true });
    }
  }, [handoff]);
  useEffect(() => {
    if (!sent || reset) return;
    let active = true;
    // Confirmation may finish in another tab. Returning to the waiting form
    // should also return to the creator, without replaying a consumed selection.
    const resume = () => {
      if (document.visibilityState === "hidden") return;
      void supabase.auth.getSession().then(({ data }) => {
        if (active && data.session) onDone();
      });
    };
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      active = false;
      window.removeEventListener("focus", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [sent, reset, onDone]);
  async function google() {
    if (busy || handoff || handoffTimer.current !== null) return;
    analyticsAuthStarted(signup ? "signup" : "login", "google");
    if (embedded) {
      const href = browserHandoffUrl();
      setError("");
      setConfirmingGoogle(true);
      // Acknowledge the tap before the local panel expands. OAuth and the later
      // external-browser link keep their original, explicit user gestures.
      handoffTimer.current = window.setTimeout(() => {
        handoffTimer.current = null;
        // Instagram's own Open in browser menu must carry the same selection.
        history.replaceState({}, "", href);
        setHandoff(href);
        setConfirmingGoogle(false);
      }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 140);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await requestGoogleAuth();
    } catch (error) {
      track("authentication_failed", { method: "google", mode });
      setError(errorText(error));
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!embedded && consumeBrowserHandoff()) {
      analyticsAuthStarted(location.pathname.includes("signup") ? "signup" : "login", "google");
      void requestGoogleAuth().catch(error => { setError(errorText(error)); setBusy(false); });
    }
  }, [embedded]);
  useEffect(() => {
    if (!openingBrowser) return;
    // A webview may silently ignore an external-app link. Keep a manual way
    // forward visible when that happens, without sending another redirect.
    const timer = window.setTimeout(() => {
      if (document.visibilityState === "visible") setBrowserHelp(true);
      setOpeningBrowser(false);
    }, 1500);
    const leave = () => {
      if (document.visibilityState === "hidden") setOpeningBrowser(false);
    };
    document.addEventListener("visibilitychange", leave);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", leave); };
  }, [openingBrowser]);
  async function copyHandoff() {
    setOpeningBrowser(false);
    setBrowserHelp(false);
    try {
      await navigator.clipboard.writeText(handoff);
      setCopyStatus("Link copied. Paste it into " + browserName + ".");
    } catch {
      setCopyStatus("Select and copy the link below, then paste it into " + browserName + ".");
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!reset && !recover) analyticsAuthStarted(signup ? "signup" : "login", "email");
    setBusy(true);
    setError("");
    try {
      if (signup) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: name.trim(), terms_version: termsVersion },
            emailRedirectTo: authCallbackUrl(),
          },
        });
        if (error) throw error;
        if (data.session) onDone();
        else { setSent(true); track("signup_confirmation_requested", { method: "email" }); }
      } else if (reset) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: authCallbackUrl(true),
        });
        if (error) throw error;
        setSent(true);
      } else if (recover) {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        onDone();
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        onDone();
      }
    } catch (e) {
      track("authentication_failed", { method: "email", mode });
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-page">
      <button className="brand" onClick={() => onNavigate("/")}>
        <img src="/assets/coverlane-mark-v2.png" alt="" />
        Coverlane
      </button>
      <div className="auth-box">
        {sent ? (
          <>
            <span className="auth-symbol">
              <Icon name="mail" size={36} />
            </span>
            <h1>Check your email</h1>
            <p>
              {reset
                ? "If there’s an account for this email, you’ll receive a password reset link."
                : "Confirm your email address to finish creating your Coverlane account."}
            </p>
            <p className="muted">
              Open the link in this browser to pick up where you left off.
            </p>
            <button className="primary" onClick={() => onNavigate("/login")}>
              Back to log in
            </button>
          </>
        ) : (
          <>
            <h1>
              {signup
                ? "Sign up to start listening."
                : reset
                  ? "Reset your password."
                  : recover
                    ? "Choose a new password."
                    : "Welcome back."}
            </h1>
            {!reset && !recover && (
              <>
                <div className={`auth-google${handoff ? " has-handoff" : ""}`}>
                <div className="auth-google-button-slot" aria-hidden={!!handoff}><div>
                <button
                  className={`google-signin${confirmingGoogle ? " is-confirming" : ""}`}
                  disabled={busy || !!handoff}
                  aria-disabled={busy || confirmingGoogle || !!handoff}
                  aria-busy={busy || confirmingGoogle}
                  onClick={() => void google()}
                >
                  <svg
                    viewBox="0 0 48 48"
                    width="22"
                    height="22"
                    aria-hidden="true"
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.78-4.59l-7.98-6.19A23.87 23.87 0 0 0 0 24c0 3.87.93 7.52 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                  Continue with Google
                </button>
                </div></div>
                <div className="auth-google-help-slot"><div>
                {handoff && <section className="auth-browser-help" aria-labelledby="browser-help-title">
                  <h2 id="browser-help-title" ref={handoffHeading} tabIndex={-1}>Choose your Google account<br />in {browserName}</h2>
                  <a className="primary" href={externalBrowserLink(handoff)} onClick={() => { setBrowserHelp(false); setOpeningBrowser(true); }}>Open {browserName}</a>
                  <div className="auth-browser-actions">
                    <button className="text-link" type="button" onClick={() => void copyHandoff()}>Copy link</button>
                    <button className="text-link" type="button" aria-expanded={browserHelp} onClick={() => setBrowserHelp(value => !value)}>Need help?</button>
                  </div>
                  {browserHelp && <p role="status">Tap the <strong>•••</strong> menu, then <strong>Open in browser</strong>.</p>}
                  {copyStatus && <><p role="status">{copyStatus}</p><input aria-label="Sign-in link" readOnly value={handoff} onFocus={event => event.currentTarget.select()} /></>}
                </section>}
                </div></div>
                </div>
                <p className="auth-consent">
                  Coverlane’s{" "}
                  <a href="/terms/" target="_blank" rel="noreferrer">
                    Terms
                  </a>{" "}
                  and{" "}
                  <a href="/privacy/" target="_blank" rel="noreferrer">
                    Privacy Policy
                  </a>
                  . New accounts review and accept the Terms after signing in.
                </p>
                <div className="auth-divider">or use your email</div>
              </>
            )}
            <form onSubmit={submit}>
              {signup && (
                <label>
                  What should we call you?
                  <input
                    autoComplete="nickname"
                    required
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                  />
                </label>
              )}
              {!recover && (
                <label>
                  Email address
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </label>
              )}
              {!reset && (
                <label>
                  Password
                  <div className="password-input">
                    <input
                      type={show ? "text" : "password"}
                      aria-label="Password"
                      autoComplete={
                        signup || recover ? "new-password" : "current-password"
                      }
                      minLength={signup || recover ? 8 : 1}
                      maxLength={128}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        signup || recover
                          ? "At least 8 characters"
                          : "Your password"
                      }
                    />
                    <button type="button" onClick={() => setShow((s) => !s)}>
                      {show ? "Hide" : "Show"}
                    </button>
                  </div>
                </label>
              )}
              {signup && (
                <label className="checkbox-label">
                  <input type="checkbox" required />{" "}
                  <span>
                    I am at least 13. I agree to the{" "}
                    <a href="/terms/" target="_blank" rel="noreferrer">
                      Terms
                    </a>{" "}
                    and have read the{" "}
                    <a href="/privacy/" target="_blank" rel="noreferrer">
                      Privacy Policy
                    </a>
                    . If I am below the age of majority where I live, my parent or guardian has reviewed and accepted the Terms with me.
                  </span>
                </label>
              )}
              {error && (
                <p role="alert" className="form-error">
                  {error}
                </p>
              )}
              <button className="primary" disabled={busy}>
                {busy
                  ? "Please wait…"
                  : signup
                    ? "Sign up"
                    : reset
                      ? "Send reset link"
                      : recover
                        ? "Save password"
                        : "Log in"}
              </button>
            </form>
            {!signup && !reset && !recover && (
              <button
                className="text-link"
                onClick={() => onNavigate("/reset")}
              >
                Forgot your password?
              </button>
            )}
            {!reset && !recover && (
              <div className="auth-switch">
                {signup ? "Already have an account?" : "New to Coverlane?"}{" "}
                <button
                  className="text-link"
                  onClick={() => onNavigate(signup ? "/login" : "/signup")}
                >
                  {signup ? "Log in" : "Sign up for free"}
                </button>
              </div>
            )}
            <small>Your favorites, all in one place.</small>
          </>
        )}
      </div>
    </div>
  );
}
