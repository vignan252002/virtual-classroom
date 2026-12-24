import { randomInt } from "crypto";
import { Router } from "express";
import mongoose from "mongoose";
import Subject from "../models/Subject.js";
import Class from "../models/Class.js";
import User from "../models/User.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { wrap } from "../middleware/wrap.js";

const router = Router();
router.use(requireAuth);

const teachers = requireRole("teacher", "admin");

// No 0/O or 1/I/L, so codes are easy to read out loud
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join("");

// What a student may see: no join code and no classmates' details
const forStudent = (s) => ({ _id: s._id, name: s.name, teacher: s.teacher });

// Load the subject in the URL, or answer with an error and return null
async function ownSubject(req, res) {
  const { id } = req.params;
  const subject = mongoose.isValidObjectId(id) ? await Subject.findById(id) : null;
  if (!subject) {
    res.status(404).json({ error: "Subject not found" });
    return null;
  }
  if (req.user.role !== "admin" && subject.teacher.toString() !== req.user.id) {
    res.status(403).json({ error: "Only the subject teacher can do this" });
    return null;
  }
  return subject;
}

router.get("/", wrap(async (req, res) => {
  if (req.user.role === "student") {
    const subjects = await Subject.find({ students: req.user.id })
      .sort({ name: 1 })
      .populate("teacher", "name");
    return res.json({ subjects: subjects.map(forStudent) });
  }
  const filter = req.user.role === "admin" ? {} : { teacher: req.user.id };
  const subjects = await Subject.find(filter)
    .sort({ name: 1 })
    .populate("teacher", "name")
    .populate("students", "name email");
  res.json({ subjects });
}));

router.post("/", teachers, wrap(async (req, res) => {
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  if (!name || name.length > 100) {
    return res.status(400).json({ error: "Enter a subject name of up to 100 characters" });
  }
  for (let attempt = 1; ; attempt += 1) {
    try {
      const subject = await Subject.create({ name, teacher: req.user.id, code: newCode() });
      return res.status(201).json({ subject });
    } catch (err) {
      // 11000 means the code is already taken: try another one
      if (err.code !== 11000 || attempt >= 5) throw err;
    }
  }
}));

// A student enrolls with the code from their teacher
router.post("/join", requireRole("student"), wrap(async (req, res) => {
  const code = String(req.body.code || "").replace(/[\s-]/g, "").toUpperCase();
  const subject = code && (await Subject.findOneAndUpdate(
    { code },
    { $addToSet: { students: req.user.id } },
    { new: true }
  ).populate("teacher", "name"));
  if (!subject) {
    return res.status(404).json({ error: "No subject has that code. Check it with your teacher." });
  }
  res.json({ subject: forStudent(subject) });
}));

// The teacher adds a student who already has an account
router.post("/:id/students", teachers, wrap(async (req, res) => {
  const subject = await ownSubject(req, res);
  if (!subject) return;
  const email = String(req.body.email || "").trim().toLowerCase();
  const student = email && (await User.findOne({ email, role: "student" }));
  if (!student) {
    return res.status(404).json({ error: "No student account uses that email. Ask them to sign up first." });
  }
  await Subject.updateOne({ _id: subject._id }, { $addToSet: { students: student._id } });
  res.json({ ok: true });
}));

router.delete("/:id/students/:studentId", teachers, wrap(async (req, res) => {
  const subject = await ownSubject(req, res);
  if (!subject) return;
  if (!mongoose.isValidObjectId(req.params.studentId)) {
    return res.status(400).json({ error: "Bad student id" });
  }
  await Subject.updateOne({ _id: subject._id }, { $pull: { students: req.params.studentId } });
  res.json({ ok: true });
}));

router.delete("/:id", teachers, wrap(async (req, res) => {
  const subject = await ownSubject(req, res);
  if (!subject) return;
  const count = await Class.countDocuments({ subject: subject._id });
  if (count > 0) {
    return res.status(409).json({ error: `Delete this subject's classes first (${count} left)` });
  }
  await subject.deleteOne();
  res.json({ ok: true });
}));

export default router;
