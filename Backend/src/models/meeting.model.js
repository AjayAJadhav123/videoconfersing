import mongoose, { Schema } from "mongoose";
import bcrypt from "bcrypt";

const meetingSchema = new Schema(
    {
        meetingCode: { 
            type: String, 
            required: true,
            unique: true,
            index: true
        },
        hostId: { 
            type: mongoose.Schema.Types.ObjectId, 
            ref: 'User',
            required: true 
        },
        hostUsername: { 
            type: String, 
            required: true 
        },
        isPrivate: { 
            type: Boolean, 
            default: false 
        },
        password: { 
            type: String,
            default: null 
        },
        participants: [{
            userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
            username: { type: String },
            joinedAt: { type: Date, default: Date.now }
        }],
        createdAt: { 
            type: Date, 
            default: Date.now, 
            required: true,
            expires: 86400 // Auto-delete after 24 hours
        },
        endedAt: { 
            type: Date 
        },
        isActive: {
            type: Boolean,
            default: true
        }
    }
);

// Hash password before saving if it's set
meetingSchema.pre('save', async function(next) {
    if (this.isModified('password') && this.password) {
        this.password = await bcrypt.hash(this.password, 10);
    }
    next();
});

// Method to verify meeting password
meetingSchema.methods.verifyPassword = async function(password) {
    if (!this.password) {
        return true; // No password set, allow entry
    }
    return await bcrypt.compare(password, this.password);
};

// Method to check if user is host
meetingSchema.methods.isHost = function(userId) {
    return this.hostId.toString() === userId.toString();
};

// Method to add participant
meetingSchema.methods.addParticipant = function(userId, username) {
    const exists = this.participants.some(p => p.userId.toString() === userId.toString());
    if (!exists) {
        this.participants.push({
            userId,
            username,
            joinedAt: new Date()
        });
    }
};

const Meeting = mongoose.model("Meeting", meetingSchema);

export { Meeting };
