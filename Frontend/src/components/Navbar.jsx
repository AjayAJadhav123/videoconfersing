import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import '../styles/Navbar.css';

// SVG Icons (simple, clean design - no Lucide dependency)
const Icons = {
  Menu: (props) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}>
      <line x1="3" y1="6" x2="21" y2="6" />
      <line x1="3" y1="12" x2="21" y2="12" />
      <line x1="3" y1="18" x2="21" y2="18" />
    </svg>
  ),
  Close: (props) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}>
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  ),
  ChevronDown: (props) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}>
      <polyline points="6 9 12 15 18 9" />
    </svg>
  ),
  Search: (props) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}>
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.35-4.35" />
    </svg>
  ),
  Grid: (props) => (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <rect x="3" y="3" width="4" height="4" />
      <rect x="10" y="3" width="4" height="4" />
      <rect x="17" y="3" width="4" height="4" />
      <rect x="3" y="10" width="4" height="4" />
      <rect x="10" y="10" width="4" height="4" />
      <rect x="17" y="10" width="4" height="4" />
      <rect x="3" y="17" width="4" height="4" />
      <rect x="10" y="17" width="4" height="4" />
      <rect x="17" y="17" width="4" height="4" />
    </svg>
  ),
  Globe: (props) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
      <path d="M2 12h20" />
    </svg>
  ),
};

const Navbar = () => {
  const navigate = useNavigate();
  const { isAuthenticated, user, logout, createMeeting } = useAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState(null);
  const [selectedLanguage, setSelectedLanguage] = useState('English');
  const [logoFailed, setLogoFailed] = useState(false);
  const dropdownRef = useRef(null);

  const languages = [
    { code: 'en', name: 'English' },
    { code: 'hi', name: 'Hindi' },
    { code: 'es', name: 'Spanish' },
    { code: 'fr', name: 'French' },
    { code: 'de', name: 'German' },
    { code: 'zh', name: 'Chinese' },
  ];

  // Close mobile menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setOpenDropdown(null);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const handleCreateMeeting = async () => {
    if (!isAuthenticated) {
      navigate('/auth');
      return;
    }

    const result = await createMeeting(false, null);
    if (result.success && result.meeting) {
      navigate(`/meeting/${result.meeting.meetingCode}`);
    }
  };



  const toggleDropdown = (dropdown) => {
    setOpenDropdown(openDropdown === dropdown ? null : dropdown);
  };

  const closeDropdown = () => {
    setOpenDropdown(null);
    setIsMobileMenuOpen(false);
  };

  const handleNavClick = (path) => {
    navigate(path);
    closeDropdown();
  };

  const handleLanguageChange = (languageName) => {
    setSelectedLanguage(languageName);
    setOpenDropdown(null);
  };

  // Dropdown data
  const dropdowns = {
    products: [
      { label: 'Video Meetings', href: '/home' },
      { label: 'Screen Sharing', href: '/home' },
      { label: 'Live Chat', href: '/home' },
      { label: 'Meeting History', href: '/history' },
    ],
    ai: [
      { label: 'AI Live Transcription', href: '/home' },
      { label: 'AI Chatbot', href: '/home' },
    ],
    solutions: [
      { label: 'Personal Meetings', href: '/home' },
      { label: 'Team Meetings', href: '/home' },
      { label: 'Online Collaboration', href: '/home' },
    ],
    meet: [
      { label: 'Join Meeting', href: '/home' },
      { label: 'Join as Guest', href: '/meeting/guest' },
      ...(isAuthenticated ? [{ label: 'Create Meeting', action: handleCreateMeeting }] : []),
    ],
  };

  return (
    <nav className="navbar" ref={dropdownRef}>
      <div className="navbar-container">
        {/* Logo and Brand */}
        <div
          className="navbar-brand"
          onClick={() => {
            navigate('/');
            closeDropdown();
          }}
        >
          {!logoFailed ? (
            <img
              src="/apna-logo.svg"
              alt="Apna Video Call"
              className="navbar-logo"
              onError={() => setLogoFailed(true)}
            />
          ) : (
            <span className="navbar-logo-fallback" aria-hidden="true">AV</span>
          )}
          <span className="navbar-brand-text">Apna Video Call</span>
        </div>

        {/* Desktop Navigation */}
        <div className="navbar-menu-desktop">
          {/* Products Dropdown */}
          <div
            className="navbar-dropdown"
            onMouseEnter={() => setOpenDropdown('products')}
            onMouseLeave={() => setOpenDropdown(null)}
          >
            <button
              type="button"
              className="navbar-link"
              aria-expanded={openDropdown === 'products'}
              onClick={() => toggleDropdown('products')}
            >
              Products
              <Icons.ChevronDown className="dropdown-icon" />
            </button>
            {openDropdown === 'products' && (
              <div className="dropdown-menu">
                {dropdowns.products.map((item, index) => (
                  <button
                    type="button"
                    key={index}
                    className="dropdown-item"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleNavClick(item.href);
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* AI Dropdown */}
          <div
            className="navbar-dropdown"
            onMouseEnter={() => setOpenDropdown('ai')}
            onMouseLeave={() => setOpenDropdown(null)}
          >
            <button
              type="button"
              className="navbar-link"
              aria-expanded={openDropdown === 'ai'}
              onClick={() => toggleDropdown('ai')}
            >
              AI
              <Icons.ChevronDown className="dropdown-icon" />
            </button>
            {openDropdown === 'ai' && (
              <div className="dropdown-menu">
                {dropdowns.ai.map((item, index) => (
                  <button
                    type="button"
                    key={index}
                    className="dropdown-item"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleNavClick(item.href);
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Solutions Dropdown */}
          <div
            className="navbar-dropdown"
            onMouseEnter={() => setOpenDropdown('solutions')}
            onMouseLeave={() => setOpenDropdown(null)}
          >
            <button
              type="button"
              className="navbar-link"
              aria-expanded={openDropdown === 'solutions'}
              onClick={() => toggleDropdown('solutions')}
            >
              Solutions
              <Icons.ChevronDown className="dropdown-icon" />
            </button>
            {openDropdown === 'solutions' && (
              <div className="dropdown-menu">
                {dropdowns.solutions.map((item, index) => (
                  <button
                    type="button"
                    key={index}
                    className="dropdown-item"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleNavClick(item.href);
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Navigation */}
        <div className="navbar-right">
          <div className="navbar-menu-desktop">
            {/* Meet Dropdown */}
            <div
              className="navbar-dropdown"
              onMouseEnter={() => setOpenDropdown('meet')}
              onMouseLeave={() => setOpenDropdown(null)}
            >
              <button
                type="button"
                className="navbar-link"
                aria-expanded={openDropdown === 'meet'}
                onClick={() => toggleDropdown('meet')}
              >
                Meet
                <Icons.ChevronDown className="dropdown-icon" />
              </button>
              {openDropdown === 'meet' && (
                <div className="dropdown-menu dropdown-menu-right">
                  {dropdowns.meet.map((item, index) => (
                    <button
                      type="button"
                      key={index}
                      className="dropdown-item"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (item.action) {
                          item.action();
                          closeDropdown();
                        } else {
                          handleNavClick(item.href);
                        }
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Support (using FloatingChatbot) */}
            <button type="button" className="navbar-link" onClick={() => handleNavClick('/home')}>
              Support
            </button>

            {/* Language Selector */}
            <div
              className="navbar-dropdown"
              onMouseEnter={() => setOpenDropdown('language')}
              onMouseLeave={() => setOpenDropdown(null)}
            >
              <button
                type="button"
                className="navbar-link navbar-language-btn"
                aria-expanded={openDropdown === 'language'}
                onClick={() => toggleDropdown('language')}
              >
                <Icons.Globe className="language-globe-icon" />
                {selectedLanguage}
                <Icons.ChevronDown className="dropdown-icon" />
              </button>
              {openDropdown === 'language' && (
                <div className="dropdown-menu dropdown-menu-right">
                  {languages.map((lang, index) => (
                    <button
                      type="button"
                      key={index}
                      className={`dropdown-item ${selectedLanguage === lang.name ? 'selected' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleLanguageChange(lang.name);
                      }}
                    >
                      {lang.name}
                      {selectedLanguage === lang.name && (
                        <span className="language-checkmark">✓</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Auth Buttons */}
          <div className="navbar-auth">
            {isAuthenticated ? (
              <>
                <span className="navbar-username">Hi, {user?.username}</span>
                <button className="navbar-btn navbar-btn-secondary" onClick={handleLogout}>
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <button className="navbar-btn navbar-btn-secondary" onClick={() => navigate('/auth')}>
                  Sign In
                </button>
                <button
                  className="navbar-btn navbar-btn-primary"
                  onClick={() => navigate('/auth')}
                >
                  Sign Up Free
                </button>
              </>
            )}
          </div>
        </div>

        {/* Mobile Menu Toggle */}
        <button
          className="navbar-mobile-toggle"
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        >
          {isMobileMenuOpen ? (
            <Icons.Close className="toggle-icon" />
          ) : (
            <Icons.Menu className="toggle-icon" />
          )}
        </button>
      </div>

      {/* Mobile Navigation Menu */}
      {isMobileMenuOpen && (
        <div className="navbar-menu-mobile">
          {/* Mobile Products Dropdown */}
          <div className="mobile-dropdown">
            <button
              className="mobile-dropdown-toggle"
              onClick={() => toggleDropdown('products')}
            >
              Products
              <Icons.ChevronDown
                className={`dropdown-icon ${openDropdown === 'products' ? 'open' : ''}`}
              />
            </button>
            {openDropdown === 'products' && (
              <div className="mobile-dropdown-menu">
                {dropdowns.products.map((item, index) => (
                  <button
                    key={index}
                    className="mobile-dropdown-item"
                    onClick={() => handleNavClick(item.href)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Mobile AI Dropdown */}
          <div className="mobile-dropdown">
            <button
              className="mobile-dropdown-toggle"
              onClick={() => toggleDropdown('ai')}
            >
              AI
              <Icons.ChevronDown
                className={`dropdown-icon ${openDropdown === 'ai' ? 'open' : ''}`}
              />
            </button>
            {openDropdown === 'ai' && (
              <div className="mobile-dropdown-menu">
                {dropdowns.ai.map((item, index) => (
                  <button
                    key={index}
                    className="mobile-dropdown-item"
                    onClick={() => handleNavClick(item.href)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Mobile Solutions Dropdown */}
          <div className="mobile-dropdown">
            <button
              className="mobile-dropdown-toggle"
              onClick={() => toggleDropdown('solutions')}
            >
              Solutions
              <Icons.ChevronDown
                className={`dropdown-icon ${openDropdown === 'solutions' ? 'open' : ''}`}
              />
            </button>
            {openDropdown === 'solutions' && (
              <div className="mobile-dropdown-menu">
                {dropdowns.solutions.map((item, index) => (
                  <button
                    key={index}
                    className="mobile-dropdown-item"
                    onClick={() => handleNavClick(item.href)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Mobile Meet Dropdown */}
          <div className="mobile-dropdown">
            <button
              className="mobile-dropdown-toggle"
              onClick={() => toggleDropdown('meet')}
            >
              Meet
              <Icons.ChevronDown
                className={`dropdown-icon ${openDropdown === 'meet' ? 'open' : ''}`}
              />
            </button>
            {openDropdown === 'meet' && (
              <div className="mobile-dropdown-menu">
                {dropdowns.meet.map((item, index) => (
                  <button
                    key={index}
                    className="mobile-dropdown-item"
                    onClick={() => {
                      if (item.action) {
                        item.action();
                      } else {
                        handleNavClick(item.href);
                      }
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Mobile Support */}
          <button className="mobile-dropdown-toggle" onClick={() => handleNavClick('/home')}>
            Support
          </button>

          {/* Mobile Language Selector */}
          <div className="mobile-dropdown">
            <button
              className="mobile-dropdown-toggle"
              onClick={() => toggleDropdown('language')}
            >
              <Icons.Globe className="language-globe-icon" />
              {selectedLanguage}
              <Icons.ChevronDown
                className={`dropdown-icon ${openDropdown === 'language' ? 'open' : ''}`}
              />
            </button>
            {openDropdown === 'language' && (
              <div className="mobile-dropdown-menu">
                {languages.map((lang, index) => (
                  <button
                    key={index}
                    className={`mobile-dropdown-item ${selectedLanguage === lang.name ? 'selected' : ''}`}
                    onClick={() => handleLanguageChange(lang.name)}
                  >
                    {lang.name}
                    {selectedLanguage === lang.name && (
                      <span className="language-checkmark">✓</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Mobile Auth Buttons */}
          <div className="mobile-auth-buttons">
            {isAuthenticated ? (
              <>
                <div className="mobile-username">Logged in as: {user?.username}</div>
                <button className="navbar-btn navbar-btn-secondary" onClick={handleLogout}>
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <button
                  className="navbar-btn navbar-btn-secondary"
                  onClick={() => handleNavClick('/auth')}
                >
                  Sign In
                </button>
                <button
                  className="navbar-btn navbar-btn-primary"
                  onClick={() => handleNavClick('/auth')}
                >
                  Sign Up Free
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </nav>
  );
};

export default Navbar;
