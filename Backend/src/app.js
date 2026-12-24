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
const server = createServer(app);
const io = connectToSocket(server);

app.set("port", (process.env.PORT || 8080));

// CORS configuration - restrict to specific origins in production
const allowedOrigins = process.env.ALLOWED_ORIGINS 
    ? process.env.ALLOWED_ORIGINS.split(',')
    : ['http://localhost:3000', 'http://127.0.0.1:3000'];

app.use(cors({
    origin: function (origin, callback) {
        // Allow requests with no origin (like mobile apps or curl)
        if (!origin) return callback(null, true);
        
        if (allowedOrigins.indexOf(origin) === -1) {
            const msg = 'The CORS policy for this site does not allow access from the specified Origin.';
            return callback(new Error(msg), false);
        }
        return callback(null, true);
    },
    credentials: true
}));

app.use(express.json({ limit: "40mb" }));
app.use(express.urlencoded({ limit: "40kb", extended: true }));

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

// Apply rate limiting to authentication routes
app.use("/api/users/login", authLimiter);
app.use("/api/users/register", authLimiter);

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
    console.error('Error:', err.message);
    res.status(err.status || 500).json({
        success: false,
        message: err.message || "Internal server error"
    });
});

const start = async () => {
    try {
        const isProduction = process.env.NODE_ENV === 'production';
        const mongoUri = process.env.MONGODB_URI;
        
        // Strict production check - no fallback to local MongoDB
        if (isProduction) {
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
        
        const connectionDb = await mongoose.connect(connectionString);
        console.log(`✓ MONGO Connected DB Host: ${connectionDb.connection.host}`);
        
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
    
    server.close(() => {
        console.log('✓ HTTP server closed');
        
        mongoose.connection.close(false, () => {
            console.log('✓ MongoDB connection closed');
            process.exit(0);
        });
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