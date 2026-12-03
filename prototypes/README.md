# Coverlane onboarding · HTML first

Open `coverlane-onboarding.html` directly in a browser. It is a self-contained file with embedded images, audio previews, CSS, and JavaScript; it also works offline. No package installation or build step is needed. On desktop, the left panel jumps between screens; on mobile, the flow fills the viewport.

The reference is [Spotify’s 18-state iOS onboarding capture on Mobbin](https://mobbin.com/explore/flows/2ca9968b-a50d-4910-89e7-e894023d7d21). The reference was inspected in Kimi, including the full-resolution screens. Its screenshots are not included in this deliverable.

## Implemented flow

- [x] Splash and welcome with Coverlane’s existing C logo, black background, and `#90B8F0` accent.
- [x] Sign-up options and a separate login preview.
- [x] Email → password → date of birth → gender → name and optional updates consent.
- [x] Form validation, password visibility, back navigation, and date/gender wheel pickers.
- [x] Notification primer with both permission choices and “Not now.”
- [x] Three-column artist selection, selected badges, search, and a compact header on scroll.
- [x] Require three artists, with an optional cover-style selection step using “covers” wording and a Done button on page 05.
- [x] Three separate playlist pages: **Let's create your / first playlist → Give your playlist a name → Now choose / Your favourite songs**. The introduction uses overlapping cover artwork, bold type, and a blue Create playlist button, without a description. The name defaults to **Playlist 1**; at least three songs are required to continue.
- [x] Centered naming sheet matching the supplied December 1 recording: rounded dark surface, selected default name, large underlined input, and blue Create playlist button. The top-right close control is removed. Mobile uses the browser's actual keyboard, with layout adapting to the visible viewport.
- [x] Song rows play/pause a preview; only the separate right-hand +/check buttons add/remove songs. A live selection counter and back navigation preserve the playlist name and songs. Recommendations prioritize the selected artists and cover styles from the embedded catalog.
- [x] “Great picks!” loading transition between pages 08 and 09, with overlapping selected-artist portraits and three animated dots. Page 09 says “Congratulations! Your playlist is Ready” with Done. Its artwork and title sit above center, with a tighter gap before Done and no playlist name, song count, description, or confetti.
- [x] A named playlist accessible from Home and Library.
- [x] Home uses the selected artists and music styles; selecting a track updates the mini-player artwork and text.
- [x] Keyboard controls, dialog focus containment, reduced-motion support, narrow-screen layouts, and restart.

## Coverlane adaptations

The screen order, layout, field sizing, pill buttons, selection patterns, and empty space follow the reference. Spotify’s logo and green accent are replaced with Coverlane’s branding. “Millions of songs” is replaced with “Your favorite covers.” The podcast-selection screen becomes music styles, retaining the three-column square-card layout. Creator portraits and cover images are embedded from Coverlane’s existing 15-creator catalog snapshot; removed creators are excluded. The optional checkbox asks for Coverlane updates rather than inventing a third-party marketing-data program.

The desktop navigation panel is a review tool, outside the mobile design. The reference provides still frames, so the short transitions are approximations, not measured reproductions of Spotify’s animation timing. The browser supplies the actual typing keyboard. Wheel pickers and permission dialogs are HTML prototypes, not native iOS components or Liquid Glass.

## Prototype boundary

No accounts are created, no email is sent, no OAuth provider is contacted, and no OS permission is requested. Social sign-in and notification dialogs explicitly identify themselves as previews. Form values live only in memory, password data is cleared when the account-details step completes, and refreshing or restarting clears all selections. Policy links explain this preview boundary rather than presenting unapproved legal terms. Native authentication, server persistence, recommendations, and notifications remain integration work after design approval.

The recommendation page now includes real AAC preview clips, up to 30 seconds each, from the 15 matching published, eligible catalog songs. Clips are embedded in this local HTML file; they contain no credentials or signed links and require no network calls. Playback starts only after a song-preview click, is muted by default, uses one audio element, and stops on leaving the recommendation page, hiding the tab, or restarting. The visible speaker control lets the person reviewing the prototype unmute it. All automated/manual QA remains forcibly muted, including laptop output. Home's mini-player remains a selection preview. Production website authentication and storage rules are unchanged.

## Verification

```sh
npx playwright test --config playwright.onboarding.config.ts
npx expo lint
npx tsc --noEmit
```

The prototype browser suite starts its own local server if needed. It covers complete sign-up, back navigation, invalid input, age validation, provider/permission previews, keyboard navigation, artist search and deselection, personalized Home content, offline file opening, absence of external requests, muted audio preview behavior, and layouts at 320×568, 390×844, 430×932, and 1440×603. Kimi is also used for visual inspection and a manual selection flow. Browser screenshots and test artifacts are stored privately in `.data/previews/onboarding/`.

Verified on November 30, 2026: **9 browser tests passed; Expo lint and TypeScript checks passed.** The final screen spacing, compact artist header, selection footer, and embedded imagery were visually inspected.

Playlist flow verified on December 1, 2026: **10 browser tests passed; Expo lint, TypeScript, and embedded JavaScript syntax checks passed.** Coverage includes three distinct playlist pages, the `Playlist 1` default, name validation, the three-song minimum, adding/removing songs, keyboard selection, preserved back navigation, Home/Library contents, offline images, and responsive layouts at 320, 390, 430, and 1440px. Kimi visually checked each new page and the selection controls, with no audio elements or playback. Preview links: `?screen=playlist`, `?screen=playlist-name`, and `?screen=playlist-songs`.

This prototype does not modify the mobile app, production website, or TestFlight build.

Naming/loading/playback refinements verified on December 1, 2026: **12 browser tests passed; Expo lint, TypeScript, and embedded JavaScript syntax checks passed.** Real muted audio advanced in the browser tests, including offline file opening; row clicks did not add songs, + clicks did not switch playback, rapid song changes used one player, and leaving the page stopped playback. The naming field starts selected, back/close preserves edits, and the loading timer leads to the updated Done page. Kimi visually checked the naming sheet and separate preview/add controls; its synthetic clicks encountered Chrome's user-gesture restriction for audio, so playback success is based on the browser tests, not those synthetic clicks. Existing embedded images were preserved. Only published audio was read to make local clips; no shared backend configuration, catalog data, native source, or production deployment changed.

Visual refinements verified on December 1, 2026: **12 browser tests passed; Expo lint, TypeScript, and embedded JavaScript syntax checks passed.** Kimi confirmed the redesigned playlist introduction, updated copy, and lower placement on the ready screen. A focused browser check measured the quick confetti arc without an apex hold, verified reduced-motion suppression, and confirmed that the completed playlist's buttons fit at 320×568. Responsive screenshots confirm the naming sheet without a close button, the two-line song heading without the preview instruction, and the updated page 05 Done button. The embedded image/audio assets are unchanged. All playback checks remained muted.

Ready-screen spacing follow-up on December 1, 2026: moved artwork/title up 48px, reduced the gap above Done by 16px, and removed confetti. **6 targeted browser tests, TypeScript, and embedded JavaScript syntax checks passed.** Lint completed with two unused-import warnings in mobile files outside this change. Kimi verified the refreshed screen with audio muted.
