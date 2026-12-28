import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import '../styles/Landing.css';

const FEATURES = [
  {
    id: 'hd-video',
    titleKey: 'features.hdVideoTitle',
    descKey: 'features.hdVideoDesc',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <polygon points="23 7 16 12 23 17 23 7" />
        <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
      </svg>
    ),
  },
  {
    id: 'screen-share',
    titleKey: 'features.screenShareTitle',
    descKey: 'features.screenShareDesc',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
        <line x1="8" y1="21" x2="16" y2="21" />
        <line x1="12" y1="17" x2="12" y2="21" />
        <polyline points="9 10 12 7 15 10" />
        <line x1="12" y1="7" x2="12" y2="14" />
      </svg>
    ),
  },
  {
    id: 'live-chat',
    titleKey: 'features.liveChatTitle',
    descKey: 'features.liveChatDesc',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    ),
  },
  {
    id: 'secure-meetings',
    titleKey: 'features.secureMeetingsTitle',
    descKey: 'features.secureMeetingsDesc',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
      </svg>
    ),
  },
];

const STEPS = [
  {
    step: '01',
    titleKey: 'howItWorks.step1Title',
    descKey: 'howItWorks.step1Desc',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="5" width="14" height="14" rx="2" />
        <polygon points="16 10 22 6.5 22 17.5 16 14" />
        <line x1="9" y1="9" x2="9" y2="15" />
        <line x1="6" y1="12" x2="12" y2="12" />
      </svg>
    ),
  },
  {
    step: '02',
    titleKey: 'howItWorks.step2Title',
    descKey: 'howItWorks.step2Desc',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
        <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
      </svg>
    ),
  },
  {
    step: '03',
    titleKey: 'howItWorks.step3Title',
    descKey: 'howItWorks.step3Desc',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" />
      </svg>
    ),
  },
];

const PREVIEW_PARTICIPANTS = [
  { id: 'p1', nameKey: 'preview.participants.p1Name', roleKey: 'preview.participants.p1Role', initials: 'AS', speaking: true, muted: false, camOn: true },
  { id: 'p2', nameKey: 'preview.participants.p2Name', roleKey: 'preview.participants.p2Role', initials: 'PN', speaking: false, muted: false, camOn: true },
  { id: 'p3', nameKey: 'preview.participants.p3Name', roleKey: 'preview.participants.p3Role', initials: 'RV', speaking: false, muted: true, camOn: true },
  { id: 'p4', nameKey: 'preview.participants.p4Name', roleKey: 'preview.participants.p4Role', initials: 'SP', speaking: false, muted: false, camOn: false },
];

const Landing = () => {
  const navigate = useNavigate();
  const { t } = useTranslation('landing');
  const { isAuthenticated, createMeeting } = useAuth();
  const [meetingCode, setMeetingCode] = useState('');
  const [isStarting, setIsStarting] = useState(false);
  const heroRef = useRef(null);

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/home');
    }
  }, [isAuthenticated, navigate]);

  useEffect(() => {
    const targets = document.querySelectorAll('.reveal-on-scroll');
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || typeof IntersectionObserver === 'undefined') {
      targets.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );

    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  // Gentle GPU pointer parallax in Hero section via CSS custom properties (zero React re-renders)
  useEffect(() => {
    const heroEl = heroRef.current;
    if (!heroEl || typeof window === 'undefined' || !window.matchMedia) return;

    const pointerOk = window.matchMedia('(pointer: fine) and (prefers-reduced-motion: no-preference)');
    let rafId = null;
    let targetX = 0;
    let targetY = 0;

    const flush = () => {
      rafId = null;
      heroEl.style.setProperty('--mx', targetX.toFixed(3));
      heroEl.style.setProperty('--my', targetY.toFixed(3));
    };

    const handleMove = (e) => {
      if (!pointerOk.matches) return;
      const rect = heroEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      targetX = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width - 0.5) * 2));
      targetY = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height - 0.5) * 2));
      if (!rafId) rafId = window.requestAnimationFrame(flush);
    };

    const handleLeave = () => {
      targetX = 0;
      targetY = 0;
      if (!rafId) rafId = window.requestAnimationFrame(flush);
    };

    const handleMediaChange = () => {
      if (!pointerOk.matches) {
        targetX = 0;
        targetY = 0;
        if (!rafId) rafId = window.requestAnimationFrame(flush);
      }
    };

    heroEl.addEventListener('mousemove', handleMove, { passive: true });
    heroEl.addEventListener('mouseleave', handleLeave, { passive: true });
    pointerOk.addEventListener?.('change', handleMediaChange);
    return () => {
      heroEl.removeEventListener('mousemove', handleMove);
      heroEl.removeEventListener('mouseleave', handleLeave);
      pointerOk.removeEventListener?.('change', handleMediaChange);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const handleStartMeeting = async () => {
    if (!isAuthenticated) {
      navigate('/authentication');
      return;
    }
    if (isStarting) return;
    setIsStarting(true);
    try {
      const result = await createMeeting(false, null);
      if (result?.success && result.meeting?.meetingCode) {
        navigate(`/meeting/${result.meeting.meetingCode}`);
      } else {
        navigate('/home');
      }
    } finally {
      setIsStarting(false);
    }
  };

  const handleJoinMeeting = (e) => {
    if (e) e.preventDefault();
    const cleaned = meetingCode.trim().toUpperCase();
    if (!isAuthenticated) {
      navigate('/authentication');
      return;
    }
    if (cleaned) {
      navigate(`/meeting/${cleaned}`);
    } else {
      navigate('/home');
    }
  };

  return (
    <div className="landing-page">
      <div className="landing-bg-mesh" aria-hidden="true">
        <span className="bg-orb bg-orb-1" />
        <span className="bg-orb bg-orb-2" />
        <span className="bg-orb bg-orb-3" />
        <span className="bg-grid-glow" />
      </div>
      <Navbar />

      <main className="landing-main">
        {/* Hero Section */}
        <section className="hero-section" ref={heroRef}>
          <div className="hero-grid">
            <div className="hero-copy">
              <div className="hero-pill">
                <span className="hero-pill-dot" />
                <span>{t('heroPill')}</span>
              </div>

              <h1 className="hero-title">
                {t('heroTitleLine')} <span className="hero-title-accent">{t('heroTitleAccent')}</span>
              </h1>

              <p className="hero-description">
                {t('heroDescription')}
              </p>

              <div className="hero-actions">
                <button
                  type="button"
                  className="cta-primary"
                  onClick={handleStartMeeting}
                  disabled={isStarting}
                >
                  {isStarting ? t('starting') : t('startMeeting')}
                </button>

                <form className="join-inline-form" onSubmit={handleJoinMeeting}>
                  <input
                    type="text"
                    className="join-code-input"
                    placeholder={t('meetingCodePlaceholder')}
                    aria-label={t('meetingCodeAria')}
                    value={meetingCode}
                    onChange={(e) => setMeetingCode(e.target.value)}
                    maxLength={20}
                  />
                  <button type="submit" className="cta-secondary">
                    {t('joinMeeting')}
                  </button>
                </form>
              </div>

              <div className="hero-highlights">
                <span>{t('highlights.hdVideoAudio')}</span>
                <span className="highlight-sep" aria-hidden="true" />
                <span>{t('highlights.instantScreenShare')}</span>
                <span className="highlight-sep" aria-hidden="true" />
                <span>{t('highlights.security')}</span>
              </div>
            </div>

            {/* Animated Video Meeting Preview */}
            <div className="hero-preview-wrap" aria-label={t('preview.ariaLabel')}>
              <div className="hero-preview-parallax">
                <div className="preview-window">
                <div className="preview-topbar">
                  <div className="preview-dots" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </div>
                  <div className="preview-room-pill">
                    <span className="live-indicator" />
                    <span>{t('preview.roomTitle')}</span>
                  </div>
                  <span className="preview-lock-badge">{t('preview.encrypted')}</span>
                </div>

                <div className="preview-participants-grid">
                  {PREVIEW_PARTICIPANTS.map((participant, idx) => (
                    <div
                      key={participant.id}
                      className={`preview-tile ${participant.speaking ? 'is-speaking' : ''} float-card-${idx + 1}`}
                    >
                      <div className="preview-tile-avatar">
                        <span>{participant.initials}</span>
                        {participant.speaking && (
                          <div className="speaking-waves" aria-hidden="true">
                            <span />
                            <span />
                            <span />
                          </div>
                        )}
                      </div>

                      <div className="preview-tile-footer">
                        <div className="preview-tile-name">
                          <span>{t(participant.nameKey)}</span>
                          <small>{t(participant.roleKey)}</small>
                        </div>
                        <div className="preview-tile-icons">
                          <span
                            className={`mini-status-badge ${participant.muted ? 'is-off' : 'is-on'}`}
                            title={participant.muted ? t('preview.micMutedTitle') : t('preview.micActiveTitle')}
                          >
                            {participant.muted ? t('preview.muted') : t('preview.mic')}
                          </span>
                          <span
                            className={`mini-status-badge ${participant.camOn ? 'is-on' : 'is-off'}`}
                            title={participant.camOn ? t('preview.camOnTitle') : t('preview.camOffTitle')}
                          >
                            {participant.camOn ? t('preview.cam') : t('preview.off')}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="preview-controls-bar" aria-hidden="true">
                  <span className="preview-ctrl-btn">{t('preview.ctrlMic')}</span>
                  <span className="preview-ctrl-btn">{t('preview.ctrlCamera')}</span>
                  <span className="preview-ctrl-btn is-accent">{t('preview.ctrlShare')}</span>
                  <span className="preview-ctrl-btn">{t('preview.ctrlChat')}</span>
                  <span className="preview-ctrl-btn is-danger">{t('preview.ctrlLeave')}</span>
                </div>
              </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="saas-section reveal-on-scroll">
          <div className="section-header">
            <span className="section-eyebrow">{t('features.eyebrow')}</span>
            <h2 className="section-title">{t('features.title')}</h2>
            <p className="section-subtitle">
              {t('features.subtitle')}
            </p>
          </div>

          <div className="features-grid">
            {FEATURES.map((feature, index) => (
              <article
                key={feature.id}
                className="feature-card"
                style={{ '--card-index': index }}
              >
                <div className="feature-icon-box">{feature.icon}</div>
                <h3>{t(feature.titleKey)}</h3>
                <p>{t(feature.descKey)}</p>
              </article>
            ))}
          </div>
        </section>

        {/* How It Works Section */}
        <section id="how-it-works" className="saas-section reveal-on-scroll">
          <div className="section-header">
            <span className="section-eyebrow">{t('howItWorks.eyebrow')}</span>
            <h2 className="section-title">{t('howItWorks.title')}</h2>
          </div>

          <div className="steps-grid">
            <div className="steps-track" aria-hidden="true">
              <span className="steps-track-fill" />
            </div>
            {STEPS.map((item, index) => (
              <div
                key={item.step}
                className="step-card"
                style={{ '--step-index': index }}
              >
                <div className="step-card-top">
                  <span className="step-number">{item.step}</span>
                  <span className="step-icon-ring" aria-hidden="true">{item.icon}</span>
                </div>
                <h3>{t(item.titleKey)}</h3>
                <p>{t(item.descKey)}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Final CTA Section */}
        <section className="cta-banner-section reveal-on-scroll">
          <div className="cta-banner-card">
            <div className="cta-banner-copy">
              <h2>{t('ctaBanner.title')}</h2>
              <p>{t('ctaBanner.description')}</p>
            </div>
            <div className="cta-banner-actions">
              <button
                type="button"
                className="cta-primary"
                onClick={handleStartMeeting}
              >
                {t('ctaBanner.startMeeting')}
              </button>
              <button
                type="button"
                className="cta-outline"
                onClick={() => navigate('/authentication')}
              >
                {t('ctaBanner.loginSignUp')}
              </button>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
};

export default Landing;
