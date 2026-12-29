import { Router } from "express";
import bcrypt from "bcryptjs";
import User from "../models/User.js";
import { signToken, requireAuth } from "../middleware/auth.js";
import { MINUTE, clientIp, createLimiter, tooMany } from "../middleware/limit.js";

const router = Router();

// Wrong passwords. A whole class can share one address, so the address limit is higher.
const loginFromAddress = createLimiter({ max: 10, windowMs: 15 * MINUTE }); // one account, one address
const loginAccount = createLimiter({ max: 100, windowMs: 15 * MINUTE }); // one account, any address
const loginAddress = createLimiter({ max: 100, windowMs: 15 * MINUTE }); // any account, one address
const signUps = createLimiter({ max: 100, windowMs: 15 * MINUTE });
const teacherCodes = createLimiter({ max: 10, windowMs: 15 * MINUTE });

const text = (value) => (typeof value === "string" ? value.trim() : "");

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
    const ip = clientIp(req);
    if (!signUps.take(ip)) return tooMany(res);
    const { password, role } = req.body;
    const name = text(req.body.name);
    const email = text(req.body.email).toLowerCase();
    if (!name || !email || !password || typeof password !== "string") {
      return res.status(400).json({ error: "Name, email and password are required" });
    }
    if (name.length > 80 || email.length > 254 || password.length > 200) {
      return res.status(400).json({ error: "That name, email or password is too long" });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters" });
    }
    const safeRole = role === "teacher" ? "teacher" : "student";
    if (safeRole === "teacher") {
      if (!teacherCodes.take(ip)) return tooMany(res);
      const refused = teacherSignupError(req.body.teacherCode);
      if (refused) return res.status(403).json({ error: refused });
      teacherCodes.giveBack(ip);
    }
    const exists = await User.findOne({ email });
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
    const email = text(req.body.email).toLowerCase();
    const password = typeof req.body.password === "string" ? req.body.password : "";
    const ip = clientIp(req);
    const tries = [[loginFromAddress, `${ip} ${email}`], [loginAddress, ip], [loginAccount, email]];
    if (!tries.every(([limiter, key]) => limiter.take(key))) return tooMany(res);

    const user = await User.findOne({ email });
    const ok = user && (await bcrypt.compare(password, user.passwordHash));
    if (!ok) return res.status(401).json({ error: "Wrong email or password" });
    tries.forEach(([limiter, key]) => limiter.giveBack(key));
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
