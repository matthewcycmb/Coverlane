# Coverlane copyright and privacy launch notes

Historical November 29 review. See [the December 7 implementation review](legal-implementation.md) for the current account/privacy controls, template adaptation, verification and unresolved licensing work. Several prototype descriptions below have since changed.

Prepared November 29, 2026. These are implementation findings and a starting point for a British Columbia lawyer with music-licensing and privacy experience. The new policies are original Coverlane documents, not copied SoundCloud terms and not a legal clearance or an assurance of immunity from claims.

## Confirmed operator and scope

The user confirmed Matthew Chan, an individual in Vancouver, British Columbia, Canada, and matthewchan071010@gmail.com as the public contact. The intended publishing model is creator opt-in. These details live in `website/legal.config.json`.

The public website provides artist metadata/artwork and app/source links; it does not stream audio. The app prototype and paired service download Reel media, extract audio, retain silent video, and stream the resulting library. Permission analysis must cover those actual uses, not just embedding or linking. See `server/media.mjs`, `server/instagram.mjs`, and `server/app.mjs`.

## What SoundCloud actually does

SoundCloud requires uploaders to have relevant rights and provide permissions to operate the service. It also maintains content-detection, reporting, removal, and repeat-infringement processes. These are operational arrangements, not protection created merely by publishing legal text. See its [Terms](https://soundcloud.com/terms-of-use) and [copyright processes](https://help.soundcloud.com/hc/en-us/articles/4402636813979-What-are-SoundCloud-s-copyright-policies).

SoundCloud has announced negotiated music-rights deals; for example, [Warner’s announcement](https://www.wmg.com/news/warner-music-group-and-soundcloud-announce-groundbreaking-partnership-20036). These agreements do not license Coverlane. SoundCloud also explains that [covers require appropriate permissions](https://help.soundcloud.com/hc/en-us/articles/115003447547-Best-practices-for-creating-and-uploading-a-cover-version). Availability on Instagram, an artist credit, a disclaimer, or a creator’s approval of only their performance does not establish clearance for every right needed by another service.

## Before publishing or distributing a creator’s material

1. Verify who owns or controls the particular recording, composition, lyrics, samples/backing track, video, and artwork. For a cover, the performer may not control the song. Use the [Canadian Copyright Act](https://laws-lois.justice.gc.ca/eng/acts/c-42/section-3.html) and advice from counsel and applicable rightsholders/collectives; [SOCAN’s licensing information](https://www.socan.com/music-licensees/) is a starting point, not a blanket licence for all recordings or territories.
2. Obtain a written, affirmative permission record tied to the exact tracks and assets. Record the grantor’s identity and authority, source URLs, permitted extraction/conversion/hosting/streaming/display uses, territories, term, fees or royalties, attribution, withdrawal conditions, and the agreement version accepted. Obtain any additional licences before the corresponding use.
3. Prefer a creator-provided original file or another authorized delivery method. A music licence does not automatically authorize scraping or bypassing the source platform’s access terms.
4. Review rights before publication and keep unapproved material out of the public catalogue. The current importer accepts public profile URLs and does not enforce an approval ledger or signature workflow. Publishing the new Terms does not add that enforcement. The creator opt-in email link requests review; it does not execute a licence.
5. Verify the existing featured AIBEL profile, covers, avatar, music, and video permissions. No permission record was supplied in this conversation. Existing Konvo-sourced cloud artwork also needs permission or replacement; the included font licences do not cover those images. The assistant has not removed existing media or claimed that it is cleared.

## Reporting and rights enforcement

The website now exposes a Copyright page, footer links, artist reporting, and track-specific report links. The mailto action prepares a message to the confirmed contact; it does not send or store a report until the visitor sends it from their email app.

Monitor that inbox. Keep a restricted record of the notice, affected URLs, evidence, correspondence, decisions, and any required follow-up. Investigate and restrict/remove content as appropriate, handle disputes under applicable law, and prevent repeated unauthorized publication. No automated fingerprinting, public creator-account termination system, or cross-device content revocation has been implemented by this policy change.

Do not describe the contact as a registered U.S. DMCA agent. If U.S. activity is in scope, have counsel assess eligibility and required measures before relying on a safe harbor. The U.S. Copyright Office describes [conditional Section 512 requirements](https://www.copyright.gov/512/), including reasonably implemented repeat-infringer policies and, for relevant services, designated-agent registration. This is distinct from Canada’s framework and does not itself authorize Coverlane’s own copying or distribution.

## Privacy operations

The Privacy page describes the code inspected: website localStorage preferences; Vercel request processing; Gmail correspondence; app-local profiles, images, playlists, searches, history; paired-service media and a random installation identifier with the latest listening time per artist. The identifier is pseudonymous, not guaranteed anonymous.

The 30-day listener-count window is not a deletion schedule: `Store.recordListener` removes expired entries for that artist only on a subsequent listen. Inactive artists’ entries can remain longer. The policy discloses this behavior. Before a hosted multi-user launch, implement a deliberate retention schedule and workable deletion/access procedures, and update the policy if practices change.

BC’s private-sector privacy law and federal law can both be relevant depending on the activity and cross-border information flows. See the [Canadian Privacy Commissioner’s jurisdiction explanation](https://www.priv.gc.ca/en/privacy-topics/privacy-laws-in-canada/the-personal-information-protection-and-electronic-documents-act-pipeda/r_o_p/02_05_d_26/). Review provider agreements, safeguards, retention, consent/age requirements, complaint handling, and breach duties with counsel. Do not add advertising, analytics, public accounts, payments, or a hosted ingestion service without reviewing the corresponding privacy disclosures.

## Policy maintenance

- Public sources: `website/legal/{privacy,terms,copyright}.html`.
- Operator and effective date: `website/legal.config.json`.
- Update date/version deliberately when the policy changes. Do not automatically advance it on every deployment.
- Preserve the accepted version with each creator’s permission record. A footer link is not proof of a creator’s acceptance.
- Do not store private licences, signatures, claimant addresses, or identity evidence in website assets, the public catalogue JSON, or the Vercel upload directory.
