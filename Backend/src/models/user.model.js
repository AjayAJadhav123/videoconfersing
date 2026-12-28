import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true },
        username: { 
            type: String, 
            required: true, 
            unique: true,
            lowercase: true,
            trim: true,
            minlength: 3,
            maxlength: 50,
            sparse: true
        },
        password: { type: String, required: true },
        meetings: [
            {
                meetingCode: { type: String, required: true },
                date: { type: Date, default: Date.now },
            },
        ],
    },
    {
        timestamps: true,
    }
);
    
const User = mongoose.model("User", userSchema);
export { User };