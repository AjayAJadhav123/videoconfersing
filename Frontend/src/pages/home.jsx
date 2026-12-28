import { useState } from 'react';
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
          <img src="/apna-logo.svg" alt="Apna Video Call" className="nav-logo" onError={(e) => { e.target.style.display = 'none'; }} />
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
                onClick={openCreateDialog}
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

      {/* Create Meeting Dialog */}
      {showCreateDialog && (
        <div className="modal-overlay" onClick={closeCreateDialog}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Create New Meeting</h2>
              <button className="modal-close" onClick={closeCreateDialog}>×</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={isPrivate}
                    onChange={(e) => setIsPrivate(e.target.checked)}
                  />
                  <span>Private Meeting (Password Protected)</span>
                </label>
              </div>
              
              {isPrivate && (
                <div className="form-group">
                  <label htmlFor="password">Meeting Password</label>
                  <input
                    id="password"
                    type="password"
                    placeholder="Enter password (4-50 characters)"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="form-input"
                    minLength={4}
                    maxLength={50}
                  />
                  <small className="form-hint">Only people with the password can join</small>
                </div>
              )}
              
              {error && <div className="error-message">{error}</div>}
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={closeCreateDialog}>
                Cancel
              </button>
              <button 
                className="btn btn-primary" 
                onClick={handleCreateMeeting}
                disabled={loading || (isPrivate && (!password || password.length < 4))}
              >
                {loading ? 'Creating...' : 'Create Meeting'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Join Meeting with Password Dialog */}
      {showJoinDialog && (
        <div className="modal-overlay" onClick={closeJoinDialog}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Private Meeting</h2>
              <button className="modal-close" onClick={closeJoinDialog}>×</button>
            </div>
            <div className="modal-body">
              <p>This meeting is password protected</p>
              <div className="form-group">
                <label htmlFor="joinPassword">Enter Password</label>
                <input
                  id="joinPassword"
                  type="password"
                  placeholder="Meeting password"
                  value={joinPassword}
                  onChange={(e) => setJoinPassword(e.target.value)}
                  className="form-input"
                  onKeyPress={(e) => {
                    if (e.key === 'Enter' && joinPassword.trim()) {
                      handleJoinMeeting(e);
                    }
                  }}
                />
              </div>
              {error && <div className="error-message">{error}</div>}
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={closeJoinDialog}>
                Cancel
              </button>
              <button 
                className="btn btn-primary" 
                onClick={handleJoinMeeting}
                disabled={loading || !joinPassword.trim()}
              >
                {loading ? 'Joining...' : 'Join Meeting'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Home;
