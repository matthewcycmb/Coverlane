import { koOnboarding } from './locales/ko-onboarding.ts';
import { koListening } from './locales/ko-listening.ts';
import { koManagement } from './locales/ko-management.ts';
import { koShared } from './locales/ko-shared.ts';

export type AppLanguage = 'en' | 'ko';
export type TranslationValues = Record<string, string | number>;
export type Translate = (message: string, values?: TranslationValues) => string;
type DeviceLocale = { languageCode?: string | null; languageTag?: string | null };

// A Korean region or a secondary keyboard is not a language preference.
// Respect the device/app's first preferred language, including ko-KR/ko-US.
export function resolveLanguage(locales: readonly DeviceLocale[] | null | undefined): AppLanguage {
  const first = locales?.[0];
  const code = (first?.languageCode || first?.languageTag || '').toLowerCase().split(/[-_]/)[0];
  return code === 'ko' ? 'ko' : 'en';
}

export const koreanMessages: Readonly<Record<string, string>> = Object.freeze({
  ...koOnboarding, ...koListening, ...koManagement, ...koShared,
});

export function translate(language: AppLanguage, message: string, values?: TranslationValues): string {
  const template = language === 'ko' && Object.hasOwn(koreanMessages, message) ? koreanMessages[message] : message;
  // Replace once, after translation: names and other supplied content are never
  // translated or treated as another template (even if they contain braces).
  return values ? template.replace(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g, (token, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : token) : template;
}

export function localizedError(language: AppLanguage, error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const message = typeof error === 'string' ? error : error instanceof Error ? error.message
    : error && typeof error === 'object' && 'message' in error && typeof error.message === 'string' ? error.message : '';
  if (!message) return translate(language, fallback);
  if (language === 'en') return message;
  if (Object.hasOwn(koreanMessages, message)) return translate(language, message);
  if (/[\uac00-\ud7af]/.test(message)) return message;
  return translate(language, fallback);
}

export function createTranslator(language: AppLanguage) {
  const locale = language === 'ko' ? 'ko-KR' : 'en-US';
  const t: Translate = (message, values) => translate(language, message, values);
  return {
    language, locale, t,
    errorText: (error: unknown, fallback?: string) => localizedError(language, error, fallback),
    formatNumber: (number: number, options?: Intl.NumberFormatOptions) => new Intl.NumberFormat(locale, options).format(number),
  };
}
