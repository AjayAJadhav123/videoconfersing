# Video Conferencing Application

A full-stack video conferencing application built with React.js, Node.js, Express, MongoDB, Socket.IO, and WebRTC.

## 🚀 Features

- 👤 User Authentication (Registration & Login)
- 🎥 Real-time Video Calls with WebRTC
- 🎤 Audio/Video Controls (Mute/Unmute, Camera On/Off)
- 🖥️ Screen Sharing
- 💬 Real-time Chat during Calls
- 📱 Responsive Design (Mobile, Tablet, Desktop)
- 🔔 Join/Leave Notifications
- 📊 Meeting History
- 🔒 Secure Authentication

## 📁 Project Structure

```
VIDEOCONFERSING/
├── Backend/              # Node.js/Express Server
│   ├── src/
│   │   ├── controllers/  # Business logic
│   │   ├── models/       # Database models
│   │   ├── routes/       # API routes
│   │   └── app.js        # Server entry point
│   └── package.json
│
├── Frontend/             # React Application
│   ├── src/
│   │   ├── pages/        # React pages
│   │   ├── contexts/     # Context API
│   │   ├── utils/        # Utilities
│   │   └── styles/       # CSS files
│   └── package.json
│
└── Documentation/
    ├── SETUP_GUIDE.md        # Complete setup instructions
    ├── QUICK_START.md        # Quick start guide
    ├── TESTING_REPORT.md     # Testing documentation
    └── CRITICAL_FIXES.md     # Known issues and fixes
```

## 🛠️ Tech Stack

### Frontend
- React.js 18
- React Router v6
- Socket.IO Client
- Simple Peer (WebRTC)
- Axios
- CSS Modules

### Backend
- Node.js
- Express.js
- MongoDB + Mongoose
- Socket.IO
- bcrypt
- CORS

## 📋 Prerequisites

- Node.js (v14 or higher)
- npm or yarn
- MongoDB Atlas account OR local MongoDB
- Modern web browser with WebRTC support

## ⚙️ Installation

### 1. Clone the Repository

```bash
git clone https://github.com/AjayAJadhav123/videoconfersing.git
cd videoconfersing
```

### 2. Backend Setup

```bash
cd Backend
npm install
```

Create `.env` file in Backend folder:
```env
PORT=8080
MONGODB_URI=your_mongodb_connection_string
```

Start backend server:
```bash
npm run dev
```

Backend will run on **http://localhost:8080**

### 3. Frontend Setup

```bash
cd Frontend
npm install
```

Create `.env` file in Frontend folder:
```env
REACT_APP_BACKEND_URL=http://localhost:8080
```

Start frontend server:
```bash
npm start
```

Frontend will run on **http://localhost:3000**

## 🚀 Quick Start

1. **Start Backend**: `cd Backend && npm run dev`
2. **Start Frontend**: `cd Frontend && npm start`
3. **Open Browser**: Navigate to http://localhost:3000
4. **Register**: Create a new account
5. **Create Meeting**: Click "Create Meeting" button
6. **Join Meeting**: Share meeting code with others to join

## 📖 Documentation

For detailed documentation, see:

- **[SETUP_GUIDE.md](./SETUP_GUIDE.md)** - Complete setup instructions
- **[QUICK_START.md](./QUICK_START.md)** - Fast getting started guide
- **[TESTING_REPORT.md](./TESTING_REPORT.md)** - Testing documentation
- **[CRITICAL_FIXES.md](./CRITICAL_FIXES.md)** - Known issues and solutions

## 🐛 Known Issues

### MongoDB Connection
If you encounter MongoDB connection errors, see [CRITICAL_FIXES.md](./CRITICAL_FIXES.md) for solutions:
- Option A: Fix MongoDB Atlas IP whitelist
- Option B: Use local MongoDB
- Option C: Create new Atlas cluster

### Missing Features
Some endpoints need implementation:
- Meeting history endpoints (see CRITICAL_FIXES.md)

## 🔒 Security Notes

- Never commit `.env` files to version control
- Use environment variables for sensitive data
- Update MongoDB connection string with your credentials
- Restrict CORS origins in production
- Implement rate limiting for API endpoints

## 🧪 Testing

The application has been tested for:
- ✅ Frontend compilation
- ✅ Backend server startup
- ✅ Socket.IO event matching
- ✅ WebRTC logic verification
- ⚠️ Full E2E testing requires MongoDB connection

See [TESTING_REPORT.md](./TESTING_REPORT.md) for complete testing details.

## 📱 Usage

### Creating a Meeting
1. Login to the application
2. Click "Create Meeting" on home dashboard
3. Share the generated meeting code with participants
4. Meeting code is automatically copied to clipboard

### Joining a Meeting
1. Login to the application
2. Click "Join Meeting" on home dashboard
3. Enter the meeting code
4. Click "Join" button

### During a Call
- **Toggle Camera**: Click camera icon to turn video on/off
- **Toggle Mic**: Click microphone icon to mute/unmute
- **Share Screen**: Click screen share icon
- **Chat**: Click chat icon to open message panel
- **Leave**: Click "Leave Meeting" to exit

## 🤝 Contributing

Contributions are welcome! Please follow these steps:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License.

## 👨‍💻 Author

**Ajay Jadhav**
- GitHub: [@AjayAJadhav123](https://github.com/AjayAJadhav123)

## 🙏 Acknowledgments

- WebRTC for real-time communication
- Socket.IO for WebSocket implementation
- Simple Peer for WebRTC abstraction
- React.js for frontend framework
- MongoDB Atlas for database hosting

## 📞 Support

For support, please:
1. Check documentation in the docs folder
2. Review [TESTING_REPORT.md](./TESTING_REPORT.md)
3. Check [CRITICAL_FIXES.md](./CRITICAL_FIXES.md)
4. Open an issue on GitHub

## 🔄 Development Status

**Version**: 1.0.0  
**Status**: Active Development  
**Last Updated**: December 2026

---

**Note**: This is a development version. For production deployment, additional security measures and optimizations are recommended. See [CRITICAL_FIXES.md](./CRITICAL_FIXES.md) for production checklist.
