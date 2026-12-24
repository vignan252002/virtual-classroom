import { Router } from "express";
import bcrypt from "bcryptjs";
import User from "../models/User.js";
import { signToken, requireAuth } from "../middleware/auth.js";

const router = Router();

// Teachers need the invite code in TEACHER_CODE. Without one, teacher sign-up is
// open on your own computer but closed online, so strangers can never use it by accident.
function teacherSignupError(code) {
  const expected = process.env.TEACHER_CODE;
  if (!expected) {
    return process.env.NODE_ENV === "production" ? "Teacher sign-up is closed" : null;
  }
  return typeof code === "string" && code.trim() === expected ? null : "That teacher invite code is not correct";
}

// Self-registration is limited to teacher and student.
// Create an admin by changing a user's role directly in the database.
router.post("/register", async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: "Name, email and password are required" });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters" });
    }
    const safeRole = role === "teacher" ? "teacher" : "student";
    const refused = safeRole === "teacher" && teacherSignupError(req.body.teacherCode);
    if (refused) return res.status(403).json({ error: refused });
    const exists = await User.findOne({ email: email.toLowerCase() });
    if (exists) return res.status(409).json({ error: "Email already registered" });

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, passwordHash, role: safeRole });
    res.status(201).json({
      token: signToken(user),
      user: { id: user._id, name: user.name, role: user.role },
    });
  } catch (err) {
    res.status(500).json({ error: "Registration failed" });
  }
});

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: (email || "").toLowerCase() });
    const ok = user && (await bcrypt.compare(password || "", user.passwordHash));
    if (!ok) return res.status(401).json({ error: "Wrong email or password" });
    res.json({
      token: signToken(user),
      user: { id: user._id, name: user.name, role: user.role },
    });
  } catch {
    res.status(500).json({ error: "Login failed" });
  }
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

export default router;
