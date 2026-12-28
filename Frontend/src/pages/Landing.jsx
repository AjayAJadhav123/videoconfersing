import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import '../styles/Landing.css';

const FEATURES = [
  {
    id: 'hd-video',
    title: 'HD Video Calls',
    description:
      'Crystal-clear WebRTC video and low-latency audio engineered for reliable face-to-face conversations across devices.',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <polygon points="23 7 16 12 23 17 23 7" />
        <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
      </svg>
    ),
  },
  {
    id: 'screen-share',
    title: 'Screen Sharing',
    description:
      'Present your entire screen, an application window, or a single browser tab smoothly with automatic camera restoration.',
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
    title: 'Live Chat',
    description:
      'Exchange real-time text messages inside any meeting room with instant delivery and persistent session history.',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    ),
  },
  {
    id: 'secure-meetings',
    title: 'Secure Meetings',
    description:
      'Protected with JWT authentication, bcrypt password hashing, optional private meeting passcodes, and rate-limited endpoints.',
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
    title: 'Create Meeting',
    description:
      'Start an instant public room or lock down a private session with a meeting passcode in one click.',
  },
  {
    step: '02',
    title: 'Share Link',
    description:
      'Copy your unique meeting code or URL and send it directly to teammates, classmates, or clients.',
  },
  {
    step: '03',
    title: 'Join Instantly',
    description:
      'Connect from desktop, tablet, or mobile browser with live video, audio, chat, and screen sharing.',
  },
];

const PREVIEW_PARTICIPANTS = [
  { id: 'p1', name: 'Aarav Sharma', initials: 'AS', speaking: true, muted: false, camOn: true, role: 'Host' },
  { id: 'p2', name: 'Priya Nair', initials: 'PN', speaking: false, muted: false, camOn: true, role: 'Design' },
  { id: 'p3', name: 'Rohan Verma', initials: 'RV', speaking: false, muted: true, camOn: true, role: 'Engineering' },
  { id: 'p4', name: 'Sneha Patel', initials: 'SP', speaking: false, muted: false, camOn: false, role: 'Product' },
];

const Landing = () => {
  const navigate = useNavigate();
  const { isAuthenticated, createMeeting } = useAuth();
  const [meetingCode, setMeetingCode] = useState('');
  const [isStarting, setIsStarting] = useState(false);

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/home');
    }
  }, [isAuthenticated, navigate]);

  useEffect(() => {
    const targets = document.querySelectorAll('.reveal-on-scroll');
    if (typeof IntersectionObserver === 'undefined') {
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
      <div className="landing-bg-mesh" aria-hidden="true" />
      <Navbar />

      <main className="landing-main">
        {/* Hero Section */}
        <section className="hero-section">
          <div className="hero-grid">
            <div className="hero-copy">
              <div className="hero-pill">
                <span className="hero-pill-dot" />
                <span>Real-time WebRTC Video Collaboration</span>
              </div>

              <h1 className="hero-title">
                Connect. Collaborate. <span className="hero-title-accent">Communicate.</span>
              </h1>

              <p className="hero-description">
                Apna Video Call brings HD video meetings, seamless screen sharing, live room chat,
                and private meeting controls together in one fast, browser-native workspace.
              </p>

              <div className="hero-actions">
                <button
                  type="button"
                  className="cta-primary"
                  onClick={handleStartMeeting}
                  disabled={isStarting}
                >
                  {isStarting ? 'Starting...' : 'Start Meeting'}
                </button>

                <form className="join-inline-form" onSubmit={handleJoinMeeting}>
                  <input
                    type="text"
                    className="join-code-input"
                    placeholder="Enter meeting code"
                    aria-label="Meeting code"
                    value={meetingCode}
                    onChange={(e) => setMeetingCode(e.target.value)}
                    maxLength={20}
                  />
                  <button type="submit" className="cta-secondary">
                    Join Meeting
                  </button>
                </form>
              </div>

              <div className="hero-highlights">
                <span>HD Video &amp; Audio</span>
                <span className="highlight-sep" aria-hidden="true" />
                <span>Instant Screen Share</span>
                <span className="highlight-sep" aria-hidden="true" />
                <span>JWT &amp; Passcode Security</span>
              </div>
            </div>

            {/* Animated Video Meeting Preview */}
            <div className="hero-preview-wrap" aria-label="Interactive meeting preview">
              <div className="preview-window">
                <div className="preview-topbar">
                  <div className="preview-dots" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </div>
                  <div className="preview-room-pill">
                    <span className="live-indicator" />
                    <span>Apna Meeting Room</span>
                  </div>
                  <span className="preview-lock-badge">Encrypted</span>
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
                          <span>{participant.name}</span>
                          <small>{participant.role}</small>
                        </div>
                        <div className="preview-tile-icons">
                          <span
                            className={`mini-status-badge ${participant.muted ? 'is-off' : 'is-on'}`}
                            title={participant.muted ? 'Microphone muted' : 'Microphone active'}
                          >
                            {participant.muted ? 'Muted' : 'Mic'}
                          </span>
                          <span
                            className={`mini-status-badge ${participant.camOn ? 'is-on' : 'is-off'}`}
                            title={participant.camOn ? 'Camera on' : 'Camera off'}
                          >
                            {participant.camOn ? 'Cam' : 'Off'}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="preview-controls-bar" aria-hidden="true">
                  <span className="preview-ctrl-btn">Mic</span>
                  <span className="preview-ctrl-btn">Camera</span>
                  <span className="preview-ctrl-btn is-accent">Share Screen</span>
                  <span className="preview-ctrl-btn">Chat</span>
                  <span className="preview-ctrl-btn is-danger">Leave</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="saas-section reveal-on-scroll">
          <div className="section-header">
            <span className="section-eyebrow">Built for Modern Teams</span>
            <h2 className="section-title">Everything you need for clear remote collaboration</h2>
            <p className="section-subtitle">
              Designed for speed, stability, and security across desktop, tablet, and mobile browsers.
            </p>
          </div>

          <div className="features-grid">
            {FEATURES.map((feature) => (
              <article key={feature.id} className="feature-card">
                <div className="feature-icon-box">{feature.icon}</div>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
              </article>
            ))}
          </div>
        </section>

        {/* How It Works Section */}
        <section id="how-it-works" className="saas-section reveal-on-scroll">
          <div className="section-header">
            <span className="section-eyebrow">How It Works</span>
            <h2 className="section-title">From link to live video in three simple steps</h2>
          </div>

          <div className="steps-grid">
            {STEPS.map((item) => (
              <div key={item.step} className="step-card">
                <span className="step-number">{item.step}</span>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Final CTA Section */}
        <section className="cta-banner-section reveal-on-scroll">
          <div className="cta-banner-card">
            <div className="cta-banner-copy">
              <h2>Ready to host your next meeting?</h2>
              <p>
                Sign in to launch a secure room, invite participants in seconds, and collaborate without friction.
              </p>
            </div>
            <div className="cta-banner-actions">
              <button
                type="button"
                className="cta-primary"
                onClick={handleStartMeeting}
              >
                Start Meeting
              </button>
              <button
                type="button"
                className="cta-outline"
                onClick={() => navigate('/authentication')}
              >
                Login / Sign Up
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
