import { useState, useRef, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import { API_ENDPOINTS } from '../environment';
import { SUPPORTED_LANGUAGES, normalizeLanguageCode } from '../i18n';
import { translateErrorMessage } from '../utils/errorTranslator';
import '../styles/FloatingChatbot.css';

const FloatingChatbot = () => {
  const location = useLocation();
  const isMeetingPage = /^\/meeting\//.test(location.pathname);
  const meetingModifier = isMeetingPage ? ' chatbot-on-meeting' : '';
  const { t, i18n } = useTranslation(['chatbot', 'errors']);
  const { token } = useAuth(); // Get authentication token
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      isGreeting: true,
      content: '',
      timestamp: new Date().toISOString()
    }
  ]);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const activeLanguageCode = normalizeLanguageCode(i18n.resolvedLanguage || i18n.language);
  const activeLocale = (
    SUPPORTED_LANGUAGES.find((l) => l.code === activeLanguageCode)?.locale || 'en-US'
  );

  // Scroll to bottom when new messages arrive
  useEffect(() => {
    if (isOpen && !isMinimized) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, isMinimized]);

  // Focus input when chat opens
  useEffect(() => {
    if (isOpen && !isMinimized) {
      inputRef.current?.focus();
    }
  }, [isOpen, isMinimized]);

  // Allow mobile meeting header AI button to open/toggle chatbot without floating over videos/controls
  useEffect(() => {
    const handleToggleEvent = () => {
      setIsOpen((prev) => {
        if (prev) {
          setIsMinimized(false);
          return false;
        }
        setIsMinimized(false);
        return true;
      });
    };
    window.addEventListener('apna:toggle-chatbot', handleToggleEvent);
    return () => window.removeEventListener('apna:toggle-chatbot', handleToggleEvent);
  }, []);

  const handleOpenChat = () => {
    setIsOpen(true);
    setIsMinimized(false);
  };

  const handleMinimize = () => {
    setIsMinimized(true);
  };

  const handleRestore = () => {
    setIsMinimized(false);
  };

  const handleClose = () => {
    setIsOpen(false);
    setIsMinimized(false);
  };

  const sendMessageToBackend = async (userMessage) => {
    if (!token) {
      return t('chatbot:errors.loginRequired');
    }

    try {
      const response = await fetch(API_ENDPOINTS.CHATBOT_MESSAGE, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          message: userMessage,
          language: activeLanguageCode
        })
      });

      const data = await response.json();

      if (!response.ok) {
        if (response.status === 401) {
          return t('chatbot:errors.sessionExpired');
        }
        if (response.status === 429) {
          return t('chatbot:errors.rateLimited');
        }
        if (response.status === 503) {
          return t('chatbot:errors.serviceUnavailable');
        }
        if (response.status === 504) {
          return t('errors:aiTimeout');
        }
        return translateErrorMessage(data?.message, t, 'chatbot:errors.generic');
      }

      if (data.success && data.message) {
        return data.message;
      } else {
        return t('chatbot:errors.invalidResponse');
      }
    } catch (error) {
      console.error('Chatbot API Error:', error);
      
      if (error.name === 'TypeError' && error.message === 'Failed to fetch') {
        return t('chatbot:errors.networkOffline');
      }
      
      return t('chatbot:errors.networkError');
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    
    if (!inputMessage.trim() || isLoading) return;

    const userMessage = inputMessage.trim();
    setInputMessage('');
    
    // Add user message
    const newUserMessage = {
      role: 'user',
      content: userMessage,
      timestamp: new Date().toISOString()
    };
    
    setMessages(prev => [...prev, newUserMessage]);
    setIsLoading(true);

    // Get AI response from backend
    const aiResponse = await sendMessageToBackend(userMessage);
    
    const newAssistantMessage = {
      role: 'assistant',
      content: aiResponse,
      timestamp: new Date().toISOString()
    };
    
    setMessages(prev => [...prev, newAssistantMessage]);
    setIsLoading(false);
  };

  const formatTime = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString(activeLocale, { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };

  // Don't render anything if closed
  if (!isOpen) {
    return (
      <button 
        className={`chatbot-launcher${meetingModifier}`}
        onClick={handleOpenChat}
        aria-label={t('chatbot:openAria')}
      >
        <svg 
          width="28" 
          height="28" 
          viewBox="0 0 24 24" 
          fill="none" 
          stroke="currentColor" 
          strokeWidth="2"
          strokeLinecap="round" 
          strokeLinejoin="round"
        >
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          <circle cx="12" cy="11" r="1" fill="currentColor" />
          <circle cx="8" cy="11" r="1" fill="currentColor" />
          <circle cx="16" cy="11" r="1" fill="currentColor" />
        </svg>
      </button>
    );
  }

  // Minimized state
  if (isMinimized) {
    return (
      <>
        <button 
          className={`chatbot-launcher${meetingModifier}`}
          onClick={handleRestore}
          aria-label={t('chatbot:restoreAria')}
        >
          <svg 
            width="28" 
            height="28" 
            viewBox="0 0 24 24" 
            fill="none" 
            stroke="currentColor" 
            strokeWidth="2"
            strokeLinecap="round" 
            strokeLinejoin="round"
          >
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            <circle cx="12" cy="11" r="1" fill="currentColor" />
            <circle cx="8" cy="11" r="1" fill="currentColor" />
            <circle cx="16" cy="11" r="1" fill="currentColor" />
          </svg>
          {messages.length > 1 && (
            <span className="chatbot-badge">{messages.length - 1}</span>
          )}
        </button>
      </>
    );
  }

  // Open state
  return (
    <>
      <div className={`chatbot-container${meetingModifier}`}>
        <div className="chatbot-header">
          <div className="chatbot-header-info">
            <div className="chatbot-avatar">
              <svg 
                width="24" 
                height="24" 
                viewBox="0 0 24 24" 
                fill="none" 
                stroke="currentColor" 
                strokeWidth="2"
              >
                <path d="M12 2L2 7l10 5 10-5-10-5z" />
                <path d="M2 17l10 5 10-5M2 12l10 5 10-5" />
              </svg>
            </div>
            <div className="chatbot-header-text">
              <h3>{t('chatbot:assistantName')}</h3>
              <p>{t('chatbot:online')}</p>
            </div>
          </div>
          <div className="chatbot-header-actions">
            <button 
              className="chatbot-action-btn"
              onClick={handleMinimize}
              aria-label={t('chatbot:minimize')}
              title={t('chatbot:minimize')}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </button>
            <button 
              className="chatbot-action-btn"
              onClick={handleClose}
              aria-label={t('chatbot:close')}
              title={t('chatbot:close')}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        <div className="chatbot-messages">
          {messages.map((msg, index) => (
            <div 
              key={index} 
              className={`chatbot-message ${msg.role === 'user' ? 'chatbot-message-user' : 'chatbot-message-assistant'}`}
            >
              <div className="chatbot-message-content">
                {msg.isGreeting ? t('chatbot:greeting') : msg.content}
              </div>
              <div className="chatbot-message-time">
                {formatTime(msg.timestamp)}
              </div>
            </div>
          ))}
          
          {isLoading && (
            <div className="chatbot-message chatbot-message-assistant">
              <div className="chatbot-message-content">
                <div className="chatbot-typing">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
              </div>
            </div>
          )}
          
          <div ref={messagesEndRef} />
        </div>

        <form className="chatbot-input-form" onSubmit={handleSendMessage}>
          <input
            ref={inputRef}
            type="text"
            className="chatbot-input"
            placeholder={t('chatbot:placeholder')}
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            disabled={isLoading}
            maxLength={500}
          />
          <button 
            type="submit" 
            className="chatbot-send-btn"
            disabled={!inputMessage.trim() || isLoading}
            aria-label={t('chatbot:sendAria')}
          >
            <svg 
              width="20" 
              height="20" 
              viewBox="0 0 24 24" 
              fill="none" 
              stroke="currentColor" 
              strokeWidth="2"
              strokeLinecap="round" 
              strokeLinejoin="round"
            >
              <line x1="22" y1="2" x2="11" y2="13" />
              <polygon points="22 2 15 22 11 13 2 9 22 2" />
            </svg>
          </button>
        </form>
      </div>

      {/* Overlay for mobile */}
      <div 
        className="chatbot-overlay" 
        onClick={handleClose}
        aria-hidden="true"
      />
    </>
  );
};

export default FloatingChatbot;
