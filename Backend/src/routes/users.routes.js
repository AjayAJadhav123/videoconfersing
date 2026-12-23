import { Router } from "express";
import { login, register, addToActivity, getAllActivity } from "../controllers/user.controllers.js";
import { verifyToken } from "../middleware/auth.middleware.js";
import { validateRegister, validateLogin, validateMeetingCode } from "../middleware/validation.middleware.js";

const router = Router();

// Public routes
router.route("/login").post(validateLogin, login);
router.route("/register").post(validateRegister, register);

// Protected routes - require authentication
router.route("/add_to_activity").post(verifyToken, validateMeetingCode, addToActivity);
router.route("/get_all_activity").get(verifyToken, getAllActivity);

export default router;