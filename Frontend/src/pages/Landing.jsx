import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import '../styles/Landing.css';

const Landing = () => {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    // Redirect to home if already authenticated
    if (isAuthenticated) {
      navigate('/home');
    }
  }, [isAuthenticated, navigate]);

  return (
    <div className="landing-container">
      <nav className="landing-navbar">
        <div className="landing-brand">
          <img src="/apna-logo.png" alt="Apna Video Call" className="brand-logo-img" />
        </div>
        <div className="landing-nav-links">
          <button className="nav-link-btn" onClick={() => navigate('/meeting/guest')}>
            Join as Guest
          </button>
          <button className="nav-link-btn" onClick={() => navigate('/auth')}>
            Register
          </button>
          <button className="nav-link-btn login-btn" onClick={() => navigate('/auth')}>
            Login
          </button>
        </div>
      </nav>

      <div className="landing-content">
        <div className="landing-hero">
          <div className="hero-badge">
            ✨ Your Personal Video Platform
          </div>
          <h1 className="landing-title">
            Connect with your <span className="highlight-purple">loved Ones</span> anytime, anywhere
          </h1>
          <p className="landing-subtitle">
            Experience seamless video calling with crystal clear quality. 
            Stay connected with friends, family, and colleagues effortlessly.
          </p>
          
          <div className="cta-buttons">
            <button 
              className="btn btn-get-started"
              onClick={() => navigate('/auth')}
            >
              Get Started Free
            </button>
            <button 
              className="btn btn-secondary"
              onClick={() => navigate('/meeting/guest')}
            >
              Join as Guest
            </button>
          </div>

          <div className="features-list">
            <div className="feature-item">
              <span className="feature-icon">✓</span>
              <span>HD Video Quality</span>
            </div>
            <div className="feature-item">
              <span className="feature-icon">✓</span>
              <span>Screen Sharing</span>
            </div>
            <div className="feature-item">
              <span className="feature-icon">✓</span>
              <span>Secure & Private</span>
            </div>
          </div>
        </div>

        <div className="landing-image">
          <div className="image-wrapper">
            <img src="/mobile.png" alt="Video conferencing illustration" className="hero-image" />
            <div className="floating-card card-1">
              <div className="card-icon">🎥</div>
              <div className="card-text">HD Video Call</div>
            </div>
            <div className="floating-card card-2">
              <div className="card-icon">🔒</div>
              <div className="card-text">Secure Connection</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Landing;
