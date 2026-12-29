import "dotenv/config";
import express from "express";
import http from "http";
import { existsSync } from "fs";
import { fileURLToPath } from "url";
import cors from "cors";
import mongoose from "mongoose";
import { Server } from "socket.io";
import authRoutes from "./routes/auth.js";
import classRoutes from "./routes/classes.js";
import subjectRoutes from "./routes/subjects.js";
import teacherRoutes from "./routes/teachers.js";
import { makeAdmin } from "./invites.js";
import { setupSignaling } from "./signaling.js";

const PORT = process.env.PORT || 5000;
// Website addresses that may use this server. Separate several with commas.
const CLIENT_ORIGINS = (process.env.CLIENT_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""));

if (!process.env.JWT_SECRET) {
  console.error("Missing JWT_SECRET. Copy .env.example to .env and set it.");
  process.exit(1);
}

const app = express();
app.use(cors({ origin: CLIENT_ORIGINS }));
app.use(express.json());

app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.use("/api/auth", authRoutes);
app.use("/api/classes", classRoutes);
app.use("/api/subjects", subjectRoutes);
app.use("/api/teachers", teacherRoutes);
app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));

// Online, this server also delivers the built website. In development Vite does that instead.
const site = fileURLToPath(new URL("../../client/dist", import.meta.url));
if (existsSync(site)) {
  app.use(express.static(site));
  // Page addresses such as /room/123 are handled by the website itself
  app.get("*", (_req, res) => res.sendFile("index.html", { root: site }));
}

// Any error a route did not handle itself ends up here instead of crashing the server
app.use((err, _req, res, _next) => {
  console.error("Request failed:", err.message);
  res.status(err.status || 500).json({ error: "Something went wrong on the server" });
});

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: CLIENT_ORIGINS } });
app.set("io", io); // routes use this to reach people in live classes
setupSignaling(io);

mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    await makeAdmin();
    // On your own computer, only this computer can connect. Online, everyone can.
    const host = process.env.NODE_ENV === "production" ? undefined : "localhost";
    server.listen(PORT, host, () => console.log(`Server running on port ${PORT}`));
  })
  .catch((err) => {
    console.error("MongoDB connection failed:", err.message);
    process.exit(1);
  });
