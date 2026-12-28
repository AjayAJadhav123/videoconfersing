import httpStatus from "http-status";
import { User } from "../models/user.model.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { getJwtSecret } from "../middleware/auth.middleware.js";

const DUMMY_PASSWORD_HASH = "$2b$10$CwTycUXWue0Thq9StjUM0uJ8hN2k2D7i1V0E2b2zB7M8H9hS7p7mK";

const login = async (req, res) => {
    const { username, password } = req.body;
    
    if (!username || !password) {
        return res.status(400).json({ message: "Username and password are required" });
    }
    
    try {
        const user = await User.findOne({ username });
        if (!user) {
            await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
            return res.status(httpStatus.UNAUTHORIZED).json({ message: "Invalid credentials" });
        }
        
        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (isPasswordValid) {
            // Generate JWT token
            const token = jwt.sign(
                { 
                    userId: user._id,
                    username: user.username,
                    name: user.name
                },
                getJwtSecret(),
                { expiresIn: '7d' }
            );

            return res.status(httpStatus.OK).json({ 
                token: token,
                user: {
                    username: user.username,
                    name: user.name
                }
            });
        } else {
            return res.status(httpStatus.UNAUTHORIZED).json({ message: "Invalid credentials" });
        }

    } catch (e) {
        console.error("Login error:", e);
        return res.status(500).json({ message: "Internal server error" });
    }
};

const register = async (req, res) => {
    const { name, username, password } = req.body;

    try {
        const existingUser = await User.findOne({ username });
        if (existingUser) {
            return res.status(httpStatus.CONFLICT).json({ message: "User already exists" });
        }
        
        const hashedPassword = await bcrypt.hash(password, 10);

        const newUser = new User({
            name: name,
            username: username,
            password: hashedPassword
        });

        await newUser.save();
        res.status(httpStatus.CREATED).json({ message: "User registered successfully" });

    } catch (e) {
        console.error("Register error:", e);
        res.status(500).json({ message: "Internal server error" });
    }
};

const addToActivity = async (req, res) => {
    try {
        const { meetingCode } = req.body;
        const userId = req.user.userId; // From JWT middleware
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({ 
                success: false,
                message: "User not found" 
            });
        }

        // Add meeting to user's activity
        if (!user.meetings) {
            user.meetings = [];
        }
        
        user.meetings.push({
            meetingCode,
            date: new Date()
        });
        
        await user.save();

        res.status(200).json({ 
            success: true,
            message: "Meeting added to activity", 
            meetingCode 
        });
    } catch (error) {
        console.error("Add activity error:", error);
        res.status(500).json({ 
            success: false,
            message: "Failed to add meeting activity" 
        });
    }
};

const getAllActivity = async (req, res) => {
    try {
        const userId = req.user.userId; // From JWT middleware
        
        const user = await User.findById(userId).select('meetings').lean();
        if (!user) {
            return res.status(404).json({ 
                success: false,
                message: "User not found" 
            });
        }

        // Return user's meeting history
        const meetings = user.meetings || [];
        
        res.status(200).json(meetings);
    } catch (error) {
        console.error("Get all activity error:", error);
        res.status(500).json({ 
            success: false,
            message: "Failed to fetch meeting activity" 
        });
    }
};

export { login, register, addToActivity, getAllActivity };
