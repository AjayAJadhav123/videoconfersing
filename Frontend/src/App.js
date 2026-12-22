import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import Landing from './pages/Landing';
import Authentication from './pages/authentication';
import Home from './pages/home';
import History from './pages/history';
import VideoMeet from './pages/VideoMeet';
import withAuth from './utils/withAuth';
import './App.css';

// Protected components
const ProtectedHome = withAuth(Home);
const ProtectedHistory = withAuth(History);
const ProtectedVideoMeet = withAuth(VideoMeet);

function App() {
  return (
    <Router>
      <AuthProvider>
        <div className="App">
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/auth" element={<Authentication />} />
            <Route path="/home" element={<ProtectedHome />} />
            <Route path="/history" element={<ProtectedHistory />} />
            <Route path="/meeting/:meetingId" element={<ProtectedVideoMeet />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </AuthProvider>
    </Router>
  );
}

export default App;
