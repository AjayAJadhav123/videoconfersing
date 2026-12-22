
import { Server } from "socket.io";

let connections = {};
let messages = {};
let timeOnline = {};

export const connectToSocket = (server) => {

    const io = new Server(server, {
        cors: {
            origin: "*",
            methods: ["GET", "POST"],
            allowedHeaders: ["*"],
            credentials: true
        }
    });

    io.on("connection", (socket) => {

        console.log("User connected:", socket.id);

        timeOnline[socket.id] = new Date();

        // Join Call
        socket.on("join-call", (path) => {

            if (connections[path] === undefined) {
                connections[path] = [];
            }

            connections[path].push(socket.id);

            for (let a = 0; a < connections[path].length; a++) {
                io.to(connections[path][a]).emit(
                    "user-joined",
                    socket.id,
                    connections[path]
                );
            }
        });

        // Signal
        socket.on("signal", (toId, message) => {
            io.to(toId).emit("signal", socket.id, message);
        });

        // Chat Message
        socket.on("chat-message", (data, sender) => {

            const [matchingRoom, found] =
                Object.entries(connections).reduce(
                    ([room, isFound], [roomKey, roomValue]) => {

                        if (!isFound && roomValue.includes(socket.id)) {
                            return [roomKey, true];
                        }

                        return [room, isFound];

                    },
                    ["", false]
                );

            if (found === true) {

                if (messages[matchingRoom] === undefined) {
                    messages[matchingRoom] = [];
                }

                messages[matchingRoom].push({
                    sender: sender,
                    data: data,
                    "socket-id-sender": socket.id
                });

                console.log("messages", matchingRoom, ":", sender, data);

                connections[matchingRoom].forEach((elem) => {
                    io.to(elem).emit(
                        "chat-message",
                        data,
                        sender,
                        socket.id
                    );
                });
            }
        });

        // Disconnect
        socket.on("disconnect", () => {

            console.log("User disconnected:", socket.id);

            const diffTime = Math.abs(
                new Date() - timeOnline[socket.id]
            );

            console.log("Online duration:", diffTime);

            delete timeOnline[socket.id];

            for (const [k, v] of Object.entries(connections)) {

                if (v.includes(socket.id)) {

                    for (let a = 0; a < connections[k].length; a++) {
                        io.to(connections[k][a]).emit(
                            "user-left",
                            socket.id
                        );
                    }

                    const index = connections[k].indexOf(socket.id);

                    connections[k].splice(index, 1);

                    if (connections[k].length === 0) {
                        delete connections[k];
                    }

                    break;
                }
            }
        });

    });

    return io;
};
