import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import km from './locales/km.json';
import { readStored, store } from './storage.js';

export const LANGUAGES = { km: 'ខ្មែរ', en: 'English' };

function readLanguage() {
  const language = readStored('language', 'km');
  return language in LANGUAGES ? language : 'km';
}

i18n.on('languageChanged', (language) => {
  document.documentElement.lang = language;
  store('language', language);
});

i18n.use(initReactI18next).init({
  resources: { km: { translation: km }, en: { translation: en } },
  lng: readLanguage(),
  fallbackLng: 'km',
  interpolation: { escapeValue: false }, // React escapes text itself.
});

/** A text of the knowledge base in the chosen language: name/name_km, cause_en/cause_km, … */
export function localText(object, field) {
  if (i18n.language === 'km') return object[`${field}_km`];
  return object[`${field}_en`] ?? object[field] ?? object[`${field}_km`];
}

export const problemName = ({ diagnosis }) =>
  diagnosis ? localText(diagnosis, 'name') : i18n.t('noRule');

export default i18n;
