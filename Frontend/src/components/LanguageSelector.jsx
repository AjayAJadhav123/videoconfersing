import React from 'react';
import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES, normalizeLanguageCode } from '../i18n';
import '../styles/LanguageSelector.css';

const LanguageSelector = ({ variant = 'dark', compact = false, className = '' }) => {
  const { i18n, t } = useTranslation('common');
  const activeCode = normalizeLanguageCode(i18n.resolvedLanguage || i18n.language);

  const handleChange = (e) => {
    const nextCode = normalizeLanguageCode(e.target.value);
    if (nextCode !== activeCode) {
      i18n.changeLanguage(nextCode);
    }
  };

  return (
    <div className={`lang-switcher lang-switcher-${variant} ${compact ? 'lang-switcher-compact' : ''} ${className}`}>
      <span className="lang-switcher-icon" aria-hidden="true">🌐</span>
      <select
        className="lang-switcher-select"
        value={activeCode}
        onChange={handleChange}
        aria-label={t('selectLanguage')}
        title={t('selectLanguage')}
      >
        {SUPPORTED_LANGUAGES.map((lang) => (
          <option key={lang.code} value={lang.code}>
            {lang.nativeLabel}
          </option>
        ))}
      </select>
    </div>
  );
};

export default LanguageSelector;
