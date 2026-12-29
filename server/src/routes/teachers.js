import { Router } from "express";
import mongoose from "mongoose";
import TeacherInvite from "../models/TeacherInvite.js";
import User from "../models/User.js";
import { createInvite } from "../invites.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { wrap } from "../middleware/wrap.js";

// Admins only: who teaches here, and invitations for new teachers
const router = Router();
router.use(requireAuth, requireRole("admin"));

router.get("/", wrap(async (_req, res) => {
  const [teachers, invites] = await Promise.all([
    User.find({ role: "teacher" }).select("name email").sort({ name: 1 }),
    TeacherInvite.find({ usedAt: null }).select("email expiresAt").sort({ email: 1 }),
  ]);
  res.json({ teachers, invites });
}));

router.post("/invites", wrap(async (req, res) => {
  const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) {
    return res.status(400).json({ error: "Enter the teacher's email" });
  }
  const user = await User.findOne({ email });
  if (user) {
    return res.status(409).json({ error: `That email already has ${user.role === "admin" ? "an" : "a"} ${user.role} account` });
  }
  res.status(201).json({ email, ...(await createInvite(email)) });
}));

router.delete("/invites/:id", wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Bad invitation id" });
  await TeacherInvite.deleteOne({ _id: req.params.id });
  res.json({ ok: true });
}));

export default router;
