import posthogClient from "posthog-js";
import type { AnalyticsCommand } from "./analytics";
import { analyticsAllowed, analyticsRoute, cleanAnalyticsUrl, recordingAllowed, sanitizeAnalyticsProperties } from "./analytics-safety";
import { replayArtwork } from './analytics-replay';
import { boot } from './types';
declare const __COVERLANE_POSTHOG_TOKEN__: string;
declare const __COVERLANE_POSTHOG_HOST__: string;

if (__COVERLANE_POSTHOG_TOKEN__ && __COVERLANE_POSTHOG_HOST__ && analyticsAllowed()) {
  let identity: string | null = null;
  posthogClient.init(__COVERLANE_POSTHOG_TOKEN__, {
    api_host: __COVERLANE_POSTHOG_HOST__, defaults: "2026-08-30",
    persistence: "localStorage", person_profiles: "identified_only",
    autocapture: false, capture_pageview: false, capture_pageleave: true,
    capture_exceptions: false, capture_dead_clicks: false, rageclick: false,
    disable_surveys: true, enable_heatmaps: false, respect_dnt: true,
    enable_recording_console_log: false, capture_performance: false,
    disable_session_recording: !recordingAllowed(),
    session_recording: {
      maskAllInputs: true,
      maskTextSelector: ".sidebar, .account-nav, .toast, .dialog, .auth-page, .home-profile, [data-private]",
      blockSelector: "audio, video, .auth-page, .sidebar, .dialog, .home-shortcuts, .home-profile, [data-private]",
      recordCrossOriginIframes: false,
      maskCapturedNetworkRequestFn: request => ({ ...request, name: cleanAnalyticsUrl(request.name) }),
    },
    before_send: event => {
      if (!analyticsAllowed()) return null;
      event.properties = { ...sanitizeAnalyticsProperties(event.properties), app: "coverlane_web", environment: "production" };
      if (Array.isArray(event.properties.$snapshot_data)) {
        event.properties.$snapshot_data = replayArtwork(event.properties.$snapshot_data, boot.config.apiOrigin);
        event.properties.$snapshot_bytes = JSON.stringify(event.properties.$snapshot_data).length;
      }
      try { if (localStorage.getItem("coverlane-analytics-test") === "1") event.properties.is_test = true; } catch {}
      return event;
    },
    loaded: client => {
      identity = client.get_property("$user_id") || null;
      const handle = (value: AnalyticsCommand) => {
        if (!analyticsAllowed()) return;
        if (value.kind === "capture") client.capture(value.event, value.properties, { timestamp: new Date(value.timestamp) });
        if (value.kind === "error") client.captureException(new Error(`Coverlane ${value.stage} failed`), { stage: value.stage, ...value.properties });
        if (value.kind === "identity" && value.id !== identity) {
          if (identity) client.reset();
          identity = value.id;
          if (identity) client.identify(identity);
        }
        if (value.kind === "route") client.set_config({ disable_session_recording: !recordingAllowed(value.url) });
      };
      if (window.coverlaneAnalytics) window.coverlaneAnalytics.connect(handle);
      else client.capture("$pageview", analyticsRoute());
    },
  });
}
