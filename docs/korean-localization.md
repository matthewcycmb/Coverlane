# Korean app localization

Implemented December 6, 2026 for the Expo app. This change does not update the separately deployed `website/` application or upload a TestFlight build.

## Language selection

- The first preferred device/app language selects the interface: Korean (`ko`, including regional variants) uses Korean; other languages fall back to English.
- Region and keyboard selection do not select the interface language. English with a Korean region stays English.
- `expo-localization` supplies the preference synchronously, before account restoration and the first screen. `useLocales()` updates the provider when the platform reports a preference change.
- Both dictionaries ship in the app bundle; selecting Korean requires no translation service, network call, or account setting.

## Translation coverage

GPT-6 Astra with maximum reasoning wrote and reviewed 755 distinct Korean messages. The review reconciled shared terms and checked that interpolated fields match the English source. Copy uses a consistent, natural, polite Korean tone while retaining the original meaning.

Coverage includes onboarding, authentication, artist/style selection, first-playlist setup, theme and icon previews, Home, Search, Library, profiles, playback controls, playlist editing, creator management, sharing previews, settings, errors, and accessibility labels. Native photo and local-network permission descriptions are included in `locales/ko.json`; iOS mixed localization allows system controls such as Apple sign-in to use Korean.

Song titles, artist names, biographies, existing playlist names, account identifiers, saved selection IDs, and other user content retain their values. App-generated labels and new default names are localized. Korean birthdays display year–month–day; month labels use explicit UTC calendar dates so a time-zone offset cannot shift their month.

## Maintenance

- `src/lib/i18n-core.ts` holds the pure language resolver, interpolation, fallback/error behavior, and merged dictionary.
- `src/lib/i18n.tsx` connects it to the native locale and React context.
- Korean messages are grouped under `src/lib/locales/`. English source messages remain the lookup keys and fallback copy.
- Use full message templates with named parameters, rather than translating pieces of a sentence. Interpolated user content is inserted once, without translating it or interpreting its braces.
- Add new UI messages to the appropriate dictionary. Duplicate shared entries must agree.

## Validation

- `npm run lint -- --no-cache` and `npm run typecheck` pass.
- Thirteen focused localization, onboarding-state, and creator-song-order tests pass. These cover primary-language selection, synchronous fallback, interpolation safety, placeholder parity, known/unknown errors, literal UI message coverage, and native locale configuration.
- The source audit found no conflicting duplicate translations. Remaining literal JSX text is branding.
- Both native XCTest scenarios pass on the iPhone 17e simulator (iOS 26.5, 390 × 844). Korean checks cover Home, creator profile/playlist, settings, theme, welcome/email, birthday field order, artist selection, first-playlist naming, and app-icon selection. The English scenario verifies Home and welcome/email with the Korean region selected.
- Native XCTest coverage is in `tests/native/KoreanLocalizationChecks.swift`. It uses the real screens and native language preference, with isolated local catalog/account fixtures. External sign-in providers and production account operations are not exercised.

Evidence, build output, screenshots, and check logs are under `.data/dec6-korean/` (local QA artifacts). A new distribution build is required for the native locale metadata and permission strings; no production/TestFlight release was made for this task.
