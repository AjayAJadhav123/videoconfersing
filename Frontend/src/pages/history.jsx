import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import axios from 'axios';
import { API_ENDPOINTS } from '../environment';
import { SUPPORTED_LANGUAGES, normalizeLanguageCode } from '../i18n';
import LoadingSpinner from '../components/LoadingSpinner';
import LanguageSelector from '../components/LanguageSelector';
import '../styles/history.css';

const History = () => {
  const { t, i18n } = useTranslation(['history', 'common', 'errors']);
  const [meetings, setMeetings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorKey, setErrorKey] = useState('');
  const navigate = useNavigate();
  const { user, logout, token } = useAuth();

  const activeLocale = (
    SUPPORTED_LANGUAGES.find((l) => l.code === normalizeLanguageCode(i18n.resolvedLanguage || i18n.language))
      ?.locale || 'en-US'
  );

  useEffect(() => {
    if (!token) {
      navigate('/auth');
      return;
    }
    fetchMeetingHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchMeetingHistory = async () => {
    try {
      setLoading(true);
      setErrorKey('');
      
      const response = await axios.get(API_ENDPOINTS.GET_ALL_ACTIVITY, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      
      if (response.data && Array.isArray(response.data)) {
        setMeetings(response.data);
      } else {
        setMeetings([]);
      }
    } catch (err) {
      console.error('Error fetching history:', err);
      
      if (err.response?.status === 401) {
        setErrorKey('errors:sessionExpired');
        setTimeout(() => {
          logout();
          navigate('/auth');
        }, 2000);
      } else {
        setErrorKey('errors:historyLoadFailed');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    navigate('/');
    logout();
  };

  const handleRejoinMeeting = (meetingCode) => {
    if (meetingCode) {
      navigate(`/meeting/${meetingCode}`);
    }
  };

  const formatDate = (dateString) => {
    try {
      return new Date(dateString).toLocaleString(activeLocale);
    } catch {
      return t('history:recentMeeting');
    }
  };

  return (
    <div className="history-container">
      <nav className="navbar">
        <div className="nav-brand">
          <img 
            src="/apna-logo.svg" 
            alt={t('common:appName')}
            className="nav-logo" 
            onError={(e) => { e.target.style.display = 'none'; }}
          />
        </div>
        <div className="nav-menu">
          <button 
            className="nav-link"
            onClick={() => navigate('/home')}
          >
            {t('common:home')}
          </button>
          <button 
            className="nav-link active"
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

      <div className="history-content">
        <div className="history-header">
          <h1>{t('history:title')}</h1>
          <p>{t('history:subtitle')}</p>
        </div>

        {loading ? (
          <LoadingSpinner message={t('history:loading')} />
        ) : errorKey ? (
          <div className="error-container">
            <p className="error-message">⚠️ {t(errorKey)}</p>
            <button className="btn btn-primary" onClick={fetchMeetingHistory}>
              {t('common:tryAgain')}
            </button>
          </div>
        ) : meetings.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📋</div>
            <h3>{t('history:emptyTitle')}</h3>
            <p>{t('history:emptyDesc')}</p>
            <button 
              className="btn btn-primary"
              onClick={() => navigate('/home')}
            >
              {t('history:startMeeting')}
            </button>
          </div>
        ) : (
          <div className="meetings-list">
            {meetings.map((meeting, index) => (
              <div key={meeting._id || index} className="meeting-card">
                <div className="meeting-info">
                  <div className="meeting-icon">🎥</div>
                  <div className="meeting-details">
                    <h3>{t('history:meetingNumber', { code: meeting.meetingCode || t('history:unknownCode') })}</h3>
                    <p className="meeting-date">
                      📅 {formatDate(meeting.date)}
                    </p>
                    {meeting.duration && (
                      <p className="meeting-duration">
                        ⏱️ {t('history:durationLabel', { duration: meeting.duration })}
                      </p>
                    )}
                  </div>
                </div>
                <button 
                  className="btn btn-secondary"
                  onClick={() => handleRejoinMeeting(meeting.meetingCode)}
                  disabled={!meeting.meetingCode}
                >
                  {t('history:rejoin')}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default History;
