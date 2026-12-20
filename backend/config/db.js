const dns = require("node:dns");
const mongoose = require("mongoose");

if (!process.env.VERCEL) dns.setServers(["8.8.8.8", "1.1.1.1"]);

let connectionPromise;

const connectDB = async () => {
    if (mongoose.connection.readyState === 1) return mongoose.connection;
    if (mongoose.connection.readyState === 2 && connectionPromise) return connectionPromise;

    if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required to connect to MongoDB.");
    connectionPromise = mongoose.connect(process.env.MONGODB_URI)
        .then(() => {
            console.log("MongoDB Connected Successfully");
            console.log("Database:", mongoose.connection.name);
            return mongoose.connection;
        })
        .catch((error) => {
            connectionPromise = null;
            console.error("MongoDB Connection Failed:", error.message);
            throw error;
        });
    return connectionPromise;
};

module.exports = connectDB;