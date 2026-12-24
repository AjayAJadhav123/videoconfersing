import { Router } from "express";
import {
    startTranscription,
    addSegment,
    stopTranscription,
    getTranscript,
    searchTranscript,
    downloadTranscript
} from "../controllers/transcription.controllers.js";
import { verifyToken } from "../middleware/auth.middleware.js";

const router = Router();

// All transcription routes require authentication
router.post("/start", verifyToken, startTranscription);
router.post("/segment", verifyToken, addSegment);
router.post("/stop", verifyToken, stopTranscription);
router.get("/:meetingCode", verifyToken, getTranscript);
router.post("/search", verifyToken, searchTranscript);
router.get("/download/:meetingCode", verifyToken, downloadTranscript);

export default router;
