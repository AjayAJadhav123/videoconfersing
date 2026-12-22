import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import axios from 'axios';
import { API_ENDPOINTS } from '../environment';
import '../styles/history.css';

const History = () => {
  const [meetings, setMeetings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const { user, logout, token } = useAuth();

  useEffect(() => {
    fetchMeetingHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchMeetingHistory = async () => {
    try {
      setLoading(true);
      const response = await axios.get(API_ENDPOINTS.GET_ALL_ACTIVITY, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      setMeetings(response.data || []);
    } catch (err) {
      console.error('Error fetching history:', err);
      setError('Failed to load meeting history');
      // Set some dummy data for demonstration
      setMeetings([]);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const handleRejoinMeeting = (meetingCode) => {
    navigate(`/meeting/${meetingCode}`);
  };

  return (
    <div className="history-container">
      <nav className="navbar">
        <div className="nav-brand">
          <img src="/logo3.png" alt="Logo" className="nav-logo" />
          <span>Video Conference</span>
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
          <div className="loading-container">
            <div className="spinner"></div>
            <p>Loading history...</p>
          </div>
        ) : error ? (
          <div className="error-container">
            <p className="error-message">{error}</p>
          </div>
        ) : meetings.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📋</div>
            <h3>No meeting history yet</h3>
            <p>Your meeting history will appear here</p>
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
              <div key={index} className="meeting-card">
                <div className="meeting-info">
                  <div className="meeting-icon">🎥</div>
                  <div className="meeting-details">
                    <h3>Meeting #{meeting.meetingCode || meeting.id}</h3>
                    <p className="meeting-date">
                      {meeting.date 
                        ? new Date(meeting.date).toLocaleString() 
                        : 'Recent meeting'}
                    </p>
                    <p className="meeting-participants">
                      {meeting.participants || 'Multiple'} participants
                    </p>
                  </div>
                </div>
                <button 
                  className="btn btn-secondary"
                  onClick={() => handleRejoinMeeting(meeting.meetingCode || meeting.id)}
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
