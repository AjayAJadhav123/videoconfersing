import { Transcript } from "../models/transcript.model.js";
import { Meeting } from "../models/meeting.model.js";

/**
 * Start a new transcription session
 * POST /api/transcription/start
 */
export const startTranscription = async (req, res) => {
    try {
        const { meetingCode, language = 'en-US' } = req.body;
        const userId = req.userId; // From JWT middleware
        const username = req.username;

        // Validate meeting code
        if (!meetingCode) {
            return res.status(400).json({
                success: false,
                message: 'Meeting code is required'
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

        // Validate required fields
        if (!meetingCode || !speaker || !speakerId || !text) {
            return res.status(400).json({
                success: false,
                message: 'Meeting code, speaker, speakerId, and text are required'
            });
        }

        // Validate text length
        if (text.length > 1000) {
            return res.status(400).json({
                success: false,
                message: 'Text segment too long. Maximum 1000 characters.'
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
                message: 'No active transcription found for this meeting'
            });
        }

        // Add segment
        await transcript.addSegment(speaker, speakerId, text, confidence || 1);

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

        if (!meetingCode) {
            return res.status(400).json({
                success: false,
                message: 'Meeting code is required'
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

        if (!meetingCode || !query) {
            return res.status(400).json({
                success: false,
                message: 'Meeting code and search query are required'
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
        
        // Set headers for file download
        res.setHeader('Content-Type', 'text/plain');
        res.setHeader('Content-Disposition', `attachment; filename="transcript-${meetingCode}.txt"`);
        
        return res.status(200).send(formattedTranscript);

    } catch (error) {
        console.error('Download transcript error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to download transcript'
        });
    }
};
