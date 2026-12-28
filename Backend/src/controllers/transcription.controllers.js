import { Transcript, MAX_TRANSCRIPT_SEGMENTS } from "../models/transcript.model.js";
import { Meeting } from "../models/meeting.model.js";
import { sanitizeString } from "../middleware/validation.middleware.js";

/**
 * Start a new transcription session
 * POST /api/transcription/start
 */
export const startTranscription = async (req, res) => {
    try {
        const { meetingCode, language = 'en-US' } = req.body;
        const userId = req.user?.userId || req.user?._id; // From JWT middleware (decoded token)
        const username = req.user?.username;

        console.log('Start transcription request:', { meetingCode, hasUserId: Boolean(userId) });

        // Validate meeting code as strict string to prevent NoSQL operator injection
        if (!meetingCode || typeof meetingCode !== 'string') {
            return res.status(400).json({
                success: false,
                message: 'Meeting code is required and must be a string'
            });
        }

        // Validate userId from JWT
        if (!userId) {
            console.error('No userId from JWT middleware');
            return res.status(401).json({
                success: false,
                message: 'Authentication failed: No user ID'
            });
        }

        // Find the meeting
        const meeting = await Meeting.findOne({ meetingCode });
        
        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: 'Meeting not found'
            });
        }

        console.log('Meeting found:', { 
            meetingCode, 
            hostId: meeting.hostId, 
            participantCount: meeting.participants.length 
        });

        // SECURITY: Verify user is host or participant
        const isHost = meeting.hostId && meeting.hostId.toString() === userId.toString();
        const isParticipant = meeting.participants.some(
            p => p.userId && p.userId.toString() === userId.toString()
        );

        console.log('Authorization check:', { isHost, isParticipant, userId });

        if (!isHost && !isParticipant) {
            return res.status(403).json({
                success: false,
                message: 'Unauthorized: You must be a participant to start transcription'
            });
        }

        // Check if transcription already exists for this meeting
        let transcript = await Transcript.findOne({
            meetingCode,
            endedAt: null // Active transcription
        });

        if (transcript) {
            return res.status(200).json({
                success: true,
                message: 'Transcription already active',
                transcript: {
                    id: transcript._id,
                    meetingCode: transcript.meetingCode,
                    startedAt: transcript.startedAt,
                    segmentCount: transcript.segments.length
                }
            });
        }

        // Create new transcription
        transcript = new Transcript({
            meetingCode,
            meetingId: meeting._id,
            language,
            createdBy: {
                userId,
                username
            },
            participantCount: meeting.participants.length
        });

        await transcript.save();

        console.log('✓ Transcription created:', transcript._id);

        return res.status(201).json({
            success: true,
            message: 'Transcription started successfully',
            transcript: {
                id: transcript._id,
                meetingCode: transcript.meetingCode,
                startedAt: transcript.startedAt,
                language: transcript.language
            }
        });

    } catch (error) {
        console.error('Start transcription error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to start transcription'
        });
    }
};

/**
 * Add a transcript segment
 * POST /api/transcription/segment
 */
export const addSegment = async (req, res) => {
    try {
        const { meetingCode, speaker, speakerId, text, confidence } = req.body;
        const userId = req.user?.userId || req.user?._id; // From JWT middleware (decoded token)

        // Validate required fields as strict strings to prevent NoSQL operator injection
        if (typeof meetingCode !== 'string' || !meetingCode.trim() ||
            typeof speaker !== 'string' || !speaker.trim() ||
            typeof speakerId !== 'string' || !speakerId.trim() ||
            typeof text !== 'string' || !text.trim()) {
            return res.status(400).json({
                success: false,
                message: 'Meeting code, speaker, speakerId, and text are required strings'
            });
        }

        // Validate text length
        if (text.length > 1000) {
            return res.status(400).json({
                success: false,
                message: 'Text segment too long. Maximum 1000 characters.'
            });
        }

        // Find the meeting and verify participant
        const meeting = await Meeting.findOne({ meetingCode });
        
        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: 'Meeting not found'
            });
        }

        // SECURITY: Verify user is host or participant
        const isHost = meeting.hostId.toString() === userId.toString();
        const isParticipant = meeting.participants.some(
            p => p.userId && p.userId.toString() === userId.toString()
        );

        if (!isHost && !isParticipant) {
            return res.status(403).json({
                success: false,
                message: 'Unauthorized: You must be a participant to add segments'
            });
        }

        // Find active transcription
        const transcript = await Transcript.findOne({
            meetingCode,
            endedAt: null
        });

        if (!transcript) {
            // Log warning for late-arriving segments without exposing raw transcript contents
            console.warn(`⚠️ Segment arrived after transcription ended for ${meetingCode} (length=${text.length})`);
            
            return res.status(410).json({
                success: false,
                message: 'Transcription has already been stopped'
            });
        }

        if (transcript.segments.length >= MAX_TRANSCRIPT_SEGMENTS) {
            return res.status(400).json({
                success: false,
                message: 'Maximum transcript segment limit reached for this meeting.'
            });
        }

        const safeSpeaker = sanitizeString(speaker);
        const safeText = sanitizeString(text);
        const safeSpeakerId = sanitizeString(speakerId);
        if (!safeSpeaker || !safeText || !safeSpeakerId) {
            return res.status(400).json({
                success: false,
                message: 'Invalid transcript segment content'
            });
        }

        // Add segment
        await transcript.addSegment(safeSpeaker, safeSpeakerId, safeText, confidence || 1);

        return res.status(200).json({
            success: true,
            message: 'Segment added successfully',
            segmentCount: transcript.segments.length
        });

    } catch (error) {
        console.error('Add segment error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to add transcript segment'
        });
    }
};

/**
 * Stop transcription
 * POST /api/transcription/stop
 */
export const stopTranscription = async (req, res) => {
    try {
        const { meetingCode } = req.body;
        const userId = req.user?.userId || req.user?._id; // From JWT middleware (decoded token)

        if (!meetingCode || typeof meetingCode !== 'string') {
            return res.status(400).json({
                success: false,
                message: 'Meeting code is required and must be a string'
            });
        }

        // Find the meeting and verify participant
        const meeting = await Meeting.findOne({ meetingCode });
        
        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: 'Meeting not found'
            });
        }

        // SECURITY: Verify user is host or participant
        const isHost = meeting.hostId.toString() === userId.toString();
        const isParticipant = meeting.participants.some(
            p => p.userId && p.userId.toString() === userId.toString()
        );

        if (!isHost && !isParticipant) {
            return res.status(403).json({
                success: false,
                message: 'Unauthorized: You must be a participant to stop transcription'
            });
        }

        // Find active transcription
        const transcript = await Transcript.findOne({
            meetingCode,
            endedAt: null
        });

        if (!transcript) {
            return res.status(404).json({
                success: false,
                message: 'No active transcription found'
            });
        }

        // End transcription
        await transcript.endTranscription();

        return res.status(200).json({
            success: true,
            message: 'Transcription stopped successfully',
            transcript: {
                id: transcript._id,
                segmentCount: transcript.segments.length,
                wordCount: transcript.wordCount,
                duration: transcript.duration
            }
        });

    } catch (error) {
        console.error('Stop transcription error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to stop transcription'
        });
    }
};

/**
 * Get transcript for a meeting
 * GET /api/transcription/:meetingCode
 */
export const getTranscript = async (req, res) => {
    try {
        const { meetingCode } = req.params;
        const userId = req.user?.userId || req.user?._id; // From JWT middleware (decoded token)

        // Find the meeting and verify participant
        const meeting = await Meeting.findOne({ meetingCode });
        
        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: 'Meeting not found'
            });
        }

        // SECURITY: Verify user is host or participant
        const isHost = meeting.hostId.toString() === userId.toString();
        const isParticipant = meeting.participants.some(
            p => p.userId && p.userId.toString() === userId.toString()
        );

        if (!isHost && !isParticipant) {
            return res.status(403).json({
                success: false,
                message: 'Unauthorized: You must be a participant to view transcript'
            });
        }

        const transcript = await Transcript.findOne({
            meetingCode
        }).sort({ createdAt: -1 });

        if (!transcript) {
            return res.status(404).json({
                success: false,
                message: 'No transcript found for this meeting'
            });
        }

        return res.status(200).json({
            success: true,
            transcript: {
                id: transcript._id,
                meetingCode: transcript.meetingCode,
                segments: transcript.segments,
                startedAt: transcript.startedAt,
                endedAt: transcript.endedAt,
                duration: transcript.duration,
                wordCount: transcript.wordCount,
                language: transcript.language,
                participantCount: transcript.participantCount
            }
        });

    } catch (error) {
        console.error('Get transcript error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve transcript'
        });
    }
};

/**
 * Search transcript
 * POST /api/transcription/search
 */
export const searchTranscript = async (req, res) => {
    try {
        const { meetingCode, query } = req.body;
        const userId = req.user?.userId || req.user?._id;

        if (typeof meetingCode !== 'string' || !meetingCode.trim() || typeof query !== 'string' || !query.trim()) {
            return res.status(400).json({
                success: false,
                message: 'Meeting code and search query must be non-empty strings'
            });
        }

        const meeting = await Meeting.findOne({ meetingCode: meetingCode.trim() });
        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: 'Meeting not found'
            });
        }

        const isHost = meeting.hostId && meeting.hostId.toString() === userId.toString();
        const isParticipant = meeting.participants.some(
            p => p.userId && p.userId.toString() === userId.toString()
        );

        if (!isHost && !isParticipant) {
            return res.status(403).json({
                success: false,
                message: 'Unauthorized: You must be a participant to search transcript'
            });
        }

        const transcript = await Transcript.findOne({
            meetingCode: meetingCode.trim()
        }).sort({ createdAt: -1 });

        if (!transcript) {
            return res.status(404).json({
                success: false,
                message: 'No transcript found'
            });
        }

        const results = transcript.searchText(query);

        return res.status(200).json({
            success: true,
            results,
            count: results.length
        });

    } catch (error) {
        console.error('Search transcript error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to search transcript'
        });
    }
};

/**
 * Download transcript
 * GET /api/transcription/download/:meetingCode
 */
export const downloadTranscript = async (req, res) => {
    try {
        const { meetingCode } = req.params;
        const userId = req.user?.userId || req.user?._id; // From JWT middleware (decoded token)

        // Find the meeting and verify participant
        const meeting = await Meeting.findOne({ meetingCode });
        
        if (!meeting) {
            return res.status(404).json({
                success: false,
                message: 'Meeting not found'
            });
        }

        // SECURITY: Verify user is host or participant
        const isHost = meeting.hostId.toString() === userId.toString();
        const isParticipant = meeting.participants.some(
            p => p.userId && p.userId.toString() === userId.toString()
        );

        if (!isHost && !isParticipant) {
            return res.status(403).json({
                success: false,
                message: 'Unauthorized: You must be a participant to download transcript'
            });
        }

        const transcript = await Transcript.findOne({
            meetingCode
        }).sort({ createdAt: -1 });

        if (!transcript) {
            return res.status(404).json({
                success: false,
                message: 'No transcript found'
            });
        }

        const formattedTranscript = transcript.getFormattedTranscript();
        const safeCode = String(meetingCode).replace(/[^A-Z0-9_-]/gi, '') || 'meeting';
        
        // Set headers for file download
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="transcript-${safeCode}.txt"`);
        
        return res.status(200).send(formattedTranscript);

    } catch (error) {
        console.error('Download transcript error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to download transcript'
        });
    }
};
