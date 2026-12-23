import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import axios from 'axios';
import { API_ENDPOINTS } from '../environment';
import LoadingSpinner from '../components/LoadingSpinner';
import '../styles/history.css';

const History = () => {
  const [meetings, setMeetings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const { user, logout, token } = useAuth();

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
      setError('');
      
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
        setError('Session expired. Please login again.');
        setTimeout(() => {
          logout();
          navigate('/auth');
        }, 2000);
      } else {
        setError('Failed to load meeting history. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const handleRejoinMeeting = (meetingCode) => {
    if (meetingCode) {
      navigate(`/meeting/${meetingCode}`);
    }
  };

  const formatDate = (dateString) => {
    try {
      return new Date(dateString).toLocaleString();
    } catch {
      return 'Recent meeting';
    }
  };

  return (
    <div className="history-container">
      <nav className="navbar">
        <div className="nav-brand">
          <img 
            src="/apna-logo.png" 
            alt="Apna Video Call" 
            className="nav-logo" 
            onError={(e) => { e.target.style.display = 'none'; }}
          />
        </div>
        <div className="nav-menu">
          <button 
            className="nav-link"
            onClick={() => navigate('/home')}
          >
            Home
          </button>
          <button 
            className="nav-link active"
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

      <div className="history-content">
        <div className="history-header">
          <h1>Meeting History</h1>
          <p>View your past meetings and rejoin them</p>
        </div>

        {loading ? (
          <LoadingSpinner message="Loading your meeting history..." />
        ) : error ? (
          <div className="error-container">
            <p className="error-message">⚠️ {error}</p>
            <button className="btn btn-primary" onClick={fetchMeetingHistory}>
              Try Again
            </button>
          </div>
        ) : meetings.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📋</div>
            <h3>No meeting history yet</h3>
            <p>Your meeting history will appear here after you join or create meetings</p>
            <button 
              className="btn btn-primary"
              onClick={() => navigate('/home')}
            >
              Start a Meeting
            </button>
          </div>
        ) : (
          <div className="meetings-list">
            {meetings.map((meeting, index) => (
              <div key={meeting._id || index} className="meeting-card">
                <div className="meeting-info">
                  <div className="meeting-icon">🎥</div>
                  <div className="meeting-details">
                    <h3>Meeting #{meeting.meetingCode || 'Unknown'}</h3>
                    <p className="meeting-date">
                      📅 {formatDate(meeting.date)}
                    </p>
                    {meeting.duration && (
                      <p className="meeting-duration">
                        ⏱️ Duration: {meeting.duration}
                      </p>
                    )}
                  </div>
                </div>
                <button 
                  className="btn btn-secondary"
                  onClick={() => handleRejoinMeeting(meeting.meetingCode)}
                  disabled={!meeting.meetingCode}
                >
                  Rejoin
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
