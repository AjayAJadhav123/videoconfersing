import mongoose, { Schema } from "mongoose";

export const MAX_TRANSCRIPT_SEGMENTS = 5000;

const transcriptSegmentSchema = new Schema({
    speaker: {
        type: String,
        required: true
    },
    speakerId: {
        type: String,
        required: true
    },
    text: {
        type: String,
        required: true
    },
    timestamp: {
        type: Date,
        default: Date.now,
        required: true
    },
    duration: {
        type: Number, // Duration in milliseconds
        default: 0
    },
    confidence: {
        type: Number, // Speech recognition confidence (0-1)
        default: 1
    }
});

const transcriptSchema = new Schema({
    meetingCode: {
        type: String,
        required: true,
        index: true
    },
    meetingId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Meeting',
        required: true
    },
    segments: [transcriptSegmentSchema],
    startedAt: {
        type: Date,
        default: Date.now,
        required: true
    },
    endedAt: {
        type: Date
    },
    duration: {
        type: Number, // Total duration in milliseconds
        default: 0
    },
    language: {
        type: String,
        default: 'en-US'
    },
    participantCount: {
        type: Number,
        default: 0
    },
    wordCount: {
        type: Number,
        default: 0
    },
    createdBy: {
        userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        username: { type: String }
    }
}, {
    timestamps: true
});

// Index for efficient queries
transcriptSchema.index({ meetingCode: 1, createdAt: -1 });
transcriptSchema.index({ meetingId: 1 });

// Method to add a segment
transcriptSchema.methods.addSegment = function(speaker, speakerId, text, confidence = 1) {
    if (this.segments.length >= MAX_TRANSCRIPT_SEGMENTS) {
        throw new Error(`Maximum transcript segment capacity (${MAX_TRANSCRIPT_SEGMENTS}) reached`);
    }
    this.segments.push({
        speaker,
        speakerId,
        text,
        timestamp: new Date(),
        confidence
    });
    
    // Update word count
    this.wordCount = this.segments.reduce((count, segment) => {
        return count + segment.text.split(/\s+/).length;
    }, 0);
    
    return this.save();
};

// Method to end transcription
transcriptSchema.methods.endTranscription = function() {
    this.endedAt = new Date();
    this.duration = this.endedAt - this.startedAt;
    return this.save();
};

// Method to get formatted transcript
transcriptSchema.methods.getFormattedTranscript = function() {
    return this.segments.map(segment => {
        const time = new Date(segment.timestamp).toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });
        return `[${time}] ${segment.speaker}: ${segment.text}`;
    }).join('\n');
};

// Method to search transcript
transcriptSchema.methods.searchText = function(query) {
    // Escape special regex characters to prevent ReDoS attacks
    const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escapedQuery, 'i');
    return this.segments.filter(segment => regex.test(segment.text));
};

const Transcript = mongoose.model("Transcript", transcriptSchema);

export { Transcript };
