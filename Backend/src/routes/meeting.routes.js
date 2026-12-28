import { Router } from "express";
import { 
    createMeeting, 
    validateMeetingAccess, 
    getMeetingInfo,
    endMeeting,
    getIceServers
} from "../controllers/meeting.controllers.js";
import { verifyToken } from "../middleware/auth.middleware.js";
import { validateMeetingCode } from "../middleware/validation.middleware.js";

const router = Router();

// All meeting routes require authentication
router.use(verifyToken);

// Create a new meeting
router.post("/create", createMeeting);

// Validate access to a meeting (checks password if required)
router.post("/validate-access", validateMeetingCode, validateMeetingAccess);

// Get STUN/TURN ICE server configuration (authenticated)
router.get("/ice-servers", getIceServers);

// Get meeting info (public info)
router.get("/info/:meetingCode", getMeetingInfo);

// End meeting (host only)
router.post("/end", validateMeetingCode, endMeeting);

export default router;
