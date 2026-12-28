// Input validation middleware
import validator from "validator";
import xss from "xss";

// Sanitize string input - remove HTML/XSS and trim
export const sanitizeString = (input) => {
    if (typeof input !== 'string') return input;
    return xss(validator.trim(input));
};

// Validate meeting code format
const isValidMeetingCode = (code) => {
    if (typeof code !== 'string') return false;
    // Only alphanumeric, 4-20 characters
    return /^[A-Z0-9]{4,20}$/.test(code);
};

export const validateRegister = (req, res, next) => {
    const { name, username, password } = req.body;
    const errors = [];

    // Name validation
    if (!name || typeof name !== 'string') {
        errors.push("Name is required and must be a string");
    } else if (name.trim().length < 2) {
        errors.push("Name must be at least 2 characters long");
    } else if (name.length > 100) {
        errors.push("Name must be less than 100 characters");
    }

    // Username validation
    if (!username || typeof username !== 'string') {
        errors.push("Username is required and must be a string");
    } else if (username.trim().length < 3) {
        errors.push("Username must be at least 3 characters long");
    } else if (username.length > 50) {
        errors.push("Username must be less than 50 characters");
    } else if (!/^[a-zA-Z0-9_]+$/.test(username)) {
        errors.push("Username can only contain letters, numbers, and underscores");
    }

    // Password validation
    if (!password || typeof password !== 'string') {
        errors.push("Password is required and must be a string");
    } else if (password.length < 6) {
        errors.push("Password must be at least 6 characters long");
    } else if (password.length > 128) {
        errors.push("Password must be less than 128 characters");
    }

    if (errors.length > 0) {
        return res.status(400).json({
            success: false,
            message: "Validation failed",
            errors
        });
    }

    // Sanitize inputs against XSS
    req.body.name = sanitizeString(name);
    req.body.username = username.trim().toLowerCase();
    
    next();
};

export const validateLogin = (req, res, next) => {
    const { username, password } = req.body;
    const errors = [];

    if (!username || typeof username !== 'string' || username.trim().length === 0) {
        errors.push("Username is required");
    }

    if (!password || typeof password !== 'string' || password.length === 0) {
        errors.push("Password is required");
    }

    if (errors.length > 0) {
        return res.status(400).json({
            success: false,
            message: "Validation failed",
            errors
        });
    }

    // Sanitize username
    req.body.username = username.trim().toLowerCase();
    
    next();
};

export const validateMeetingCode = (req, res, next) => {
    const { meetingCode } = req.body;
    const errors = [];

    if (!meetingCode || typeof meetingCode !== 'string') {
        errors.push("Meeting code is required and must be a string");
    } else {
        const sanitized = validator.trim(meetingCode).toUpperCase();
        
        if (!isValidMeetingCode(sanitized)) {
            errors.push("Meeting code must be 4-20 alphanumeric characters (A-Z, 0-9)");
        }
        
        req.body.meetingCode = sanitized;
    }

    if (errors.length > 0) {
        return res.status(400).json({
            success: false,
            message: "Validation failed",
            errors
        });
    }

    next();
};

// Validate chat message
export const validateChatMessage = (data, sender) => {
    const errors = [];

    // Validate message data
    if (!data || typeof data !== 'string') {
        errors.push("Message is required and must be a string");
    } else if (data.trim().length === 0) {
        errors.push("Message cannot be empty");
    } else if (data.length > 1000) {
        errors.push("Message is too long (max 1000 characters)");
    }

    // Validate sender
    if (!sender || typeof sender !== 'string') {
        errors.push("Sender is required and must be a string");
    } else if (sender.trim().length === 0) {
        errors.push("Sender cannot be empty");
    } else if (sender.length > 50) {
        errors.push("Sender name is too long (max 50 characters)");
    }

    return {
        isValid: errors.length === 0,
        errors,
        sanitizedData: data ? sanitizeString(data) : null,
        sanitizedSender: sender ? sanitizeString(sender) : null
    };
};

// Validate Socket.IO join-call payload (supports string meetingCode or { meetingCode, accessGrant })
export const validateJoinCallPayload = (payload) => {
    const rawCode = typeof payload === 'string'
        ? payload
        : (payload && typeof payload === 'object' && !Array.isArray(payload) ? payload.meetingCode : null);
    const rawGrant = (payload && typeof payload === 'object' && !Array.isArray(payload))
        ? payload.accessGrant
        : undefined;

    if (!rawCode || typeof rawCode !== 'string') {
        return { isValid: false, error: "Invalid meeting code format" };
    }

    if (rawGrant !== undefined && rawGrant !== null && (typeof rawGrant !== 'string' || rawGrant.length > 2048)) {
        return { isValid: false, error: "Invalid meeting access grant format" };
    }

    const sanitized = validator.trim(rawCode).toUpperCase();
    
    if (!isValidMeetingCode(sanitized)) {
        return { 
            isValid: false, 
            error: "Meeting code must be 4-20 alphanumeric characters" 
        };
    }

    return {
        isValid: true,
        sanitizedCode: sanitized,
        accessGrant: typeof rawGrant === 'string' && rawGrant.trim() ? rawGrant.trim() : null
    };
};

// Validate Socket.IO signal payload
export const validateSignalPayload = (toId, message) => {
    const errors = [];

    if (!toId || typeof toId !== 'string') {
        errors.push("Target ID is required and must be a string");
    } else if (toId.length > 100) {
        errors.push("Target ID is too long");
    }

    if (!message || typeof message !== 'object') {
        errors.push("Signal message is required and must be an object");
    } else if (!message.type) {
        errors.push("Signal message must have a type");
    }

    return {
        isValid: errors.length === 0,
        errors
    };
};
