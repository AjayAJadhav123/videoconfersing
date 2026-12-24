import { useState, useRef, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { API_ENDPOINTS } from '../environment';
import '../styles/FloatingChatbot.css';

const FloatingChatbot = () => {
  const { token } = useAuth(); // Get authentication token
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: 'Hi! I\'m Apna AI Assistant. How can I help you today?',
      timestamp: new Date().toISOString()
    }
  ]);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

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
      return 'Please login to use the AI assistant.';
    }

    try {
      const response = await fetch(API_ENDPOINTS.CHATBOT_MESSAGE, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          message: userMessage
        })
      });

      const data = await response.json();

      if (!response.ok) {
        // Handle specific error messages from backend
        if (response.status === 401) {
          return 'Session expired. Please login again.';
        }
        if (response.status === 429) {
          return 'Too many requests. Please wait a moment before trying again.';
        }
        if (response.status === 503) {
          return 'AI service is temporarily unavailable. Please try again later.';
        }
        return data.message || 'Sorry, I encountered an error. Please try again.';
      }

      if (data.success && data.message) {
        return data.message;
      } else {
        return 'Sorry, I received an invalid response. Please try again.';
      }
    } catch (error) {
      console.error('Chatbot API Error:', error);
      
      if (error.name === 'TypeError' && error.message === 'Failed to fetch') {
        return 'Unable to connect to server. Please check your connection and try again.';
      }
      
      return 'Sorry, I encountered a network error. Please try again.';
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
    return date.toLocaleTimeString('en-US', { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };

  // Don't render anything if closed
  if (!isOpen) {
    return (
      <button 
        className="chatbot-launcher" 
        onClick={handleOpenChat}
        aria-label="Open AI Assistant"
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
          className="chatbot-launcher" 
          onClick={handleRestore}
          aria-label="Restore AI Assistant"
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
      <div className="chatbot-container">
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
              <h3>Apna AI Assistant</h3>
              <p>Online</p>
            </div>
          </div>
          <div className="chatbot-header-actions">
            <button 
              className="chatbot-action-btn"
              onClick={handleMinimize}
              aria-label="Minimize"
              title="Minimize"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </button>
            <button 
              className="chatbot-action-btn"
              onClick={handleClose}
              aria-label="Close"
              title="Close"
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
                {msg.content}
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
            placeholder="Type your message..."
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            disabled={isLoading}
            maxLength={500}
          />
          <button 
            type="submit" 
            className="chatbot-send-btn"
            disabled={!inputMessage.trim() || isLoading}
            aria-label="Send message"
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
