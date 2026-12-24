import mongoose from "mongoose";
import Class from "./models/Class.js";
import Attendance from "./models/Attendance.js";
import { canJoinClass } from "./access.js";
import { verifyToken } from "./middleware/auth.js";

// Mesh WebRTC: every participant connects directly to every other one.
// This server only relays signaling messages (offers, answers, ICE candidates),
// plus chat, raise-hand and mic/camera state. Keep rooms small (about 4-6 people).
const MAX_PER_ROOM = 6;

// What other people in the room need to know about someone
function describe(socket) {
  return {
    id: socket.id,
    name: socket.user.name,
    role: socket.user.role,
    mic: socket.data.mic ?? true,
    cam: socket.data.cam ?? true,
    hand: socket.data.hand ?? false,
  };
}

export function setupSignaling(io) {
  io.use((socket, next) => {
    try {
      socket.user = verifyToken(socket.handshake.auth?.token);
      next();
    } catch {
      next(new Error("Unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    let currentRoom = null;

    async function joinRoom(classId) {
      if (!mongoose.isValidObjectId(classId)) {
        return socket.emit("room-error", "Invalid class");
      }
      const cls = await Class.findById(classId);
      if (!cls) return socket.emit("room-error", "Class not found");
      if (!(await canJoinClass(socket.user, cls))) {
        return socket.emit("room-error", "You are not enrolled in this subject. Ask the teacher for the subject code.");
      }
      await cls.populate([
        { path: "teacher", select: "name" },
        { path: "subject", select: "name" },
      ]);

      const members = await io.in(classId).fetchSockets();
      if (members.length >= MAX_PER_ROOM) {
        return socket.emit("room-error", "This class is full");
      }
      if (!socket.connected) return; // left while we were looking the class up

      currentRoom = classId;
      socket.join(classId);

      socket.emit("room-info", {
        title: cls.title,
        subject: cls.subject,
        teacher: cls.teacher?.name || "Unknown",
        scheduledAt: cls.scheduledAt,
        durationMinutes: cls.durationMinutes,
      });
      // Tell the newcomer who is already here; the newcomer sends the offers.
      socket.emit("room-peers", members.map(describe));

      // Record attendance for students (once per class)
      if (socket.user.role === "student") {
        try {
          await Attendance.updateOne(
            { classId, userId: socket.user.id },
            { $setOnInsert: { joinedAt: new Date() } },
            { upsert: true }
          );
        } catch (err) {
          console.error("Attendance error:", err.message);
        }
      }
    }

    socket.on("join-room", (classId) => {
      joinRoom(classId).catch((err) => {
        console.error("Join error:", err.message);
        socket.emit("room-error", "Could not join the class. Please try again.");
      });
    });

    // Relay offers, answers and ICE candidates to one specific peer in the same room
    socket.on("signal", (msg) => {
      const to = msg?.to;
      if (!currentRoom || !msg?.data) return;
      if (!io.sockets.adapter.rooms.get(currentRoom)?.has(to)) return;
      io.to(to).emit("signal", { from: describe(socket), data: msg.data });
    });

    socket.on("chat", (text) => {
      if (!currentRoom || typeof text !== "string" || !text.trim()) return;
      io.to(currentRoom).emit("chat", {
        from: socket.user.name,
        role: socket.user.role,
        text: text.slice(0, 500),
        at: Date.now(),
      });
    });

    // Mic, camera and raised hand. Remembered so people who join later see them too.
    socket.on("status", (status) => {
      socket.data.mic = !!status?.mic;
      socket.data.cam = !!status?.cam;
      socket.data.hand = !!status?.hand;
      if (currentRoom) socket.to(currentRoom).emit("peer-status", describe(socket));
    });

    socket.on("disconnect", () => {
      if (currentRoom) socket.to(currentRoom).emit("peer-left", socket.id);
    });
  });
}
