import { Router } from "express";
import mongoose from "mongoose";
import TeacherInvite from "../models/TeacherInvite.js";
import User from "../models/User.js";
import { createInvite } from "../invites.js";
import { mailInvite } from "../mail.js";
import { CLIENT_ORIGINS } from "../origins.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { wrap } from "../middleware/wrap.js";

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

export default router;
