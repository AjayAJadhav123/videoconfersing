import { Router } from "express";
import { sendMessage } from "../controllers/chatbot.controllers.js";
import { verifyToken } from "../middleware/auth.middleware.js";

const router = Router();

/**
 * POST /api/chatbot/message
 * Send message to AI chatbot
 * Protected: Requires JWT authentication
 */
router.post("/message", verifyToken, sendMessage);

export default router;
