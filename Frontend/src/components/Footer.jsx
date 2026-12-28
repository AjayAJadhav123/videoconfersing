import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import '../styles/Footer.css';

// SVG Icons (simple, clean design)
const SocialIcons = {
  Facebook: (props) => (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
    </svg>
  ),
  Twitter: (props) => (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M23.953 4.57a10 10 0 002.856-9.75l-1.414-1.414A10 10 0 0024 2.57v2zm0 0a10 10 0 00-9.75-2.856l-1.414 1.414A10 10 0 0024 2.57v2zM22.46 2.57l1.414 1.414a9.964 9.964 0 00-9.464-9.464l-1.414 1.414A9.964 9.964 0 0022.46 2.57z"/>
    </svg>
  ),
  Linkedin: (props) => (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.475-2.236-1.986-2.236-1.081 0-1.722.722-2.004 1.418-.103.249-.129.597-.129.946v5.441h-3.554s.05-8.814 0-9.752h3.554v1.375c.425-.654 1.185-1.586 2.882-1.586 2.105 0 3.681 1.375 3.681 4.33v5.633zM5.337 9.341c-1.144 0-1.891-.759-1.891-1.711 0-.968.747-1.71 1.932-1.71 1.185 0 1.879.742 1.907 1.71 0 .952-.722 1.711-1.907 1.711zm1.959 11.111H3.349V9.956h3.947v10.496zM22.224 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.224 0z"/>
    </svg>
  ),
  Github: (props) => (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/>
    </svg>
  ),
  Mail: (props) => (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z"/>
    </svg>
  ),
  Phone: (props) => (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/>
    </svg>
  ),
};

const Footer = () => {
  const { t } = useTranslation('common');
  const [showCookieSettings, setShowCookieSettings] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const footerRef = useRef(null);

  useEffect(() => {
    const el = footerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsVisible(true);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -20px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const footerSections = [
    {
      title: t('footer.sections.about'),
      links: [
        { label: t('footer.sections.aboutUs'), href: '#' },
        { label: t('footer.sections.ourTeam'), href: '#' },
        { label: t('footer.sections.careers'), href: '#' },
        { label: t('footer.sections.blog'), href: '#' },
      ],
    },
    {
      title: t('footer.sections.features'),
      links: [
        { label: t('footer.sections.videoMeetings'), href: '#features' },
        { label: t('footer.sections.screenSharing'), href: '#features' },
        { label: t('footer.sections.liveChat'), href: '#features' },
        { label: t('footer.sections.howItWorks'), href: '#how-it-works' },
        { label: t('footer.sections.secureMeetings'), href: '#features' },
      ],
    },
    {
      title: t('footer.sections.resources'),
      links: [
        { label: t('footer.sections.helpCenter'), href: '#' },
        { label: t('footer.sections.userGuide'), href: '#' },
        { label: t('footer.sections.developerResources'), href: '#' },
        { label: t('footer.sections.faqs'), href: '#' },
      ],
    },
    {
      title: t('footer.sections.support'),
      links: [
        { label: t('footer.sections.contactUs'), href: '#' },
        { label: t('footer.sections.feedback'), href: '#' },
        { label: t('footer.privacy'), href: '/privacy' },
        { label: t('footer.terms'), href: '/terms' },
      ],
    },
  ];

  const socialLinks = [
    { icon: 'Facebook', url: 'https://facebook.com', label: 'Facebook' },
    { icon: 'Twitter', url: 'https://twitter.com', label: 'Twitter' },
    { icon: 'Linkedin', url: 'https://linkedin.com', label: 'LinkedIn' },
    { icon: 'Github', url: 'https://github.com', label: 'GitHub' },
  ];

  const contactInfo = [
    { icon: 'Mail', text: 'support@apnavideocall.com', href: 'mailto:support@apnavideocall.com' },
    { icon: 'Phone', text: '+1 (555) 123-4567', href: 'tel:+15551234567' },
  ];

  return (
    <footer ref={footerRef} className={`footer footer-reveal ${isVisible ? 'is-visible' : ''}`}>
      {/* Main Footer Content */}
      <div className="footer-main">
        <div className="footer-container">
          {/* Left Section: Brand and Contact */}
          <div className="footer-left-section">
            <div className="footer-brand">
              <img src="/apna-logo.svg" alt={t('appName')} className="footer-logo" onError={(e) => { e.target.style.display = 'none'; }} />
              <div className="footer-brand-info">
                <h3 className="footer-brand-name">{t('appName')}</h3>
                <p className="footer-tagline">{t('footer.tagline')}</p>
              </div>
            </div>

            {/* Contact Information */}
            <div className="footer-contact">
              <h4 className="footer-contact-title">{t('footer.getInTouch')}</h4>
              <div className="contact-links">
                {contactInfo.map((item, index) => {
                  const IconComponent = SocialIcons[item.icon];
                  return (
                    <a
                      key={index}
                      href={item.href}
                      className="contact-link"
                      target={item.href.startsWith('mailto:') || item.href.startsWith('tel:') ? '_self' : '_blank'}
                      rel="noopener noreferrer"
                    >
                      <IconComponent className="contact-icon" />
                      <span>{item.text}</span>
                    </a>
                  );
                })}
              </div>

              {/* Social Media Icons */}
              <div className="footer-social">
                <h4 className="footer-social-title">{t('footer.followUs')}</h4>
                <div className="social-icons">
                  {socialLinks.map((social, index) => {
                    const IconComponent = SocialIcons[social.icon];
                    return (
                      <a
                        key={index}
                        href={social.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="social-icon-link"
                        title={social.label}
                      >
                        <IconComponent className="social-icon" />
                      </a>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Right Section: Footer Links Columns */}
          <div className="footer-links-section">
            {footerSections.map((section, index) => (
              <div key={index} className="footer-column">
                <h4 className="footer-column-title">{section.title}</h4>
                <ul className="footer-links-list">
                  {section.links.map((link, linkIndex) => (
                    <li key={linkIndex}>
                      <a href={link.href} className="footer-link">
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="footer-bottom">
        <div className="footer-bottom-container">
          <div className="footer-copyright">
            <p>{t('footer.copyright')}</p>
          </div>

          <div className="footer-bottom-links">
            <a href="/terms" className="bottom-link">{t('footer.terms')}</a>
            <span className="link-separator">|</span>
            <a href="/privacy" className="bottom-link">{t('footer.privacy')}</a>
            <span className="link-separator">|</span>
            <button
              className="bottom-link cookie-settings-btn"
              onClick={() => setShowCookieSettings(!showCookieSettings)}
            >
              {t('footer.cookieSettings')}
            </button>
          </div>
        </div>
      </div>

      {/* Cookie Settings Modal */}
      {showCookieSettings && (
        <div className="cookie-settings-modal">
          <div className="cookie-modal-content">
            <h3>{t('footer.cookieModalTitle')}</h3>
            <p>{t('footer.cookieModalDesc')}</p>
            
            <div className="cookie-options">
              <label className="cookie-checkbox">
                <input type="checkbox" defaultChecked={true} disabled />
                <span>{t('footer.essentialCookies')}</span>
                <small>{t('footer.essentialCookiesDesc')}</small>
              </label>
              
              <label className="cookie-checkbox">
                <input type="checkbox" defaultChecked={true} />
                <span>{t('footer.analyticsCookies')}</span>
                <small>{t('footer.analyticsCookiesDesc')}</small>
              </label>
              
              <label className="cookie-checkbox">
                <input type="checkbox" defaultChecked={false} />
                <span>{t('footer.marketingCookies')}</span>
                <small>{t('footer.marketingCookiesDesc')}</small>
              </label>
            </div>

            <div className="cookie-modal-buttons">
              <button
                className="cookie-btn cookie-btn-cancel"
                onClick={() => setShowCookieSettings(false)}
              >
                {t('close')}
              </button>
              <button
                className="cookie-btn cookie-btn-accept"
                onClick={() => {
                  setShowCookieSettings(false);
                }}
              >
                {t('footer.savePreferences')}
              </button>
            </div>
          </div>
        </div>
      )}
    </footer>
  );
};

export default Footer;
