import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import { Meeting } from "../models/meeting.model.js";
import { getJwtSecret, verifyMeetingAccessGrant } from "../middleware/auth.middleware.js";
import { expireMeetingIfTimedOut } from "./meeting.controllers.js";
import { 
    validateChatMessage, 
    validateJoinCallPayload, 
    validateSignalPayload,
    sanitizeString
} from "../middleware/validation.middleware.js";

let connections = {};
let socketToRoom = {};
let messages = {};
let timeOnline = {};
let raisedHands = {};
let roomParticipants = {};
const MAX_ROOM_MESSAGES = 500;
const ALLOWED_REACTION_EMOJIS = new Set([
    '👍', '❤️', '😂', '👏', '🎉', '🔥', '🙌', '😍', '😢', '💯', '🚀'
]);

// Rate limiting configuration
const RATE_LIMITS = {
    'join-call': parseInt(process.env.SOCKET_RATE_LIMIT_JOIN) || 5,     // 5 per minute
    'signal': parseInt(process.env.SOCKET_RATE_LIMIT_SIGNAL) || 120,    // 120 per minute
    'chat-message': parseInt(process.env.SOCKET_RATE_LIMIT_CHAT) || 30, // 30 per minute
    'raise-hand': parseInt(process.env.SOCKET_RATE_LIMIT_HAND) || 20,   // 20 per minute
    'emoji-reaction': parseInt(process.env.SOCKET_RATE_LIMIT_REACTION) || 20 // 20 per minute
};

const RATE_WINDOW_MS = 60000; // 1 minute
const rateLimitTrackers = new Map(); // socketId -> { eventType -> { count, resetTime } }

// Rate limiting helper
const checkRateLimit = (socketId, eventType) => {
    if (!rateLimitTrackers.has(socketId)) {
        rateLimitTrackers.set(socketId, {});
    }
    
    const socketLimits = rateLimitTrackers.get(socketId);
    const now = Date.now();
    
    if (!socketLimits[eventType]) {
        socketLimits[eventType] = {
            count: 0,
            resetTime: now + RATE_WINDOW_MS
        };
    }
    
    const tracker = socketLimits[eventType];
    
    // Reset if window expired
    if (now > tracker.resetTime) {
        tracker.count = 0;
        tracker.resetTime = now + RATE_WINDOW_MS;
    }
    
    tracker.count++;
    
    const limit = RATE_LIMITS[eventType] || 100;
    
    if (tracker.count > limit) {
        return {
            allowed: false,
            remaining: 0,
            resetIn: Math.ceil((tracker.resetTime - now) / 1000)
        };
    }
    
    return {
        allowed: true,
        remaining: limit - tracker.count,
        resetIn: Math.ceil((tracker.resetTime - now) / 1000)
    };
};

// Clean up rate limit tracker on disconnect
const cleanupRateLimit = (socketId) => {
    rateLimitTrackers.delete(socketId);
};

export const connectToSocket = (server) => {
    // CORS configuration - restrict to specific origins in production
    const allowedOrigins = process.env.ALLOWED_ORIGINS 
        ? process.env.ALLOWED_ORIGINS.split(',').map(origin => origin.trim())
        : ['http://localhost:3000', 'http://127.0.0.1:3000'];

    const io = new Server(server, {
        cors: {
            origin: function (origin, callback) {
                // Allow requests with no origin (like Socket.IO polling from same domain)
                if (!origin) {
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
                    callback(null, true);
                } else {
                    console.warn('⚠️ Socket.IO CORS blocked origin:', origin);
                    callback(new Error('Not allowed by CORS'));
                }
            },
            methods: ["GET", "POST", "OPTIONS"],
            credentials: true,
            allowedHeaders: ["Content-Type", "Authorization"],
            maxAge: 86400
        },
        transports: ['polling', 'websocket'], // Enable both for better compatibility
        allowEIO3: true,
        pingTimeout: 60000,
        pingInterval: 25000
    });

    console.log('Socket.IO server initialized with CORS origins:', allowedOrigins.join(', '));
    console.log('Socket.IO transport: polling + websocket upgrade');

    // Socket.IO authentication middleware (never log raw tokens, prefixes, or decoded PII payloads)
    io.use((socket, next) => {
        try {
            let token = null;
            
            if (socket.handshake.auth && socket.handshake.auth.token) {
                token = socket.handshake.auth.token;
            } else if (socket.handshake.query && socket.handshake.query.token) {
                token = socket.handshake.query.token;
            } else if (socket.handshake.headers && socket.handshake.headers.authorization) {
                const authHeader = socket.handshake.headers.authorization;
                if (authHeader.startsWith('Bearer ')) {
                    token = authHeader.substring(7);
                }
            }
            
            if (!token) {
                console.warn('❌ Socket connection rejected: Missing auth token');
                return next(new Error('No token provided'));
            }

            try {
                const decoded = jwt.verify(token, getJwtSecret());
                socket.userId = decoded.userId;
                socket.username = decoded.username;
                
                console.log(`✓ Socket authenticated: ${socket.id} | User: ${socket.username}`);
                next();
            } catch (tokenError) {
                console.error('❌ Socket token verification failed:', tokenError.name);
                return next(new Error(`Token verification failed: ${tokenError.message}`));
            }
        } catch (error) {
            console.error('❌ Socket authentication error:', error.message);
            return next(new Error(`Authentication error: ${error.message}`));
        }
    });

    // Periodic cleanup of timed-out idle meetings when no sockets are connected
    const cleanupMinutes = parseInt(process.env.MEETING_TIMEOUT_MINUTES, 10) || 240;
    const cleanupIntervalMs = 10 * 60 * 1000;
    const meetingTimeoutTimer = setInterval(async () => {
        try {
            const cutoff = new Date(Date.now() - cleanupMinutes * 60 * 1000);
            const staleMeetings = await Meeting.find({ isActive: true, createdAt: { $lt: cutoff } }).select('meetingCode');
            const inactiveCodes = staleMeetings
                .map((m) => m.meetingCode)
                .filter((code) => !connections[code] || connections[code].length === 0);
            if (inactiveCodes.length > 0) {
                await Meeting.updateMany(
                    { meetingCode: { $in: inactiveCodes }, isActive: true },
                    { $set: { isActive: false, endedAt: new Date() } }
                );
                console.log(`✓ Expired ${inactiveCodes.length} timed-out inactive meeting(s)`);
            }
        } catch (err) {
            console.error('Meeting timeout cleanup error:', err.message);
        }
    }, cleanupIntervalMs);
    meetingTimeoutTimer.unref?.();

    io.on("connection", (socket) => {
        console.log("✓ User connected:", socket.id, "| User:", socket.username, "| Transport:", socket.conn.transport.name);
        timeOnline[socket.id] = new Date();

        // Join Call - Protected event (requires authentication and meeting authorization)
        socket.on("join-call", async (path) => {
            try {
                // Check rate limit
                const rateCheck = checkRateLimit(socket.id, 'join-call');
                if (!rateCheck.allowed) {
                    socket.emit("error", { 
                        message: `Rate limit exceeded. Please wait ${rateCheck.resetIn} seconds.`,
                        code: "RATE_LIMIT_EXCEEDED"
                    });
                    console.warn(`Rate limit exceeded for join-call: ${socket.id}`);
                    return;
                }

                // Authentication is already verified by middleware
                if (!socket.userId) {
                    socket.emit("error", { message: "Unauthorized: Authentication required" });
                    return;
                }

                // Validate meeting code format
                const validation = validateJoinCallPayload(path);
                if (!validation.isValid) {
                    socket.emit("error", { message: validation.error });
                    return;
                }

                const meetingCode = validation.sanitizedCode;
                const accessGrant = validation.accessGrant;

                // Check if meeting exists and is active (and not timed out)
                const meeting = await Meeting.findOne({ 
                    meetingCode, 
                    isActive: true 
                });

                if (!meeting || await expireMeetingIfTimedOut(meeting)) {
                    socket.emit("error", { 
                        message: "Meeting not found or has ended",
                        code: "MEETING_NOT_FOUND"
                    });
                    return;
                }

                // Check if user is authorized to join
                const isHost = meeting.isHost(socket.userId);
                const isExistingParticipant = meeting.participants.some(
                    p => p.userId.toString() === socket.userId.toString()
                );

                // For private meetings, non-host guests must present a valid short-lived room-scoped access grant
                if (meeting.isPrivate && !isHost) {
                    const grantCheck = verifyMeetingAccessGrant(accessGrant, socket.userId, meetingCode);
                    if (!grantCheck.valid) {
                        socket.emit("error", { 
                            message: grantCheck.expired
                                ? "Meeting access expired. Please re-enter the meeting password."
                                : "Unauthorized: This is a private meeting",
                            code: grantCheck.expired ? "MEETING_GRANT_EXPIRED" : "MEETING_PRIVATE",
                            requiresPassword: true
                        });
                        return;
                    }
                }

                // Check participant limit
                const maxParticipants = parseInt(process.env.MAX_PARTICIPANTS_PER_MEETING) || 10;
                const currentParticipants = connections[meetingCode] ? connections[meetingCode].length : 0;
                
                if (currentParticipants >= maxParticipants && !isHost && !connections[meetingCode]?.includes(socket.id)) {
                    socket.emit("error", { 
                        message: `Meeting is full. Maximum ${maxParticipants} participants allowed.`,
                        code: "MEETING_FULL"
                    });
                    return;
                }

                // Add user as participant if not already added
                if (!isExistingParticipant) {
                    meeting.addParticipant(socket.userId, socket.username);
                    await meeting.save();
                }

                // Check if user already joined (prevent duplicates)
                if (connections[meetingCode] && connections[meetingCode].includes(socket.id)) {
                    console.log(`User ${socket.id} already in meeting ${meetingCode}, skipping duplicate join`);
                    return;
                }

                // Re-check participant limit after awaits to prevent concurrent join-call race
                if (connections[meetingCode] && connections[meetingCode].length >= maxParticipants && !isHost && !connections[meetingCode].includes(socket.id)) {
                    socket.emit("error", { 
                        message: `Meeting is full. Maximum ${maxParticipants} participants allowed.`,
                        code: "MEETING_FULL"
                    });
                    return;
                }

                // Add to connections
                if (connections[meetingCode] === undefined) {
                    connections[meetingCode] = [];
                }

                connections[meetingCode].push(socket.id);
                socketToRoom[socket.id] = meetingCode;
                if (!roomParticipants[meetingCode]) {
                    roomParticipants[meetingCode] = {};
                }
                const joinedUsername = sanitizeString(socket.username || socket.name || "User") || "User";
                roomParticipants[meetingCode][socket.id] = {
                    socketId: socket.id,
                    username: joinedUsername
                };
                if (!raisedHands[meetingCode]) {
                    raisedHands[meetingCode] = {};
                }
                console.log(`✓ User ${socket.username} (${socket.id}) joined meeting ${meetingCode}, total: ${connections[meetingCode].length}/${maxParticipants}, isHost: ${isHost}`);

                // Notify ONLY OTHER participants about the new user (exclude the joining user)
                for (let a = 0; a < connections[meetingCode].length; a++) {
                    const participantId = connections[meetingCode][a];
                    
                    // Skip the user who just joined
                    if (participantId !== socket.id) {
                        io.to(participantId).emit(
                            "user-joined",
                            socket.id,
                            connections[meetingCode]
                        );
                        io.to(participantId).emit("participant-info", {
                            socketId: socket.id,
                            username: joinedUsername
                        });
                    }
                }

                // Send existing messages to the new user
                if (messages[meetingCode]) {
                    socket.emit("existing-messages", messages[meetingCode]);
                }

                // Send current room participant identities and raised-hand state to joining user
                socket.emit("room-state", {
                    participants: Object.values(roomParticipants[meetingCode]),
                    raisedHands: Object.values(raisedHands[meetingCode])
                });

                // Send meeting info to the user
                socket.emit("meeting-joined", {
                    meetingCode,
                    isHost,
                    participantCount: connections[meetingCode].length,
                    maxParticipants
                });

            } catch (error) {
                console.error("Error in join-call:", error);
                socket.emit("error", { 
                    message: "Failed to join meeting",
                    code: "JOIN_ERROR"
                });
            }
        });

        // Signal for WebRTC - Protected event (requires authentication)
        socket.on("signal", (toId, message) => {
            // Check rate limit
            const rateCheck = checkRateLimit(socket.id, 'signal');
            if (!rateCheck.allowed) {
                // Don't emit error for signals as it may disrupt WebRTC, just log
                console.warn(`Rate limit exceeded for signal: ${socket.id}`);
                return;
            }

            // Authentication is already verified by middleware
            if (!socket.userId) {
                socket.emit("error", { message: "Unauthorized: Authentication required" });
                return;
            }

            // Validate signal payload
            const validation = validateSignalPayload(toId, message);
            if (!validation.isValid) {
                console.warn('Invalid signal payload:', validation.errors);
                socket.emit("error", { 
                    message: "Invalid signal data",
                    errors: validation.errors 
                });
                return;
            }
            
            console.log(`Relaying signal from ${socket.id} to ${toId}, type: ${message.type || 'unknown'}`);
            
            // Send signal to target peer: (signal, callerID)
            io.to(toId).emit("signal", message, socket.id);
        });

        // Chat Message - Protected event (requires authentication and input sanitization)
        socket.on("chat-message", (data, _clientSender) => {
            // Check rate limit
            const rateCheck = checkRateLimit(socket.id, 'chat-message');
            if (!rateCheck.allowed) {
                socket.emit("error", { 
                    message: `Rate limit exceeded for chat. Please wait ${rateCheck.resetIn} seconds.`,
                    code: "RATE_LIMIT_EXCEEDED"
                });
                console.warn(`Rate limit exceeded for chat-message: ${socket.id}`);
                return;
            }

            // Authentication is already verified by middleware
            if (!socket.userId) {
                socket.emit("error", { message: "Unauthorized: Authentication required" });
                return;
            }

            // Enforce authenticated server-side identity to prevent sender spoofing
            const authenticatedSender = socket.username || socket.name || "User";

            // Validate and sanitize chat message
            const validation = validateChatMessage(data, authenticatedSender);
            if (!validation.isValid) {
                console.warn('Invalid chat message:', validation.errors);
                socket.emit("error", { 
                    message: "Invalid message format",
                    errors: validation.errors 
                });
                return;
            }

            // O(1) room lookup via socketToRoom
            const matchingRoom = socketToRoom[socket.id];
            const found = Boolean(matchingRoom && connections[matchingRoom]?.includes(socket.id));

            if (found === true) {
                if (messages[matchingRoom] === undefined) {
                    messages[matchingRoom] = [];
                }

                // Use sanitized data
                const messageObj = {
                    sender: validation.sanitizedSender,
                    data: validation.sanitizedData,
                    "socket-id-sender": socket.id,
                    timestamp: new Date().toISOString()
                };

                messages[matchingRoom].push(messageObj);
                if (messages[matchingRoom].length > MAX_ROOM_MESSAGES) {
                    messages[matchingRoom].shift();
                }

                console.log("✓ Message in room", matchingRoom, ":", validation.sanitizedSender, "(", validation.sanitizedData.substring(0, 50), "...)");

                // Broadcast to all participants in the room
                connections[matchingRoom].forEach((elem) => {
                    io.to(elem).emit(
                        "chat-message",
                        validation.sanitizedData,
                        validation.sanitizedSender,
                        socket.id
                    );
                });
            } else {
                socket.emit("error", { message: "You are not in a meeting room" });
            }
        });

        // Raise Hand - Room-scoped, server-authenticated participant identity
        socket.on("raise-hand", (payload) => {
            const rateCheck = checkRateLimit(socket.id, 'raise-hand');
            if (!rateCheck.allowed) {
                socket.emit("error", {
                    message: `Rate limit exceeded. Please wait ${rateCheck.resetIn} seconds.`,
                    code: "RATE_LIMIT_EXCEEDED"
                });
                return;
            }

            if (!socket.userId) {
                socket.emit("error", { message: "Unauthorized: Authentication required" });
                return;
            }

            if (!payload || typeof payload.raised !== "boolean") {
                socket.emit("error", { message: "Invalid raise-hand payload" });
                return;
            }

            const matchingRoom = socketToRoom[socket.id];
            if (!matchingRoom || !connections[matchingRoom]?.includes(socket.id)) {
                socket.emit("error", { message: "You are not in a meeting room" });
                return;
            }

            if (!raisedHands[matchingRoom]) {
                raisedHands[matchingRoom] = {};
            }

            const currentlyRaised = Boolean(raisedHands[matchingRoom][socket.id]);
            if (currentlyRaised === payload.raised) {
                return; // Prevent duplicate events and redundant broadcasts
            }

            const safeUsername = sanitizeString(socket.username || socket.name || "User") || "User";
            const raisedAt = payload.raised ? new Date().toISOString() : null;

            if (payload.raised) {
                raisedHands[matchingRoom][socket.id] = {
                    socketId: socket.id,
                    username: safeUsername,
                    raisedAt
                };
            } else {
                delete raisedHands[matchingRoom][socket.id];
            }

            const snapshot = Object.values(raisedHands[matchingRoom]);
            connections[matchingRoom].forEach((participantId) => {
                io.to(participantId).emit("hand-updated", {
                    socketId: socket.id,
                    username: safeUsername,
                    raised: payload.raised,
                    raisedAt,
                    raisedHands: snapshot
                });
            });
        });

        // Live Emoji Reaction - Room-scoped, allowlisted emoji, server-authenticated identity
        socket.on("emoji-reaction", (payload) => {
            const rateCheck = checkRateLimit(socket.id, 'emoji-reaction');
            if (!rateCheck.allowed) {
                return; // Silently throttle excessive reaction bursts
            }

            if (!socket.userId) {
                socket.emit("error", { message: "Unauthorized: Authentication required" });
                return;
            }

            const emoji = payload?.emoji;
            if (typeof emoji !== "string" || !ALLOWED_REACTION_EMOJIS.has(emoji)) {
                socket.emit("error", { message: "Invalid reaction emoji" });
                return;
            }

            const matchingRoom = socketToRoom[socket.id];
            if (!matchingRoom || !connections[matchingRoom]?.includes(socket.id)) {
                socket.emit("error", { message: "You are not in a meeting room" });
                return;
            }

            const safeUsername = sanitizeString(socket.username || socket.name || "User") || "User";
            const reactionEvent = {
                id: `${socket.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                socketId: socket.id,
                username: safeUsername,
                emoji,
                timestamp: new Date().toISOString()
            };

            connections[matchingRoom].forEach((participantId) => {
                io.to(participantId).emit("emoji-reaction", reactionEvent);
            });
        });

        // Disconnect - Enhanced cleanup with meeting state management
        socket.on("disconnect", async () => {
            console.log("User disconnected:", socket.id);

            const diffTime = Math.abs(new Date() - timeOnline[socket.id]);
            const minutes = Math.floor(diffTime / 60000);
            console.log(`User ${socket.id} was online for ${minutes} minutes`);

            delete timeOnline[socket.id];
            cleanupRateLimit(socket.id); // Clean up rate limiting tracker
            const roomKey = socketToRoom[socket.id];
            delete socketToRoom[socket.id];

            // O(1) room lookup and removal
            if (roomKey && connections[roomKey]?.includes(socket.id)) {
                const roomValue = connections[roomKey];
                {
                    console.log(`Removing user ${socket.id} from room ${roomKey}`);

                    // Notify all participants that user left
                    for (let a = 0; a < roomValue.length; a++) {
                        io.to(roomValue[a]).emit(
                            "user-left",
                            socket.id
                        );
                    }

                    const index = roomValue.indexOf(socket.id);
                    roomValue.splice(index, 1);

                    // Clean up participant metadata and auto-lower raised hand
                    const leavingName = roomParticipants[roomKey]?.[socket.id]?.username
                        || sanitizeString(socket.username || socket.name || "User")
                        || "User";
                    if (roomParticipants[roomKey]) {
                        delete roomParticipants[roomKey][socket.id];
                    }
                    if (raisedHands[roomKey]?.[socket.id]) {
                        delete raisedHands[roomKey][socket.id];
                        const snapshot = Object.values(raisedHands[roomKey]);
                        for (let a = 0; a < roomValue.length; a++) {
                            io.to(roomValue[a]).emit("hand-updated", {
                                socketId: socket.id,
                                username: leavingName,
                                raised: false,
                                raisedAt: null,
                                raisedHands: snapshot
                            });
                        }
                    }

                    // Clean up empty rooms
                    if (roomValue.length === 0) {
                        delete connections[roomKey];
                        delete messages[roomKey];
                        delete raisedHands[roomKey];
                        delete roomParticipants[roomKey];
                        console.log(`Room ${roomKey} is now empty and removed`);
                        
                        try {
                            const meeting = await Meeting.findOne({ 
                                meetingCode: roomKey, 
                                isActive: true 
                            });
                            if (meeting) {
                                console.log(`Meeting ${roomKey} now has 0 active connections`);
                            }
                        } catch (error) {
                            console.error("Error updating meeting on disconnect:", error);
                        }
                    }
                }
            }
        });

        // ==================== TRANSCRIPT EVENTS ====================
        
        // Transcript Started - Notify all participants
        socket.on("transcript-started", (meetingCode) => {
            if (!socket.userId) {
                socket.emit("error", { message: "Unauthorized: Authentication required" });
                return;
            }

            console.log(`Transcript-started event from ${socket.id} for meeting ${meetingCode}`, {
                connectionExists: !!connections[meetingCode],
                userInConnections: connections[meetingCode]?.includes(socket.id),
                totalConnections: connections[meetingCode]?.length || 0
            });

            // SECURITY: Verify meeting code and existence
            if (typeof meetingCode !== "string" || !Object.prototype.hasOwnProperty.call(connections, meetingCode)) {
                console.warn(`Meeting ${String(meetingCode)} not found in connections`);
                socket.emit("error", { message: "Meeting not found. Please join the meeting first." });
                return;
            }

            // SECURITY: Verify user is in the meeting - STRICT CHECK
            if (!connections[meetingCode].includes(socket.id)) {
                console.warn(`SECURITY: User ${socket.id} attempted to broadcast transcript-started to ${meetingCode} without being a participant`);
                socket.emit("error", { message: "You must be in the meeting to start transcription broadcast" });
                return;
            }

            console.log(`✓ Transcript started in meeting ${meetingCode} by ${socket.username}`);
            
            // Broadcast to all participants in the meeting
            connections[meetingCode].forEach((participantId) => {
                io.to(participantId).emit("transcript-started", {
                    meetingCode,
                    startedBy: socket.username,
                    timestamp: new Date().toISOString()
                });
            });
        });

        // Transcript Segment - Broadcast new transcript segment
        socket.on("transcript-segment", (meetingCode, segment) => {
            if (!socket.userId) {
                socket.emit("error", { message: "Unauthorized: Authentication required" });
                return;
            }

            // SECURITY: Verify meeting code and existence
            if (typeof meetingCode !== "string" || !Object.prototype.hasOwnProperty.call(connections, meetingCode)) {
                console.warn(`Meeting ${String(meetingCode)} not found for transcript segment from ${socket.id}`);
                socket.emit("error", { message: "Meeting not found. Please join the meeting first." });
                return;
            }

            // SECURITY: Verify user is in the meeting - STRICT CHECK
            if (!connections[meetingCode].includes(socket.id)) {
                console.warn(`SECURITY: User ${socket.id} attempted to broadcast transcript segment to ${meetingCode} without being a participant`);
                socket.emit("error", { message: "You must be in the meeting to broadcast transcript segments" });
                return;
            }

            // Validate and sanitize segment payload strictly
            if (
                !segment ||
                typeof segment !== "object" ||
                typeof segment.text !== "string" ||
                segment.text.trim().length === 0 ||
                segment.text.length > 5000 ||
                (segment.speaker !== undefined && typeof segment.speaker !== "string")
            ) {
                socket.emit("error", { message: "Invalid transcript segment" });
                return;
            }

            const safeSpeaker = sanitizeString(socket.username || socket.name || "Participant");
            const safeText = sanitizeString(segment.text);
            if (!safeText) {
                socket.emit("error", { message: "Invalid transcript segment" });
                return;
            }

            const safeSegment = {
                speaker: safeSpeaker,
                speakerId: socket.id,
                text: safeText,
                timestamp: typeof segment.timestamp === "string" ? segment.timestamp : new Date().toISOString(),
                ...(typeof segment.confidence === "number" && Number.isFinite(segment.confidence)
                    ? { confidence: segment.confidence }
                    : {})
            };

            console.log(`📝 Transcript segment in ${meetingCode}: ${safeSpeaker} - "${safeText.substring(0, 50)}..."`);
            
            // Broadcast to all participants in the meeting
            connections[meetingCode].forEach((participantId) => {
                io.to(participantId).emit("transcript-segment", {
                    meetingCode,
                    segment: safeSegment
                });
            });
        });

        // Transcript Stopped - Notify all participants
        socket.on("transcript-stopped", (meetingCode) => {
            if (!socket.userId) {
                socket.emit("error", { message: "Unauthorized: Authentication required" });
                return;
            }

            // SECURITY: Verify meeting code and existence
            if (typeof meetingCode !== "string" || !Object.prototype.hasOwnProperty.call(connections, meetingCode)) {
                console.warn(`Meeting ${meetingCode} not found for transcript stop from ${socket.id}`);
                socket.emit("error", { message: "Meeting not found. Please join the meeting first." });
                return;
            }

            // SECURITY: Verify user is in the meeting - STRICT CHECK
            if (!connections[meetingCode].includes(socket.id)) {
                console.warn(`SECURITY: User ${socket.id} attempted to broadcast transcript-stopped to ${meetingCode} without being a participant`);
                socket.emit("error", { message: "You must be in the meeting to stop transcription broadcast" });
                return;
            }

            console.log(`✓ Transcript stopped in meeting ${meetingCode} by ${socket.username}`);
            
            // Broadcast to all participants in the meeting
            connections[meetingCode].forEach((participantId) => {
                io.to(participantId).emit("transcript-stopped", {
                    meetingCode,
                    stoppedBy: socket.username,
                    timestamp: new Date().toISOString()
                });
            });
        });

        // Handle errors
        socket.on("error", (error) => {
            console.error("Socket error:", error);
        });
    });

    return io;
};
