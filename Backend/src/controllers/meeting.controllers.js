import crypto from "crypto";
import { Meeting } from "../models/meeting.model.js";
import { User } from "../models/user.model.js";
import { issueMeetingAccessGrant } from "../middleware/auth.middleware.js";

const getMeetingTimeoutMs = () => {
    const minutes = parseInt(process.env.MEETING_TIMEOUT_MINUTES, 10);
    const validMinutes = Number.isFinite(minutes) && minutes > 0 ? minutes : 240;
    return validMinutes * 60 * 1000;
};

export const expireMeetingIfTimedOut = async (meeting) => {
    if (!meeting || !meeting.isActive) return false;
    const referenceDate = meeting.createdAt ? new Date(meeting.createdAt).getTime() : 0;
    if (!referenceDate) return false;
    if (Date.now() - referenceDate > getMeetingTimeoutMs()) {
        meeting.isActive = false;
        meeting.endedAt = new Date();
        await meeting.save();
        return true;
    }
    return false;
};

// Generate a cryptographically random meeting code
const generateMeetingCode = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    for (let i = 0; i < 10; i++) {
        code += chars.charAt(crypto.randomInt(0, chars.length));
    }
    return code;
};

// Create a new meeting
export const createMeeting = async (req, res) => {
    try {
        const { isPrivate, password } = req.body;
        const userId = req.user.userId;
        const username = req.user.username;

        // Validate isPrivate is boolean
        if (isPrivate !== undefined && typeof isPrivate !== 'boolean') {
            return res.status(400).json({
                success: false,
                message: "isPrivate must be a boolean"
            });
        }

        // Validate password if private meeting
        if (isPrivate) {
            if (!password) {
                return res.status(400).json({
                    success: false,
                    message: "Password is required for private meetings"
                });
            }
            if (typeof password !== 'string') {
                return res.status(400).json({
                    success: false,
                    message: "Password must be a string"
                });
            }
            if (password.trim().length === 0) {
                return res.status(400).json({
                    success: false,
                    message: "Password is required for private meetings"
                });
            }
        }

        // Validate password if provided
        if (password) {
            if (typeof password !== 'string') {
                return res.status(400).json({
                    success: false,
                    message: "Password must be a string"
                });
            }
            if (password.length < 4 || password.length > 50) {
                return res.status(400).json({
                    success: false,
                    message: "Password must be between 4 and 50 characters"
                });
            }
        }

        // Generate unique meeting code
        let meetingCode;
        let isUnique = false;
        let attempts = 0;
        
        while (!isUnique && attempts < 10) {
            meetingCode = generateMeetingCode();
            const existing = await Meeting.findOne({ meetingCode });
            if (!existing) {
                isUnique = true;
            }
            attempts++;
        }

        if (!isUnique) {
            return res.status(500).json({
                success: false,
                message: "Failed to generate unique meeting code"
            });
        }

        // Create meeting
        const meeting = new Meeting({
            meetingCode,
            hostId: userId,
            hostUsername: username,
            isPrivate: isPrivate || false,
            password: (isPrivate && password) ? password : null,
            participants: [{
                userId,
                username,
                joinedAt: new Date()
            }],
            isActive: true
        });

        await meeting.save();

        // Add to user's meeting history
        const user = await User.findById(userId);
        if (user) {
            if (!user.meetings) {
                user.meetings = [];
            }
            user.meetings.push({
                meetingCode,
                date: new Date()
            });
            await user.save();
        }

        res.status(201).json({
            success: true,
            message: "Meeting created successfully",
            accessGrant: meeting.isPrivate ? issueMeetingAccessGrant(userId, meetingCode) : null,
            meeting: {
                meetingCode,
                isPrivate: meeting.isPrivate,
                hostUsername: meeting.hostUsername,
                createdAt: meeting.createdAt
            }
        });

    } catch (error) {
        console.error("Create meeting error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to create meeting"
        });
    }
};

// Validate meeting access (check if meeting exists and if password is correct)
export const validateMeetingAccess = async (req, res) => {
    try {
        const { meetingCode, password } = req.body;
        const userId = req.user.userId;

        if (!meetingCode) {
            return res.status(400).json({
                success: false,
                message: "Meeting code is required"
            });
        }

        // Find meeting
        const meeting = await Meeting.findOne({ meetingCode, isActive: true });
        
        if (!meeting || await expireMeetingIfTimedOut(meeting)) {
            return res.status(404).json({
                success: false,
                message: "Meeting not found or has ended"
            });
        }

        // Check if meeting is private and requires password
        if (meeting.isPrivate) {
            if (!password) {
                return res.status(401).json({
                    success: false,
                    message: "Password required",
                    requiresPassword: true
                });
            }

            if (typeof password !== 'string') {
                return res.status(400).json({
                    success: false,
                    message: "Password must be a string"
                });
            }

            // Verify password
            const isPasswordValid = await meeting.verifyPassword(password);
            if (!isPasswordValid) {
                return res.status(401).json({
                    success: false,
                    message: "Incorrect password"
                });
            }
        }

        // Check if user is already a participant
        const isHost = meeting.isHost(userId);
        const isParticipant = meeting.participants.some(
            p => p.userId.toString() === userId.toString()
        );
        const accessGrant = meeting.isPrivate ? issueMeetingAccessGrant(userId, meeting.meetingCode) : null;

        res.status(200).json({
            success: true,
            message: "Access granted",
            accessGrant,
            meeting: {
                meetingCode: meeting.meetingCode,
                isPrivate: meeting.isPrivate,
                hostUsername: meeting.hostUsername,
                isHost,
                isParticipant,
                participantCount: meeting.participants.length
            }
        });

    } catch (error) {
        console.error("Validate meeting access error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to validate meeting access"
        });
    }
};

// Get meeting info (public info only)
export const getMeetingInfo = async (req, res) => {
    try {
        const { meetingCode } = req.params;

        if (!meetingCode || typeof meetingCode !== 'string') {
            return res.status(400).json({
                success: false,
                message: "Meeting code is required and must be a string"
            });
        }

        const sanitizedCode = meetingCode.trim().toUpperCase();
        const meeting = await Meeting.findOne({ meetingCode: sanitizedCode, isActive: true });
        
        if (!meeting || await expireMeetingIfTimedOut(meeting)) {
            return res.status(404).json({
                success: false,
                message: "Meeting not found or has ended"
            });
        }

        const isHost = Boolean(req.user?.userId && meeting.isHost(req.user.userId));

        res.status(200).json({
            success: true,
            meeting: {
                meetingCode: meeting.meetingCode,
                isPrivate: meeting.isPrivate,
                requiresPassword: meeting.isPrivate && !!meeting.password,
                isHost,
                hostUsername: meeting.hostUsername,
                participantCount: meeting.participants.length,
                createdAt: meeting.createdAt
            }
        });

    } catch (error) {
        console.error("Get meeting info error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to get meeting info"
        });
    }
};

// End meeting (host only)
export const endMeeting = async (req, res) => {
    try {
        const { meetingCode } = req.body;
        const userId = req.user.userId;

        const meeting = await Meeting.findOne({ meetingCode, isActive: true });
        
        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: "Meeting not found"
            });
        }

        // Only host can end meeting
        if (!meeting.isHost(userId)) {
            return res.status(403).json({
                success: false,
                message: "Only the host can end the meeting"
            });
        }

        meeting.isActive = false;
        meeting.endedAt = new Date();
        await meeting.save();

        res.status(200).json({
            success: true,
            message: "Meeting ended successfully"
        });

    } catch (error) {
        console.error("End meeting error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to end meeting"
        });
    }
};

// Return STUN + environment-configured TURN ICE servers for authenticated users only
export const getIceServers = async (req, res) => {
    try {
        const iceServers = [
            { urls: "stun:stun.l.google.com:19302" },
            { urls: "stun:stun1.l.google.com:19302" },
            { urls: "stun:stun2.l.google.com:19302" },
        ];

        const rawTurnUrl = process.env.TURN_URL || process.env.TURN_SERVER_URL || "";
        const turnStaticAuthSecret = (process.env.TURN_STATIC_AUTH_SECRET || "").trim();
        const staticUsername = (process.env.TURN_USERNAME || process.env.TURN_SERVER_USERNAME || "").trim();
        const staticCredential = (process.env.TURN_CREDENTIAL || process.env.TURN_SERVER_CREDENTIAL || "").trim();

        const turnUrls = rawTurnUrl
            .split(",")
            .map((u) => u.trim())
            .filter((u) => /^turns?:/i.test(u));

        let turnUsername = staticUsername;
        let turnCredential = staticCredential;
        let turnAuthMode = "static";

        // Generate short-lived HMAC-SHA1 TURN REST credentials when TURN_STATIC_AUTH_SECRET is configured (coturn use-auth-secret)
        if (turnUrls.length > 0 && turnStaticAuthSecret) {
            const ttlSeconds = parseInt(process.env.TURN_CREDENTIAL_TTL_SECONDS, 10) || 3600;
            const expiryTimestamp = Math.floor(Date.now() / 1000) + ttlSeconds;
            const userTag = String(req.user?.userId || "participant").replace(/[^a-zA-Z0-9_-]/g, "");
            turnUsername = `${expiryTimestamp}:${userTag}`;
            turnCredential = crypto
                .createHmac("sha1", turnStaticAuthSecret)
                .update(turnUsername)
                .digest("base64");
            turnAuthMode = "ephemeral-hmac";
        }

        const turnConfigured = turnUrls.length > 0 && Boolean(turnUsername) && Boolean(turnCredential);
        if (turnConfigured) {
            iceServers.push({
                urls: turnUrls.length === 1 ? turnUrls[0] : turnUrls,
                username: turnUsername,
                credential: turnCredential,
            });
        }

        res.set("Cache-Control", "no-store");
        res.status(200).json({
            success: true,
            turnConfigured,
            turnAuthMode: turnConfigured ? turnAuthMode : "none",
            iceServers,
            iceCandidatePoolSize: 10,
        });
    } catch (error) {
        console.error("Get ICE servers error:", error.message);
        res.status(500).json({
            success: false,
            message: "Failed to load ICE server configuration",
        });
    }
};
