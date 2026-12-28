import { createContext, useState, useContext, useEffect } from 'react';
import axios from 'axios';
import { API_ENDPOINTS } from '../environment';

const AuthContext = createContext(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    // Check for existing token in localStorage
    // NOTE: localStorage is vulnerable to XSS. In production, consider using httpOnly cookies
    const storedToken = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');
    
    if (storedToken && storedUser) {
      try {
        setToken(storedToken);
        setUser(JSON.parse(storedUser));
      } catch (err) {
        console.error('Error parsing stored user data:', err);
        localStorage.removeItem('token');
        localStorage.removeItem('user');
      }
    }
    setLoading(false);
  }, []);

  const login = async (username, password) => {
    try {
      setError(null);
      setLoading(true);
      
      const response = await axios.post(API_ENDPOINTS.LOGIN, {
        username,
        password,
      });

      if (response.data.token) {
        const userToken = response.data.token;
        const userData = { username };
        
        setToken(userToken);
        setUser(userData);
        
        // Store in localStorage
        localStorage.setItem('token', userToken);
        localStorage.setItem('user', JSON.stringify(userData));
        
        return { success: true };
      }
    } catch (err) {
      const errorMessage = err.response?.data?.message || 'Login failed. Please try again.';
      setError(errorMessage);
      return { success: false, error: errorMessage };
    } finally {
      setLoading(false);
    }
  };

  const register = async (name, username, password) => {
    try {
      setError(null);
      setLoading(true);
      
      const response = await axios.post(API_ENDPOINTS.REGISTER, {
        name,
        username,
        password,
      });

      if (response.status === 201) {
        return { success: true, message: 'Registration successful! Please login.' };
      }
    } catch (err) {
      const errorMessage = err.response?.data?.message || 'Registration failed. Please try again.';
      setError(errorMessage);
      return { success: false, error: errorMessage };
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    setUser(null);
    setToken(null);
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  };

  const addToActivity = async (meetingCode) => {
    try {
      if (!token) return;
      
      await axios.post(
        API_ENDPOINTS.ADD_TO_ACTIVITY,
        { meetingCode },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
    } catch (err) {
      console.error('Error adding to activity:', err);
    }
  };

  const createMeeting = async (isPrivate = false, password = null) => {
    try {
      if (!token) {
        return { success: false, error: 'Not authenticated' };
      }

      const response = await axios.post(
        API_ENDPOINTS.CREATE_MEETING,
        { isPrivate, password },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (response.data.success) {
        return { 
          success: true, 
          meeting: response.data.meeting 
        };
      }
    } catch (err) {
      const errorMessage = err.response?.data?.message || 'Failed to create meeting';
      return { success: false, error: errorMessage };
    }
  };

  const validateMeetingAccess = async (meetingCode, password = null) => {
    try {
      if (!token) {
        return { success: false, error: 'Not authenticated' };
      }

      const response = await axios.post(
        API_ENDPOINTS.VALIDATE_MEETING_ACCESS,
        { meetingCode, password },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (response.data.success) {
        return { 
          success: true, 
          meeting: response.data.meeting 
        };
      }
    } catch (err) {
      const errorMessage = err.response?.data?.message || 'Access validation failed';
      const requiresPassword = err.response?.data?.requiresPassword || false;
      return { 
        success: false, 
        error: errorMessage,
        requiresPassword 
      };
    }
  };

  const getMeetingInfo = async (meetingCode) => {
    try {
      if (!token) {
        return { success: false, error: 'Not authenticated' };
      }

      const response = await axios.get(
        `${API_ENDPOINTS.GET_MEETING_INFO}/${meetingCode}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (response.data.success) {
        return { 
          success: true, 
          meeting: response.data.meeting 
        };
      }
    } catch (err) {
      const errorMessage = err.response?.data?.message || 'Failed to get meeting info';
      return { success: false, error: errorMessage };
    }
  };

  const value = {
    user,
    token,
    loading,
    error,
    login,
    register,
    logout,
    addToActivity,
    createMeeting,
    validateMeetingAccess,
    getMeetingInfo,
    isAuthenticated: !!token,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
