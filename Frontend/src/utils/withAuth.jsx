import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

const withAuth = (Component) => {
  return function ProtectedRoute(props) {
    const { isAuthenticated, loading } = useAuth();
    const navigate = useNavigate();

    useEffect(() => {
      const currentPath = window.location.pathname;
      if (!loading && !isAuthenticated && currentPath !== '/' && currentPath !== '/auth' && currentPath !== '/authentication') {
        navigate('/authentication', { replace: true });
      }
    }, [isAuthenticated, loading, navigate]);

    if (loading) {
      return (
        <div className="loading">
          <div className="spinner"></div>
        </div>
      );
    }

    if (!isAuthenticated) {
      return null;
    }

    return <Component {...props} />;
  };
};

export default withAuth;
