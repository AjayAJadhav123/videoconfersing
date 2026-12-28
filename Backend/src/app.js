import "dotenv/config";

import express from "express";
import { createServer } from "http";
import mongoose from "mongoose";
import { connectToSocket } from "./controllers/socketManager.js";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import userRoutes from "./routes/users.routes.js";
import meetingRoutes from "./routes/meeting.routes.js";
import chatbotRoutes from "./routes/chatbot.routes.js";
import transcriptionRoutes from "./routes/transcription.routes.js";

const app = express();
app.disable('x-powered-by');

// Trust explicit reverse-proxy hop count (Render/Vercel edge = 1 hop); ignore arbitrary spoofed headers locally
const rawTrustProxy = process.env.TRUST_PROXY_HOPS ?? ((process.env.NODE_ENV === 'production' || process.env.RENDER) ? '1' : '0');
const trustProxyHops = Number.parseInt(rawTrustProxy, 10);
app.set('trust proxy', Number.isInteger(trustProxyHops) && trustProxyHops > 0 ? trustProxyHops : false);

app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (process.env.NODE_ENV === 'production') {
        res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
    }
    next();
});
const server = createServer(app);
const io = connectToSocket(server);

app.set("port", (process.env.PORT || 8080));

// CORS configuration - restrict to specific origins in production
const allowedOrigins = process.env.ALLOWED_ORIGINS 
    ? process.env.ALLOWED_ORIGINS.split(',').map(origin => origin.trim())
    : ['http://localhost:3000', 'http://127.0.0.1:3000'];

console.log('✓ Allowed CORS origins configured:', allowedOrigins);

app.use(cors({
    origin: function (origin, callback) {
        // Allow requests with no origin (like mobile apps, curl, Socket.IO polling)
        if (!origin) {
            console.log('✓ CORS: Allowing request with no origin (likely Socket.IO polling or server request)');
            return callback(null, true);
        }
        
        // Check if origin is allowed (plus any localhost/127.0.0.1 port in development)
        const isDevLocalhost = process.env.NODE_ENV !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin.trim());
        const isAllowed = isDevLocalhost || allowedOrigins.some(allowed => {
            const cleanOrigin = origin.toLowerCase().trim();
            const cleanAllowed = allowed.toLowerCase().trim();
            return cleanOrigin === cleanAllowed;
        });
        
        if (isAllowed) {
            console.log('✓ CORS: Origin allowed:', origin);
            return callback(null, true);
        } else {
            console.warn('❌ CORS: Origin blocked:', origin);
            const err = new Error('The CORS policy for this site does not allow access from the specified Origin.');
            err.status = 403;
            return callback(err, false);
        }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    exposedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 86400 // 24 hours
}));

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ limit: "64kb", extended: true }));

// Rate limiting for authentication endpoints
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 10, // Limit each IP to 10 requests per windowMs
    message: {
        success: false,
        message: "Too many authentication attempts, please try again after 15 minutes"
    },
    standardHeaders: true,
    legacyHeaders: false,
});

// General API rate limiter
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // Limit each IP to 100 requests per windowMs
    message: {
        success: false,
        message: "Too many requests, please try again later"
    },
    standardHeaders: true,
    legacyHeaders: false,
});

// Chatbot rate limiter to prevent API abuse
const chatbotLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    message: {
        success: false,
        message: "Too many AI chatbot requests, please try again later"
    },
    standardHeaders: true,
    legacyHeaders: false,
});

// Apply rate limiting to authentication and password-protected meeting access routes
app.use("/api/users/login", authLimiter);
app.use("/api/users/register", authLimiter);
app.use("/api/meetings/validate-access", authLimiter);
app.use("/api/chatbot", chatbotLimiter);

// Apply general rate limiting to all API routes
app.use("/api/", apiLimiter);

// API Routes
app.use("/api/users", userRoutes);
app.use("/api/meetings", meetingRoutes);
app.use("/api/chatbot", chatbotRoutes);
app.use("/api/transcription", transcriptionRoutes);

// Health check endpoint
app.get("/health", (req, res) => {
    res.status(200).json({ 
        status: "OK", 
        message: "Server is running",
        timestamp: new Date().toISOString()
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "Route not found"
    });
});

// Error handling middleware
app.use((err, req, res, next) => {
    const statusCode = err.statusCode || err.status || 500;
    console.error('Error:', statusCode, err.name || 'Error');
    const isProduction = process.env.NODE_ENV === 'production';
    const safeMessage = (isProduction && statusCode >= 500)
        ? "Internal server error"
        : (err.message || "Internal server error");
    res.status(statusCode).json({
        success: false,
        message: safeMessage
    });
});

const start = async () => {
    try {
        const isProduction = process.env.NODE_ENV === 'production';
        const mongoUri = process.env.MONGODB_URI;
        
        // Strict production checks - fail closed on insecure secrets or local MongoDB
        if (isProduction) {
            if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'your-secret-key-change-in-production' || process.env.JWT_SECRET.length < 32) {
                console.error("❌ Strong JWT_SECRET (min 32 chars) is required in production");
                process.exit(1);
            }
            if (!mongoUri) {
                console.error("❌ MONGODB_URI environment variable is required in production");
                console.error("Please configure MongoDB Atlas connection string");
                process.exit(1);
            }
            
            if (mongoUri.includes('127.0.0.1') || mongoUri.includes('localhost')) {
                console.error("❌ Local MongoDB detected in production mode");
                console.error("Please use MongoDB Atlas or remote MongoDB instance");
                process.exit(1);
            }
        }
        
        // Use provided URI or default to local in development
        const connectionString = mongoUri || "mongodb://127.0.0.1:27017/videoconference";

        mongoose.connection.on('disconnected', () => {
            console.warn('⚠️ MongoDB disconnected. Waiting for automatic driver reconnection...');
        });
        mongoose.connection.on('reconnected', () => {
            console.log('✓ MongoDB reconnected successfully');
        });
        mongoose.connection.on('error', (dbErr) => {
            console.error('❌ MongoDB runtime error:', dbErr.message);
        });
        
        const connectionDb = await mongoose.connect(connectionString, {
            serverSelectionTimeoutMS: 10000,
            socketTimeoutMS: 45000,
        });
        console.log(`✓ MONGO Connected DB Host: ${connectionDb.connection.host}`);
        console.log(`✓ Express trust proxy setting: ${app.get('trust proxy')}`);
        const hasTurnUrl = Boolean((process.env.TURN_URL || process.env.TURN_SERVER_URL || '').trim());
        const hasTurnSecret = Boolean((process.env.TURN_STATIC_AUTH_SECRET || '').trim());
        const hasTurnStatic = Boolean((process.env.TURN_USERNAME || process.env.TURN_SERVER_USERNAME || '').trim() && (process.env.TURN_CREDENTIAL || process.env.TURN_SERVER_CREDENTIAL || '').trim());
        console.log(`✓ WebRTC ICE mode: ${(hasTurnUrl && (hasTurnSecret || hasTurnStatic)) ? 'STUN + TURN configured' : 'STUN only (TURN not configured)'}`);
        
        server.listen(app.get("port"), () => {
            console.log(`✓ Server is running on port ${app.get("port")}`);
            console.log(`✓ Environment: ${process.env.NODE_ENV || 'development'}`);
            console.log(`✓ Allowed CORS origins: ${allowedOrigins.join(', ')}`);
            
            if (isProduction) {
                console.log('✓ Production mode enabled');
                console.log('✓ Local MongoDB fallback disabled');
            }
        });
    } catch (error) {
        console.error("❌ MongoDB Connection Error:", error.message);
        console.error("Please check your MongoDB connection and try again");
        process.exit(1);
    }
};

// Graceful shutdown handlers
const gracefulShutdown = (signal) => {
    console.log(`\n${signal} received. Starting graceful shutdown...`);
    
    server.close(async () => {
        console.log('✓ HTTP server closed');
        try {
            await mongoose.connection.close(false);
            console.log('✓ MongoDB connection closed');
            process.exit(0);
        } catch (err) {
            console.error('Error closing MongoDB connection:', err);
            process.exit(1);
        }
    });
    
    // Force shutdown after 10 seconds
    setTimeout(() => {
        console.error('⚠️  Forced shutdown after 10 seconds');
        process.exit(1);
    }, 10000);
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
    console.error('❌ Uncaught Exception:', error);
    process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('❌ Unhandled Rejection at:', promise, 'reason:', reason);
    process.exit(1);
});

start();