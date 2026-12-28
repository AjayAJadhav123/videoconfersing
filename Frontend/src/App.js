import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import Landing from './pages/Landing';
import Authentication from './pages/authentication';
import Home from './pages/home';
import History from './pages/history';
import VideoMeet from './pages/VideoMeet';
import FloatingChatbot from './components/FloatingChatbot';
import withAuth from './utils/withAuth';
import './App.css';

// Protected components
const ProtectedHome = withAuth(Home);
const ProtectedHistory = withAuth(History);
const ProtectedVideoMeet = withAuth(VideoMeet);

// Component to conditionally render chatbot based on route
function AppContent() {
  // Show chatbot on all pages
  const showChatbot = true;
  
  return (
    <div className="App">
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/auth" element={<Authentication />} />
        <Route path="/authentication" element={<Authentication />} />
        <Route path="/home" element={<ProtectedHome />} />
        <Route path="/history" element={<ProtectedHistory />} />
        <Route path="/meeting/:meetingId" element={<ProtectedVideoMeet />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      
      {/* Floating AI Chatbot - Available on all pages */}
      {showChatbot && <FloatingChatbot />}
    </div>
  );
}

function App() {
  return (
    <Router>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </Router>
  );
}

export default App;
