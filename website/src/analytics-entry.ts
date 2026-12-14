import posthogClient from "posthog-js";
import type { AnalyticsCommand } from "./analytics";
import { analyticsAllowed, analyticsRoute, sanitizeAnalyticsProperties } from "./analytics-safety";
import { clearLegacyPostHogStorage } from './privacy-consent';
declare const __COVERLANE_POSTHOG_TOKEN__: string;
declare const __COVERLANE_POSTHOG_HOST__: string;

clearLegacyPostHogStorage();
if (__COVERLANE_POSTHOG_TOKEN__ && __COVERLANE_POSTHOG_HOST__ && analyticsAllowed()) {
  posthogClient.init(__COVERLANE_POSTHOG_TOKEN__, {
    api_host: __COVERLANE_POSTHOG_HOST__, ui_host: 'https://us.posthog.com', defaults: "2026-08-30",
    cookieless_mode: 'always',
    persistence: 'memory', disable_persistence: true, person_profiles: 'never',
    autocapture: false, capture_pageview: false, capture_pageleave: true,
    capture_exceptions: false, capture_dead_clicks: false, rageclick: false,
    disable_surveys: true, enable_heatmaps: false, respect_dnt: true,
    enable_recording_console_log: false, capture_performance: false,
    disable_session_recording: true,
    before_send: event => {
      // SDK opt_out_capturing is ignored in cookieless "always" mode.
      if (!analyticsAllowed() || ['$snapshot', '$identify', '$create_alias', '$set'].includes(event.event)) return null;
      event.properties = { ...sanitizeAnalyticsProperties(event.properties), app: "coverlane_web", environment: "production", measurement_mode: 'cookieless', measurement_version: 2 };
      delete event.properties.$user_id;
      try { if (localStorage.getItem("coverlane-analytics-test") === "1") event.properties.is_test = true; } catch {}
      return event;
    },
    loaded: client => {
      const handle = (value: AnalyticsCommand) => {
        if (!analyticsAllowed()) return;
        if (value.kind === "capture") client.capture(value.event, value.properties, { timestamp: new Date(value.timestamp), send_instantly: value.event === '$pageview' });
        if (value.kind === "error") client.capture('website_error', { stage: value.stage, ...value.properties });
        // No account identification or recordings, including after sign-in.
      };
      if (window.coverlaneAnalytics) window.coverlaneAnalytics.connect(handle);
      else client.capture("$pageview", analyticsRoute(), { send_instantly: true });
    },
  });
}
