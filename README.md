# Apna Video Call

Full-stack real-time video conferencing web application built with React 18, Node.js, Express, Socket.IO, WebRTC (`simple-peer`), MongoDB, and Gemini AI.

## Features

- **Authentication & Security:** JWT authentication, `bcrypt` password hashing, rate limiting, XSS sanitization, CORS protection, and HTTP security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).
- **HD Video & Audio Calling:** Real-time peer-to-peer WebRTC calls with camera and microphone mute/unmute controls, participant tracking, and automatic Socket.IO reconnection/peer recovery.
- **Screen Sharing:** Native browser `getDisplayMedia` picker (browser tab, window, or entire screen) with automatic camera track restoration on stop and active-share sync for late joiners.
- **Meeting Management:** Create public or passcode-protected private meetings (`validate-access`), join via meeting code, enforce per-room participant limits, and track meeting history.
- **Live Chat:** Real-time room-isolated messaging during meetings with sanitized input.
- **Live Transcription:** Web Speech API transcription with transcript search and download endpoints.
- **Apna AI Assistant:** Floating chatbot powered by Gemini (`v1/models/gemini-3.5-flash-lite`) scoped strictly to Apna Video Call features and troubleshooting.

## Project Structure

```text
VIDEOCONFERSING/
├── Backend/
│   ├── src/
│   │   ├── app.js
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   └── routes/
│   ├── .env.example
│   └── package.json
└── Frontend/
    ├── public/
    ├── src/
    │   ├── components/
    │   ├── contexts/
    │   ├── pages/
    │   ├── styles/
    │   └── utils/
    └── package.json
```

## Prerequisites

- Node.js (v18+ recommended)
- MongoDB (local instance or MongoDB Atlas)

## Environment Setup

1. Copy `Backend/.env.example` to `Backend/.env` and configure:
   - `PORT` (default `8081`)
   - `NODE_ENV` (`development` or `production`)
   - `JWT_SECRET` (required strong secret ≥ 32 characters in production)
   - `MONGODB_URI` (local MongoDB or Atlas URI)
   - `ALLOWED_ORIGINS` (comma-separated frontend origins, e.g. `http://localhost:3000`)
   - `GEMINI_API_KEY` (backend-only Gemini API key for the chatbot)
   - Optional `TURN_SERVER_URL`, `TURN_SERVER_USERNAME`, `TURN_SERVER_CREDENTIAL`
2. Optionally set `REACT_APP_BACKEND_URL` in `Frontend/.env` for production builds (defaults to `http://localhost:8081`).

## Running Locally

### Backend (Port 8081)

```bash
cd Backend
npm install
npm run dev
```

For production:

```bash
cd Backend
npm start
```

### Frontend (Port 3000)

```bash
cd Frontend
npm install
npm run dev
```

For production build:

```bash
cd Frontend
npm run build
```

## Capacity Note

The current WebRTC implementation uses full-mesh `simple-peer` connections suited for small meetings (capped at `MAX_PARTICIPANTS_PER_MEETING=10` per room). Scaling a single room to 100+ simultaneous video participants requires an SFU (such as LiveKit or mediasoup) with Redis Socket.IO clustering.
