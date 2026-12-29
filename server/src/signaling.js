import mongoose from "mongoose";
import Class from "./models/Class.js";
import Attendance from "./models/Attendance.js";
import { canJoinClass } from "./access.js";
import { userFromToken } from "./middleware/auth.js";
import { createLimiter } from "./middleware/limit.js";

// Mesh WebRTC: every participant connects directly to every other one.
// This server only relays signaling messages (offers, answers, ICE candidates),
// plus chat, raise-hand and mic/camera state. Keep rooms small (about 4-6 people).
const MAX_PER_ROOM = 6;

const chatLimit = createLimiter({ max: 8, windowMs: 10 * 1000 });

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

// Take someone out of a live class and tell them why
function sendOut(socket, reason) {
  socket.emit("room-closed", reason);
  socket.disconnect(true);
}

// A teacher removed this student from the subject, so end any of its classes they are in
export function removeFromLiveClasses(io, userId, subjectId) {
  for (const socket of io.sockets.sockets.values()) {
    if (socket.user.id === userId && socket.data.subjectId === subjectId) {
      sendOut(socket, "The teacher removed you from this subject.");
    }
  }
}

// This account was removed, so end every live class it is in
export function removeFromAllClasses(io, userId, reason) {
  for (const socket of io.sockets.sockets.values()) {
    if (socket.user.id === userId) sendOut(socket, reason);
  }
}

export function setupSignaling(io) {
  io.use(async (socket, next) => {
    try {
      socket.user = await userFromToken(socket.handshake.auth?.token);
      next(socket.user ? undefined : new Error("Unauthorized"));
    } catch {
      next(new Error("The server could not check your login. Please try again."));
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
        return socket.emit("room-error", cls.forTeachers
          ? "This class is only for teachers."
          : "You are not enrolled in this subject. Ask the teacher for the subject code.");
      }
      await cls.populate([
        { path: "teacher", select: "name" },
        { path: "subject", select: "name" },
      ]);

      // Left, or already joined, while we were looking the class up
      if (!socket.connected || currentRoom) return;

      // From here to the join nothing waits, so two people cannot take the last place
      const inRoom = () =>
        [...(io.sockets.adapter.rooms.get(cls.id) || [])].map((id) => io.sockets.sockets.get(id)).filter(Boolean);
      // One place per person: a newer tab or a reconnect replaces the older one
      inRoom()
        .filter((other) => other.user.id === socket.user.id)
        .forEach((other) => sendOut(other, "You opened this class somewhere else, so it was closed here."));
      const members = inRoom();
      if (members.length >= MAX_PER_ROOM) {
        return socket.emit("room-error", "This class is full");
      }

      currentRoom = cls.id;
      socket.data.subjectId = cls.subject?.id;
      socket.join(cls.id);
      // Everyone sees who is here, even if the newcomer never sends video
      socket.to(cls.id).emit("peer-joined", describe(socket));

      socket.emit("room-info", {
        title: cls.title,
        subject: cls.subject,
        forTeachers: cls.forTeachers,
        teacher: cls.teacher?.name || "Unknown",
        scheduledAt: cls.scheduledAt,
        durationMinutes: cls.durationMinutes,
      });
      // Tell the newcomer who is already here; the newcomer sends the offers.
      socket.emit("room-peers", members.map(describe));

      // Record attendance once per class: students, or teachers when the class is for them
      if (socket.user.role === (cls.forTeachers ? "teacher" : "student")) {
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
      if (!chatLimit.take(socket.user.id)) {
        return socket.emit("chat-refused", text.slice(0, 500));
      }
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
