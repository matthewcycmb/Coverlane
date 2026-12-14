# Google sign-in branding

On December 7, 2026, Coverlane's existing Google OAuth branding was verified and
published in Google Cloud project `cool-ocean-516400-g2`. The production web
client used by Supabase remains unchanged. Its saved app name was already
Coverlane; an old failed homepage-ownership check prevented it being displayed.
The previously completed Search Console domain verification now passes Google's
re-verification. Publishing the verified branding completed the change.

A fresh authorization request through the production Supabase endpoint reached
Google's real account chooser and displayed **to continue to Coverlane**. No
account was selected and no new sign-in was completed during verification.
This is provider configuration and does not require a new iOS build or a paid
Supabase custom domain. Credentials, redirects, scopes and the audience remain
unchanged. Private evidence: `.data/google-branding-dec7/`.

When branding changes again, Google requires verification and publication of
the updated details: [Google brand verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification).
