import { Router } from "express";
import mongoose from "mongoose";
import Class from "../models/Class.js";
import Subject from "../models/Subject.js";
import TeacherInvite from "../models/TeacherInvite.js";
import User from "../models/User.js";
import { createInvite } from "../invites.js";
import { mailInvite } from "../mail.js";
import { CLIENT_ORIGINS } from "../origins.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { wrap } from "../middleware/wrap.js";
import { removeFromAllClasses } from "../signaling.js";

// Admins only: who teaches here, and invitations for new teachers
const router = Router();
router.use(requireAuth, requireRole("admin"));

// The website the admin is using, so the link leads back to it. Only our own websites are accepted.
function websiteOf(req) {
  try {
    const { origin, host, pathname } = new URL(req.body.site);
    return CLIENT_ORIGINS.includes(origin) || host === req.get("host") ? origin + pathname : null;
  } catch {
    return null;
  }
}

router.get("/", wrap(async (_req, res) => {
  const [teachers, invites, subjects] = await Promise.all([
    User.find({ role: "teacher" }).select("name email").sort({ name: 1 }),
    TeacherInvite.find({ usedAt: null }).select("email expiresAt").sort({ email: 1 }),
    Subject.find().select("name teacher").sort({ name: 1 }),
  ]);
  const subjectsOf = (t) => subjects.filter((s) => s.teacher.toString() === t.id).map((s) => s.name);
  res.json({
    teachers: teachers.map((t) => ({ _id: t.id, name: t.name, email: t.email, subjects: subjectsOf(t) })),
    invites,
  });
}));

router.post("/invites", wrap(async (req, res) => {
  const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) {
    return res.status(400).json({ error: "Enter the teacher's email" });
  }
  const site = websiteOf(req);
  if (!site) return res.status(400).json({ error: "Open the website at its usual address and try again" });
  const user = await User.findOne({ email });
  if (user) {
    return res.status(409).json({ error: `That email already has ${user.role === "admin" ? "an" : "a"} ${user.role} account` });
  }
  const { code, expiresAt } = await createInvite(email);
  // After the # so that the secret is not sent to web servers and does not end up in their logs
  const link = `${site}#${new URLSearchParams({ teacher: email, code })}`;
  const sent = await mailInvite({ to: email, link, admin: req.user.name, expiresAt });
  res.status(201).json({ email, link, expiresAt, sent });
}));

router.delete("/invites/:id", wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Bad invitation id" });
  await TeacherInvite.deleteOne({ _id: req.params.id });
  res.json({ ok: true });
}));

// Remove a teacher. Someone else takes over their subjects and classes, so students keep their
// places: the teacher in handTo, or otherwise the admin. To come back they need a new invitation.
router.delete("/:id", wrap(async (req, res) => {
  const { id } = req.params;
  const teacher = mongoose.isValidObjectId(id) ? await User.findOne({ _id: id, role: "teacher" }) : null;
  if (!teacher) return res.status(404).json({ error: "Teacher not found" });

  const { handTo } = req.body;
  if (handTo) {
    const next = handTo !== id && mongoose.isValidObjectId(handTo) && (await User.findOne({ _id: handTo, role: "teacher" }));
    if (!next) return res.status(400).json({ error: "Choose another teacher to take over" });
  }
  const to = { $set: { teacher: handTo || req.user.id } };
  const handOver = async () => {
    await Subject.updateMany({ teacher: id }, to);
    await Class.updateMany({ teacher: id }, to);
  };
  await handOver();
  await User.deleteOne({ _id: id, role: "teacher" });
  await handOver(); // anything they made in the moment before the account was gone
  removeFromAllClasses(req.app.get("io"), id, "The admin removed your teacher account.");
  res.json({ ok: true });
}));

export default router;
