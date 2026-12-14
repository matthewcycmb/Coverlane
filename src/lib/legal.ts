import legal from '../../website/legal.config.json';

export const TERMS_VERSION = legal.termsVersion;
export const POLICY_URLS = {
  privacy: 'https://coverlane.app/privacy/',
  terms: 'https://coverlane.app/terms/',
  copyright: 'https://coverlane.app/copyright/',
  privacyRequest: `mailto:${legal.contactEmail}?subject=Coverlane%20privacy%20request`,
} as const;
