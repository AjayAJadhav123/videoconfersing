import React from 'react';
import { useTranslation } from 'react-i18next';
import '../styles/ErrorMessage.css';

const ErrorMessage = ({ message, onClose, type = "error" }) => {
  const { t } = useTranslation('common');
  if (!message) return null;

  return (
    <div className={`error-message-container ${type}`}>
      <div className="error-message-content">
        <span className="error-icon">
          {(type === "error" || type === "warning") ? "⚠️" : type === "success" ? "✅" : "ℹ️"}
        </span>
        <span className="error-text">{message}</span>
        {onClose && (
          <button className="error-close" onClick={onClose} aria-label={t('close')}>
            ✕
          </button>
        )}
      </div>
    </div>
  );
};

export default ErrorMessage;
