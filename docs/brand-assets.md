# Coverlane logo

The approved December 7 artwork is preserved in `assets/branding/coverlane-source.webp` and its PNG export. The black square with the white C/play mark is the default store icon. `scripts/export-brand-assets.mjs` exports the existing six-color icon palette from the source's pixel coverage; it does not redraw the symbol. Checked-in PNGs are the build inputs.

`assets/app-icons/catalog.json` is shared by the picker and native config plugin. Graphite is now the black primary icon; Sky is `CoverlaneSky`. Cream, Coral, Rose and Lavender retain their native names. The old `CoverlaneGraphite` alternate remains in the compiled catalog so upgrades retain their icon. The v2 preference migrates the old primary Sky choice to its new native alternate; new installations default to black.

The native splash plugin displays the new artwork at 132 points on black. The JavaScript opening uses the selected logo and retains its account-readiness gate, native fade and Reduce Motion behavior. Settings and onboarding use the same catalog.

The website uses `coverlane-mark-v2.png` for its compact mark and favicon, with `coverlane-v2.png` for full-size metadata/fallbacks. Versioned URLs avoid the old logo's browser cache; previous asset URLs remain available.

## December 7 verification and release

Build 41 subsequently failed on the physical iPhone because its native archive
omitted linked image frameworks. The icon artwork was not the cause. See
[the incident and artifact checks](ios-release-verification.md). Apple processing
and signing alone are insufficient launch verification.

- Website live at https://coverlane.app; deployment `dpl_9d5SELJWM7wTAJNBFRxKyYUW39DS`. Verified routes, exact image hashes, HTTPS policy headers and the phone-size rendered logo without console errors.
- Root/website lint and typecheck passed. All 21 focused icon/startup/deployment tests and ten real app onboarding/settings checks passed. The website run passed 81/82 and exposed an analytics persistence race; explicitly disabling SDK persistence fixed it. Twelve repeated withdrawal/re-enable cases and all 26 analytics cases then passed.
- iOS package 1.0.0 (41) contains newly compiled native icon assets and launch storyboard plus a fresh Hermes bundle; all 187 bundled project files match source. Native implementation, dependencies and patched sharing code match build 37, so its verified executable and matching dSYM are retained. This is a native resource rebuild, not a fresh executable compilation. Distribution signing, alternate icons and production-only configuration passed verification. Physical-device icon switching has not been exercised in this release workflow.
- Expo refused the build because the account's monthly free iOS quota was exhausted. Matthew explicitly requested direct App Store Connect upload. No Expo subscription was purchased. Upload and TestFlight status are recorded in `docs/app-store/TESTFLIGHT.md` and `.data/logo-release-dec7/`.
