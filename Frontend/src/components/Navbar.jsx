import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import { SUPPORTED_LANGUAGES, normalizeLanguageCode } from '../i18n';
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
  const { t, i18n } = useTranslation('common');
  const { isAuthenticated, user, logout, createMeeting } = useAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isMobileMenuClosing, setIsMobileMenuClosing] = useState(false);
  const [openDropdown, setOpenDropdown] = useState(null);
  const [closingDropdown, setClosingDropdown] = useState(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const dropdownRef = useRef(null);
  const dropdownCloseTimerRef = useRef(null);
  const mobileCloseTimerRef = useRef(null);

  const activeLanguageCode = normalizeLanguageCode(i18n.resolvedLanguage || i18n.language);
  const activeLanguageObj = SUPPORTED_LANGUAGES.find((l) => l.code === activeLanguageCode) || SUPPORTED_LANGUAGES[0];

  // Track sticky scroll state without re-rendering on every pixel
  useEffect(() => {
    const handleScroll = () => {
      const scrolled = window.scrollY > 16;
      setIsScrolled((prev) => (prev !== scrolled ? scrolled : prev));
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Cleanup pending exit timers on unmount
  useEffect(() => {
    return () => {
      if (dropdownCloseTimerRef.current) clearTimeout(dropdownCloseTimerRef.current);
      if (mobileCloseTimerRef.current) clearTimeout(mobileCloseTimerRef.current);
    };
  }, []);

  const showDropdown = (name) => {
    if (dropdownCloseTimerRef.current) {
      clearTimeout(dropdownCloseTimerRef.current);
      dropdownCloseTimerRef.current = null;
    }
    setClosingDropdown(null);
    setOpenDropdown(name);
  };

  const hideDropdown = (name) => {
    setOpenDropdown((current) => {
      if (name && current !== name) return current;
      if (!current) return null;
      setClosingDropdown(current);
      if (dropdownCloseTimerRef.current) clearTimeout(dropdownCloseTimerRef.current);
      dropdownCloseTimerRef.current = setTimeout(() => {
        setClosingDropdown(null);
        dropdownCloseTimerRef.current = null;
      }, 170);
      return null;
    });
  };

  const closeMobileMenuSmooth = () => {
    if (!isMobileMenuOpen) return;
    setIsMobileMenuClosing(true);
    if (mobileCloseTimerRef.current) clearTimeout(mobileCloseTimerRef.current);
    mobileCloseTimerRef.current = setTimeout(() => {
      setIsMobileMenuOpen(false);
      setIsMobileMenuClosing(false);
      mobileCloseTimerRef.current = null;
    }, 200);
  };

  const toggleMobileMenu = () => {
    if (isMobileMenuOpen && !isMobileMenuClosing) {
      closeMobileMenuSmooth();
    } else {
      if (mobileCloseTimerRef.current) {
        clearTimeout(mobileCloseTimerRef.current);
        mobileCloseTimerRef.current = null;
      }
      setIsMobileMenuClosing(false);
      setIsMobileMenuOpen(true);
    }
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        hideDropdown();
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
    if (openDropdown === dropdown) {
      hideDropdown(dropdown);
    } else {
      showDropdown(dropdown);
    }
  };

  const closeDropdown = () => {
    hideDropdown();
    closeMobileMenuSmooth();
  };

  const handleNavClick = (path) => {
    navigate(path);
    closeDropdown();
  };

  const handleLanguageChange = (languageCode) => {
    const nextCode = normalizeLanguageCode(languageCode);
    i18n.changeLanguage(nextCode);
    hideDropdown();
  };

  // Dropdown data
  const dropdowns = {
    products: [
      { label: t('nav.items.videoMeetings'), href: '/home' },
      { label: t('nav.items.screenSharing'), href: '/home' },
      { label: t('nav.items.liveChat'), href: '/home' },
      { label: t('nav.items.meetingHistory'), href: '/history' },
    ],
    ai: [
      { label: t('nav.items.aiTranscription'), href: '/home' },
      { label: t('nav.items.aiChatbot'), href: '/home' },
    ],
    solutions: [
      { label: t('nav.items.personalMeetings'), href: '/home' },
      { label: t('nav.items.teamMeetings'), href: '/home' },
      { label: t('nav.items.onlineCollaboration'), href: '/home' },
    ],
    meet: [
      { label: t('nav.items.joinMeeting'), href: '/home' },
      { label: t('nav.items.joinAsGuest'), href: '/meeting/guest' },
      ...(isAuthenticated ? [{ label: t('nav.items.createMeeting'), action: handleCreateMeeting }] : []),
    ],
  };

  const isDropdownVisible = (name) => openDropdown === name || closingDropdown === name;
  const dropdownMotionClass = (name) => (closingDropdown === name && openDropdown !== name ? 'is-closing' : 'is-open');

  return (
    <nav className={`navbar ${isScrolled ? 'is-scrolled' : ''}`} ref={dropdownRef}>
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
              alt={t('appName')}
              className="navbar-logo"
              onError={() => setLogoFailed(true)}
            />
          ) : (
            <span className="navbar-logo-fallback" aria-hidden="true">{t('logoFallback')}</span>
          )}
          <span className="navbar-brand-text">{t('appName')}</span>
        </div>

        {/* Desktop Navigation */}
        <div className="navbar-menu-desktop">
          {/* Products Dropdown */}
          <div
            className={`navbar-dropdown ${openDropdown === 'products' ? 'is-active' : ''}`}
            onMouseEnter={() => showDropdown('products')}
            onMouseLeave={() => hideDropdown('products')}
          >
            <button
              type="button"
              className={`navbar-link ${openDropdown === 'products' ? 'is-active' : ''}`}
              aria-expanded={openDropdown === 'products'}
              onClick={() => toggleDropdown('products')}
            >
              {t('nav.products')}
              <Icons.ChevronDown className="dropdown-icon" />
            </button>
            {isDropdownVisible('products') && (
              <div className={`dropdown-menu ${dropdownMotionClass('products')}`}>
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
            className={`navbar-dropdown ${openDropdown === 'ai' ? 'is-active' : ''}`}
            onMouseEnter={() => showDropdown('ai')}
            onMouseLeave={() => hideDropdown('ai')}
          >
            <button
              type="button"
              className={`navbar-link ${openDropdown === 'ai' ? 'is-active' : ''}`}
              aria-expanded={openDropdown === 'ai'}
              onClick={() => toggleDropdown('ai')}
            >
              {t('nav.ai')}
              <Icons.ChevronDown className="dropdown-icon" />
            </button>
            {isDropdownVisible('ai') && (
              <div className={`dropdown-menu ${dropdownMotionClass('ai')}`}>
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
            className={`navbar-dropdown ${openDropdown === 'solutions' ? 'is-active' : ''}`}
            onMouseEnter={() => showDropdown('solutions')}
            onMouseLeave={() => hideDropdown('solutions')}
          >
            <button
              type="button"
              className={`navbar-link ${openDropdown === 'solutions' ? 'is-active' : ''}`}
              aria-expanded={openDropdown === 'solutions'}
              onClick={() => toggleDropdown('solutions')}
            >
              {t('nav.solutions')}
              <Icons.ChevronDown className="dropdown-icon" />
            </button>
            {isDropdownVisible('solutions') && (
              <div className={`dropdown-menu ${dropdownMotionClass('solutions')}`}>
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
              className={`navbar-dropdown ${openDropdown === 'meet' ? 'is-active' : ''}`}
              onMouseEnter={() => showDropdown('meet')}
              onMouseLeave={() => hideDropdown('meet')}
            >
              <button
                type="button"
                className={`navbar-link ${openDropdown === 'meet' ? 'is-active' : ''}`}
                aria-expanded={openDropdown === 'meet'}
                onClick={() => toggleDropdown('meet')}
              >
                {t('nav.meet')}
                <Icons.ChevronDown className="dropdown-icon" />
              </button>
              {isDropdownVisible('meet') && (
                <div className={`dropdown-menu dropdown-menu-right ${dropdownMotionClass('meet')}`}>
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
              {t('nav.support')}
            </button>

            {/* Language Selector */}
            <div
              className={`navbar-dropdown ${openDropdown === 'language' ? 'is-active' : ''}`}
              onMouseEnter={() => showDropdown('language')}
              onMouseLeave={() => hideDropdown('language')}
            >
              <button
                type="button"
                className={`navbar-link navbar-language-btn ${openDropdown === 'language' ? 'is-active' : ''}`}
                aria-expanded={openDropdown === 'language'}
                aria-label={t('selectLanguage')}
                onClick={() => toggleDropdown('language')}
              >
                <Icons.Globe className="language-globe-icon" />
                {activeLanguageObj.nativeLabel}
                <Icons.ChevronDown className="dropdown-icon" />
              </button>
              {isDropdownVisible('language') && (
                <div className={`dropdown-menu dropdown-menu-right ${dropdownMotionClass('language')}`}>
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <button
                      type="button"
                      key={lang.code}
                      className={`dropdown-item ${activeLanguageCode === lang.code ? 'selected' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleLanguageChange(lang.code);
                      }}
                    >
                      {lang.nativeLabel}
                      {activeLanguageCode === lang.code && (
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
                <span className="navbar-username">{t('nav.hiUser', { username: user?.username })}</span>
                <button className="navbar-btn navbar-btn-secondary" onClick={handleLogout}>
                  {t('nav.signOut')}
                </button>
              </>
            ) : (
              <>
                <button className="navbar-btn navbar-btn-secondary" onClick={() => navigate('/auth')}>
                  {t('nav.signIn')}
                </button>
                <button
                  className="navbar-btn navbar-btn-primary"
                  onClick={() => navigate('/auth')}
                >
                  {t('nav.signUpFree')}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Mobile Menu Toggle */}
        <button
          className="navbar-mobile-toggle"
          aria-label={t('nav.toggleMenu')}
          aria-expanded={isMobileMenuOpen && !isMobileMenuClosing}
          onClick={toggleMobileMenu}
        >
          {isMobileMenuOpen && !isMobileMenuClosing ? (
            <Icons.Close className="toggle-icon" />
          ) : (
            <Icons.Menu className="toggle-icon" />
          )}
        </button>
      </div>

      {/* Mobile Navigation Menu */}
      {isMobileMenuOpen && (
        <div className={`navbar-menu-mobile ${isMobileMenuClosing ? 'is-closing' : 'is-open'}`}>
          {/* Mobile Products Dropdown */}
          <div className="mobile-dropdown">
            <button
              className="mobile-dropdown-toggle"
              onClick={() => toggleDropdown('products')}
            >
              {t('nav.products')}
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
              {t('nav.ai')}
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
              {t('nav.solutions')}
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
              {t('nav.meet')}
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
            {t('nav.support')}
          </button>

          {/* Mobile Language Selector */}
          <div className="mobile-dropdown">
            <button
              className="mobile-dropdown-toggle"
              aria-label={t('selectLanguage')}
              onClick={() => toggleDropdown('language')}
            >
              <Icons.Globe className="language-globe-icon" />
              {activeLanguageObj.nativeLabel}
              <Icons.ChevronDown
                className={`dropdown-icon ${openDropdown === 'language' ? 'open' : ''}`}
              />
            </button>
            {openDropdown === 'language' && (
              <div className="mobile-dropdown-menu">
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <button
                    key={lang.code}
                    className={`mobile-dropdown-item ${activeLanguageCode === lang.code ? 'selected' : ''}`}
                    onClick={() => handleLanguageChange(lang.code)}
                  >
                    {lang.nativeLabel}
                    {activeLanguageCode === lang.code && (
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
                <div className="mobile-username">{t('nav.loggedInAs', { username: user?.username })}</div>
                <button className="navbar-btn navbar-btn-secondary" onClick={handleLogout}>
                  {t('nav.signOut')}
                </button>
              </>
            ) : (
              <>
                <button
                  className="navbar-btn navbar-btn-secondary"
                  onClick={() => handleNavClick('/auth')}
                >
                  {t('nav.signIn')}
                </button>
                <button
                  className="navbar-btn navbar-btn-primary"
                  onClick={() => handleNavClick('/auth')}
                >
                  {t('nav.signUpFree')}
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
