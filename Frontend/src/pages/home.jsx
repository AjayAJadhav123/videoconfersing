import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import LanguageSelector from '../components/LanguageSelector';
import '../styles/home.css';

const Home = () => {
  const { t } = useTranslation(['home', 'common']);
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
        navigate(`/meeting/${newMeetingCode}`);
      } else {
        setError(result.error || t('home:errors.createFailed'));
      }
    } catch (err) {
      setError(t('home:errors.createFailed'));
    } finally {
      setLoading(false);
    }
  };

  const handleJoinMeeting = async (e) => {
    e.preventDefault();
    
    if (!meetingCode.trim()) {
      setError(t('home:errors.enterCode'));
      return;
    }

    setLoading(true);
    setError('');

    try {
      // Validate meeting code format
      const sanitizedCode = meetingCode.trim().toUpperCase();
      if (!/^[A-Z0-9]{4,20}$/.test(sanitizedCode)) {
        setError(t('home:errors.invalidCodeFormat'));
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
        setError(t('home:errors.requiresPassword'));
        setShowJoinDialog(true);
      } else {
        setError(result.error || t('home:errors.joinFailed'));
      }
    } catch (err) {
      setError(t('home:errors.joinFailed'));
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
    navigate('/');
    logout();
  };

  return (
    <div className="home-container">
      <nav className="navbar">
        <div className="nav-brand">
          <img src="/apna-logo.svg" alt={t('common:appName')} className="nav-logo" onError={(e) => { e.target.style.display = 'none'; }} />
        </div>
        <div className="nav-menu">
          <button 
            className="nav-link"
            onClick={() => navigate('/home')}
          >
            {t('common:home')}
          </button>
          <button 
            className="nav-link"
            onClick={() => navigate('/history')}
          >
            {t('common:history')}
          </button>
          <LanguageSelector variant="dark" compact />
          <div className="user-menu">
            <span className="user-name">{user?.username}</span>
            <button className="btn btn-logout" onClick={handleLogout}>
              {t('common:logout')}
            </button>
          </div>
        </div>
      </nav>

      <div className="home-content">
        <div className="home-hero">
          <h1>{t('home:title')}</h1>
          <p>{t('home:subtitle')}</p>
          
          <div className="meeting-options">
            <div className="option-card">
              <div className="option-icon">📹</div>
              <h3>{t('home:newMeetingTitle')}</h3>
              <p>{t('home:newMeetingDesc')}</p>
              <button 
                className="btn btn-primary"
                onClick={openCreateDialog}
              >
                {t('home:createMeetingBtn')}
              </button>
            </div>

            <div className="option-card">
              <div className="option-icon">🔗</div>
              <h3>{t('home:joinMeetingTitle')}</h3>
              <p>{t('home:joinMeetingDesc')}</p>
              <form onSubmit={handleJoinMeeting} className="join-form">
                <input
                  type="text"
                  placeholder={t('home:enterCodePlaceholder')}
                  value={meetingCode}
                  onChange={(e) => setMeetingCode(e.target.value.toUpperCase())}
                  className="meeting-input"
                />
                <button 
                  type="submit" 
                  className="btn btn-secondary"
                  disabled={!meetingCode.trim()}
                >
                  {t('home:joinBtn')}
                </button>
              </form>
              {error && !showCreateDialog && !showJoinDialog && (
                <div className="error-message" style={{ marginTop: '12px' }}>{error}</div>
              )}
            </div>
          </div>
        </div>

        <div className="home-features">
          <h2>{t('home:featuresHeading')}</h2>
          <div className="features-grid">
            <div className="feature-item">
              <span className="feature-emoji">🎥</span>
              <h4>{t('home:hdVideoTitle')}</h4>
              <p>{t('home:hdVideoDesc')}</p>
            </div>
            <div className="feature-item">
              <span className="feature-emoji">🎤</span>
              <h4>{t('home:clearAudioTitle')}</h4>
              <p>{t('home:clearAudioDesc')}</p>
            </div>
            <div className="feature-item">
              <span className="feature-emoji">💬</span>
              <h4>{t('home:liveChatTitle')}</h4>
              <p>{t('home:liveChatDesc')}</p>
            </div>
            <div className="feature-item">
              <span className="feature-emoji">📱</span>
              <h4>{t('home:responsiveTitle')}</h4>
              <p>{t('home:responsiveDesc')}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Create Meeting Dialog */}
      {showCreateDialog && (
        <div className="modal-overlay" onClick={closeCreateDialog}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{t('home:createModal.title')}</h2>
              <button className="modal-close" onClick={closeCreateDialog} aria-label={t('common:close')}>×</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={isPrivate}
                    onChange={(e) => setIsPrivate(e.target.checked)}
                  />
                  <span>{t('home:createModal.privateCheckbox')}</span>
                </label>
              </div>
              
              {isPrivate && (
                <div className="form-group">
                  <label htmlFor="password">{t('home:createModal.passwordLabel')}</label>
                  <input
                    id="password"
                    type="password"
                    placeholder={t('home:createModal.passwordPlaceholder')}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="form-input"
                    minLength={4}
                    maxLength={50}
                  />
                  <small className="form-hint">{t('home:createModal.hint')}</small>
                </div>
              )}
              
              {error && <div className="error-message">{error}</div>}
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={closeCreateDialog}>
                {t('common:cancel')}
              </button>
              <button 
                className="btn btn-primary" 
                onClick={handleCreateMeeting}
                disabled={loading || (isPrivate && (!password || password.length < 4))}
              >
                {loading ? t('home:createModal.creating') : t('home:createModal.confirm')}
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
              <h2>{t('home:joinModal.title')}</h2>
              <button className="modal-close" onClick={closeJoinDialog} aria-label={t('common:close')}>×</button>
            </div>
            <div className="modal-body">
              <p>{t('home:joinModal.description')}</p>
              <div className="form-group">
                <label htmlFor="joinPassword">{t('home:joinModal.passwordLabel')}</label>
                <input
                  id="joinPassword"
                  type="password"
                  placeholder={t('home:joinModal.passwordPlaceholder')}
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
                {t('common:cancel')}
              </button>
              <button 
                className="btn btn-primary" 
                onClick={handleJoinMeeting}
                disabled={loading || !joinPassword.trim()}
              >
                {loading ? t('home:joinModal.joining') : t('home:joinModal.confirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Home;
