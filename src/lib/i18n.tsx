import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { getLocales, useLocales } from 'expo-localization';
import { createTranslator, resolveLanguage, translate, type TranslationValues } from './i18n-core';

export type { AppLanguage, Translate } from './i18n-core';
export const deviceLanguage = () => resolveLanguage(getLocales());
export const translateDevice = (message: string, values?: TranslationValues) => translate(deviceLanguage(), message, values);

// Synchronous detection prevents an English first frame during app startup.
const Context = createContext(createTranslator(deviceLanguage()));
export function I18nProvider({ children }: { children: ReactNode }) {
  const language = resolveLanguage(useLocales());
  const value = useMemo(() => createTranslator(language), [language]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export const useI18n = () => useContext(Context);
