import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import hi from './locales/hi.json';
import mr from './locales/mr.json';

export const LANGUAGE_STORAGE_KEY = 'apna_language';
export const DEFAULT_LANGUAGE = 'en';

export const SUPPORTED_LANGUAGES = [
  { code: 'en', label: 'English', nativeLabel: 'English', locale: 'en-US' },
  { code: 'hi', label: 'हिन्दी', nativeLabel: 'हिन्दी', locale: 'hi-IN' },
  { code: 'mr', label: 'मराठी', nativeLabel: 'मराठी', locale: 'mr-IN' },
];

export const normalizeLanguageCode = (raw) => {
  if (!raw || typeof raw !== 'string') return DEFAULT_LANGUAGE;
  const cleaned = raw.trim().toLowerCase().split('-')[0];
  if (cleaned === 'hi' || raw === 'Hindi' || raw === 'हिन्दी') return 'hi';
  if (cleaned === 'mr' || raw === 'Marathi' || raw === 'मराठी') return 'mr';
  return 'en';
};

export const getSavedLanguage = () => {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return normalizeLanguageCode(saved);
  } catch {
    return DEFAULT_LANGUAGE;
  }
};

export const applyDocumentLanguage = (langCode) => {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = langCode;
    document.title = i18n.t('common:appTitle', { defaultValue: 'Apna Video Call' });
  }
};

const initialLanguage = getSavedLanguage();

i18n
  .use(initReactI18next)
  .init({
    resources: {
      en,
      hi,
      mr,
    },
    lng: initialLanguage,
    fallbackLng: DEFAULT_LANGUAGE,
    ns: [
      'common',
      'landing',
      'auth',
      'home',
      'history',
      'meeting',
      'chat',
      'transcription',
      'chatbot',
      'errors',
    ],
    defaultNS: 'common',
    interpolation: {
      escapeValue: false,
    },
    react: {
      useSuspense: false,
    },
  });

applyDocumentLanguage(initialLanguage);

i18n.on('languageChanged', (lng) => {
  const normalized = normalizeLanguageCode(lng);
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, normalized);
  } catch {
    // Ignore storage quota / privacy mode failures gracefully
  }
  applyDocumentLanguage(normalized);
});

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === LANGUAGE_STORAGE_KEY && event.newValue) {
      const next = normalizeLanguageCode(event.newValue);
      if (i18n.language !== next) {
        i18n.changeLanguage(next);
      }
    }
  });
}

export const getSpeechRecognitionLocale = (langCode = i18n.language) => {
  const found = SUPPORTED_LANGUAGES.find((l) => l.code === normalizeLanguageCode(langCode));
  return found ? found.locale : 'en-US';
};

export default i18n;
