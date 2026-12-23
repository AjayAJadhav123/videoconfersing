import React from 'react';
import '../styles/ErrorMessage.css';

const ErrorMessage = ({ message, onClose, type = "error" }) => {
  if (!message) return null;

  return (
    <div className={`error-message-container ${type}`}>
      <div className="error-message-content">
        <span className="error-icon">
          {type === "error" ? "⚠️" : type === "success" ? "✅" : "ℹ️"}
        </span>
        <span className="error-text">{message}</span>
        {onClose && (
          <button className="error-close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        )}
      </div>
    </div>
  );
};

export default ErrorMessage;
