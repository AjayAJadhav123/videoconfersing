import jwt from "jsonwebtoken";

export const getJwtSecret = () => process.env.JWT_SECRET || "your-secret-key-change-in-production";
export const JWT_SECRET = getJwtSecret();
const MEETING_GRANT_ISSUER = "apna-video-call";
const MEETING_GRANT_AUDIENCE = "meeting-join";
const getMeetingGrantTtlSeconds = () => parseInt(process.env.MEETING_ACCESS_GRANT_TTL_SECONDS, 10) || 600;

// Warn if using default secret in production
if (process.env.NODE_ENV === 'production' && getJwtSecret() === "your-secret-key-change-in-production") {
    console.error('⚠️ WARNING: Using default JWT_SECRET in production! This is a security risk.');
    console.error('Set JWT_SECRET environment variable to a strong, random secret.');
}

export const issueMeetingAccessGrant = (userId, meetingCode, ttlSeconds = getMeetingGrantTtlSeconds()) => {
    if (!userId || !meetingCode) {
        throw new Error("userId and meetingCode are required to issue a meeting access grant");
    }
    return jwt.sign(
        {
            type: "meeting-access",
            scope: "join-private-meeting",
            userId: String(userId),
            meetingCode: String(meetingCode).trim().toUpperCase(),
        },
        getJwtSecret(),
        {
            expiresIn: ttlSeconds,
            issuer: MEETING_GRANT_ISSUER,
            audience: MEETING_GRANT_AUDIENCE,
        }
    );
};

export const verifyMeetingAccessGrant = (grantToken, expectedUserId, expectedMeetingCode) => {
    if (!grantToken || typeof grantToken !== "string") {
        return { valid: false, expired: false, reason: "Missing access grant" };
    }
    try {
        const decoded = jwt.verify(grantToken, getJwtSecret(), {
            issuer: MEETING_GRANT_ISSUER,
            audience: MEETING_GRANT_AUDIENCE,
        });
        if (
            decoded?.type !== "meeting-access" ||
            decoded?.scope !== "join-private-meeting" ||
            String(decoded.userId) !== String(expectedUserId) ||
            String(decoded.meetingCode).toUpperCase() !== String(expectedMeetingCode).trim().toUpperCase()
        ) {
            return { valid: false, expired: false, reason: "Access grant scope mismatch" };
        }
        return { valid: true, expired: false, decoded };
    } catch (error) {
        return {
            valid: false,
            expired: error?.name === "TokenExpiredError",
            reason: error?.name === "TokenExpiredError" ? "Access grant expired" : "Invalid access grant",
        };
    }
};

export const verifyToken = (req, res, next) => {
    try {
        const token = req.headers.authorization?.split(" ")[1];
        
        if (!token) {
            return res.status(401).json({
                success: false,
                message: "No token provided. Authentication required."
            });
        }

        const decoded = jwt.verify(token, getJwtSecret());
        req.user = decoded;
        next();
    } catch (error) {
        if (error.name === "TokenExpiredError") {
            return res.status(401).json({
                success: false,
                message: "Token has expired. Please login again."
            });
        }
        
        // Don't log full token for security
        console.error('Token verification failed');
        
        return res.status(401).json({
            success: false,
            message: "Invalid token. Authentication failed."
        });
    }
};

export const optionalAuth = (req, res, next) => {
    try {
        const token = req.headers.authorization?.split(" ")[1];
        
        if (token) {
            const decoded = jwt.verify(token, getJwtSecret());
            req.user = decoded;
        }
        next();
    } catch (error) {
        // Continue without authentication if token is invalid
        // This is intentional for optional auth
        next();
    }
};
