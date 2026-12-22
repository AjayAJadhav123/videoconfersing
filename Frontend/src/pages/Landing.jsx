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
      <div className="landing-content">
        <div className="landing-hero">
          <div className="logo-container">
            <img src="/logo3.png" alt="Logo" className="landing-logo" />
          </div>
          <h1 className="landing-title">Welcome to Video Conference</h1>
          <p className="landing-subtitle">
            Connect with people around the world with high-quality video calls
          </p>
          
          <div className="landing-features">
            <div className="feature">
              <span className="feature-icon">🎥</span>
              <h3>HD Video Calls</h3>
              <p>Crystal clear video quality</p>
            </div>
            <div className="feature">
              <span className="feature-icon">💬</span>
              <h3>Real-time Chat</h3>
              <p>Message during calls</p>
            </div>
            <div className="feature">
              <span className="feature-icon">🔒</span>
              <h3>Secure & Private</h3>
              <p>End-to-end encrypted</p>
            </div>
          </div>

          <div className="landing-actions">
            <button 
              className="btn btn-primary"
              onClick={() => navigate('/auth')}
            >
              Get Started
            </button>
            <button 
              className="btn btn-secondary"
              onClick={() => navigate('/auth')}
            >
              Sign In
            </button>
          </div>
        </div>

        <div className="landing-image">
          <img src="/mobile.png" alt="Video conferencing" className="hero-image" />
        </div>
      </div>

      <footer className="landing-footer">
        <p>&copy; 2024 Video Conference. All rights reserved.</p>
      </footer>
    </div>
  );
};

export default Landing;
