# Quick Start Guide

## 🚀 Start Development in 3 Steps

### Step 1: Start Backend
```bash
cd Backend
npm run dev
```
✅ Backend running on http://localhost:8080

### Step 2: Start Frontend
```bash
cd Frontend
npm start
```
✅ Frontend running on http://localhost:3000

### Step 3: Open Browser
Go to **http://localhost:3000**

## 🎯 Test the Application

### 1. Create First User
1. Click "Get Started" on landing page
2. Click "Sign Up"
3. Fill in:
   - Full Name: `Test User`
   - Username: `testuser`
   - Password: `test123`
4. Click "Sign Up"
5. Click "Sign In"
6. Login with credentials

### 2. Create a Meeting
1. Click "Create Meeting" button
2. Note the meeting code (e.g., `ABC12XYZ`)
3. You're in the video call!

### 3. Join from Another Device
1. Open another browser (or incognito window)
2. Go to http://localhost:3000
3. Register/Login with different account
4. Click "Join Meeting"
5. Enter the meeting code from step 2
6. Click "Join"
7. Now both users are in the same call!

### 4. Test Features
- ✅ Toggle camera on/off
- ✅ Toggle microphone on/off
- ✅ Click "Share" to share screen
- ✅ Click "Chat" to open chat
- ✅ Type a message and send
- ✅ Click "Copy Link" to copy meeting URL
- ✅ Click "Leave Meeting" to exit

## 📁 File Structure Quick Reference

```
Frontend/
├── src/
│   ├── pages/
│   │   ├── Landing.jsx          - Landing page
│   │   ├── authentication.jsx   - Login/Register
│   │   ├── home.jsx            - Dashboard
│   │   ├── history.jsx         - Meeting history
│   │   └── VideoMeet.jsx       - Video call room
│   ├── contexts/
│   │   └── AuthContext.jsx     - Auth state management
│   ├── utils/
│   │   └── withAuth.jsx        - Protected routes
│   ├── styles/                 - All CSS files
│   ├── environment.js          - API config
│   └── App.js                  - Main app + routing

Backend/
├── src/
│   ├── controllers/
│   │   ├── socketManager.js    - WebRTC logic
│   │   └── user.controllers.js - Auth logic
│   ├── models/
│   │   └── user.model.js       - User schema
│   ├── routes/
│   │   └── users.routes.js     - API routes
│   └── app.js                  - Server entry
```

## 🔧 Configuration Files

### Backend .env
```
PORT=8080
MONGODB_URI=mongodb+srv://...
```

### Frontend .env
```
REACT_APP_BACKEND_URL=http://localhost:8080
```

## 🐛 Common Issues

### Port Already in Use
```bash
# Windows - Kill process on port
netstat -ano | findstr :3000
taskkill /PID <PID> /F
```

### Cannot Access Camera/Mic
- Allow permissions in browser
- Check browser settings
- Use HTTPS in production

### Connection Issues
- Check both servers are running
- Verify backend URL in frontend .env
- Check MongoDB connection string

### Dependencies Missing
```bash
# Reinstall
cd Frontend
rm -rf node_modules package-lock.json
npm install

cd ../Backend
rm -rf node_modules package-lock.json
npm install
```

## 📝 Development Commands

### Frontend
```bash
npm start          # Start dev server
npm run build      # Production build
npm test           # Run tests
```

### Backend
```bash
npm run dev        # Development with nodemon
npm start          # Production
```

## 🎨 Customization Quick Tips

### Change Theme Colors
Edit gradient in CSS files:
```css
background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
```
Change `#667eea` and `#764ba2` to your brand colors

### Change Logo
Replace files in `Frontend/public/`:
- logo3.png (navbar)
- logo192.png (PWA)
- logo512.png (PWA)
- favicon.ico (browser tab)

### Change App Name
1. `Frontend/package.json` - "name" field
2. `Frontend/public/index.html` - `<title>` tag
3. `Frontend/public/manifest.json` - "name" fields

## ✅ Success Checklist

- [ ] Backend server running (port 8080)
- [ ] Frontend server running (port 3000)
- [ ] MongoDB connected
- [ ] Can register new user
- [ ] Can login
- [ ] Can create meeting
- [ ] Can join meeting
- [ ] Video/audio working
- [ ] Chat working
- [ ] Screen share working

## 🎉 You're All Set!

Your video conferencing application is fully functional and ready to use!

For more details, see:
- `SETUP_GUIDE.md` - Complete documentation
- `Frontend/FEATURES.md` - Feature details
- `Frontend/README.md` - Frontend specific info
- `Backend/README.md` - Backend specific info (if exists)
