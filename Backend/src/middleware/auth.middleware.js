import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key-change-in-production";

// Warn if using default secret in production
if (process.env.NODE_ENV === 'production' && JWT_SECRET === "your-secret-key-change-in-production") {
    console.error('⚠️ WARNING: Using default JWT_SECRET in production! This is a security risk.');
    console.error('Set JWT_SECRET environment variable to a strong, random secret.');
}

export const verifyToken = (req, res, next) => {
    try {
        const token = req.headers.authorization?.split(" ")[1];
        
        if (!token) {
            return res.status(401).json({
                success: false,
                message: "No token provided. Authentication required."
            });
        }

        const decoded = jwt.verify(token, JWT_SECRET);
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
            const decoded = jwt.verify(token, JWT_SECRET);
            req.user = decoded;
        }
        next();
    } catch (error) {
        // Continue without authentication if token is invalid
        // This is intentional for optional auth
        next();
    }
};
