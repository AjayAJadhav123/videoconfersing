import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import '../styles/home.css';

const Home = () => {
  const [meetingCode, setMeetingCode] = useState('');
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showJoinDialog, setShowJoinDialog] = useState(false);
  const [isPrivate, setIsPrivate] = useState(false);
  const [password, setPassword] = useState('');
  const [joinPassword, setJoinPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  const navigate = useNavigate();
  const { user, logout, addToActivity, createMeeting, validateMeetingAccess } = useAuth();

  const handleCreateMeeting = async () => {
    setLoading(true);
    setError('');

    try {
      const result = await createMeeting(isPrivate, isPrivate ? password : null);
      
      if (result.success) {
        const newMeetingCode = result.meeting.meetingCode;
        addToActivity(newMeetingCode);
        navigate(`/meeting/${newMeetingCode}`);
      } else {
        setError(result.error || 'Failed to create meeting');
      }
    } catch (err) {
      setError('Failed to create meeting');
    } finally {
      setLoading(false);
    }
  };

  const handleJoinMeeting = async (e) => {
    e.preventDefault();
    
    if (!meetingCode.trim()) {
      setError('Please enter a meeting code');
      return;
    }

    setLoading(true);
    setError('');

    try {
      // Validate meeting code format
      const sanitizedCode = meetingCode.trim().toUpperCase();
      if (!/^[A-Z0-9]{4,20}$/.test(sanitizedCode)) {
        setError('Invalid meeting code format');
        setLoading(false);
        return;
      }

      // Validate access
      const result = await validateMeetingAccess(sanitizedCode, joinPassword || null);
      
      if (result.success) {
        addToActivity(sanitizedCode);
        navigate(`/meeting/${sanitizedCode}`);
      } else if (result.requiresPassword && !joinPassword) {
        // Show password input
        setError('This meeting requires a password');
        setShowJoinDialog(true);
      } else {
        setError(result.error || 'Failed to join meeting');
      }
    } catch (err) {
      setError('Failed to join meeting');
    } finally {
      setLoading(false);
    }
  };

  const openCreateDialog = () => {
    setShowCreateDialog(true);
    setIsPrivate(false);
    setPassword('');
    setError('');
  };

  const closeCreateDialog = () => {
    setShowCreateDialog(false);
    setIsPrivate(false);
    setPassword('');
    setError('');
  };

  const closeJoinDialog = () => {
    setShowJoinDialog(false);
    setJoinPassword('');
    setError('');
  };

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="home-container">
      <nav className="navbar">
        <div className="nav-brand">
          <img src="/apna-logo.png" alt="Apna Video Call" className="nav-logo" />
        </div>
        <div className="nav-menu">
          <button 
            className="nav-link"
            onClick={() => navigate('/home')}
          >
            Home
          </button>
          <button 
            className="nav-link"
            onClick={() => navigate('/history')}
          >
            History
          </button>
          <div className="user-menu">
            <span className="user-name">{user?.username}</span>
            <button className="btn btn-logout" onClick={handleLogout}>
              Logout
            </button>
          </div>
        </div>
      </nav>

      <div className="home-content">
        <div className="home-hero">
          <h1>Start Your Meeting</h1>
          <p>Create or join a meeting with a single click</p>
          
          <div className="meeting-options">
            <div className="option-card">
              <div className="option-icon">📹</div>
              <h3>New Meeting</h3>
              <p>Create a new meeting room instantly</p>
              <button 
                className="btn btn-primary"
                onClick={handleCreateMeeting}
              >
                Create Meeting
              </button>
            </div>

            <div className="option-card">
              <div className="option-icon">🔗</div>
              <h3>Join Meeting</h3>
              <p>Enter a meeting code to join</p>
              <form onSubmit={handleJoinMeeting} className="join-form">
                <input
                  type="text"
                  placeholder="Enter meeting code"
                  value={meetingCode}
                  onChange={(e) => setMeetingCode(e.target.value.toUpperCase())}
                  className="meeting-input"
                />
                <button 
                  type="submit" 
                  className="btn btn-secondary"
                  disabled={!meetingCode.trim()}
                >
                  Join
                </button>
              </form>
            </div>
          </div>
        </div>

        <div className="home-features">
          <h2>Features</h2>
          <div className="features-grid">
            <div className="feature-item">
              <span className="feature-emoji">🎥</span>
              <h4>HD Video</h4>
              <p>High-quality video streaming</p>
            </div>
            <div className="feature-item">
              <span className="feature-emoji">🎤</span>
              <h4>Clear Audio</h4>
              <p>Crystal clear audio communication</p>
            </div>
            <div className="feature-item">
              <span className="feature-emoji">💬</span>
              <h4>Live Chat</h4>
              <p>Real-time messaging during calls</p>
            </div>
            <div className="feature-item">
              <span className="feature-emoji">📱</span>
              <h4>Responsive</h4>
              <p>Works on all devices</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Home;
