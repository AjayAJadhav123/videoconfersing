import express from "express";
import {createServer} from "http";

import {Server} from "socket.io";

import mongoose from "mongoose";
import {connectToSocket} from "./controllers/socketManager.js";

import cors from "cors";
import userRoutes from "./routes/users.routes.js";

const app = express();

const server = createServer(app);
const io = connectToSocket(server);

app.set("port",(process.env.PORT || 8080));
app.use(cors());
app.use(express.json({limit: "40mb"}));
app.use(express.urlencoded({limit:"40kb", extended:true}));

app.use("/api/users", userRoutes);
// app.use("api/v2/users", newUserRoutes);



const start = async ()=>{
    try {
        const connectionDb = await mongoose.connect("mongodb+srv://ajayjadhav82005_db_user:ajayjadhav82005_db_user@cluster0.hu0mza4.mongodb.net/videoconference?retryWrites=true&w=majority");
        console.log(`MONGO Connected DB Host: ${connectionDb.connection.host}`);
        
        server.listen(app.get("port"), ()=>{
            console.log(`Server is running on port ${app.get("port")}`);
        });
    } catch (error) {
        console.error("MongoDB Connection Error:", error.message);
        console.error("Please check your MongoDB Atlas connection string and network access settings");
        // Continue server even if DB fails for testing
        server.listen(app.get("port"), ()=>{
            console.log(`Server is running on port ${app.get("port")} (MongoDB connection failed)`);
        });
    }
}
start();