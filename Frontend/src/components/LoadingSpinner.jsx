import React from 'react';
import { useTranslation } from 'react-i18next';
import '../styles/LoadingSpinner.css';

const LoadingSpinner = ({ message }) => {
  const { t } = useTranslation('common');
  return (
    <div className="loading-spinner-container">
      <div className="loading-spinner"></div>
      <p className="loading-message">{message || t('loading')}</p>
    </div>
  );
};

export default LoadingSpinner;
