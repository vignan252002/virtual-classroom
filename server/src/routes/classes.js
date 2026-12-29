import { Router } from "express";
import mongoose from "mongoose";
import Class from "../models/Class.js";
import Attendance from "../models/Attendance.js";
import AgentRun from "../models/AgentRun.js";
import Subject from "../models/Subject.js";
import User from "../models/User.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { wrap } from "../middleware/wrap.js";
import { visibleClasses } from "../access.js";
import { agentOrchestrator } from "../agents/index.js";
import { classInsightsPlan } from "../agents/classInsights.js";

const router = Router();
router.use(requireAuth);

// Students see the classes of subjects they are enrolled in; teachers see their own
router.get("/", wrap(async (req, res) => {
  const docs = await Class.find(await visibleClasses(req.user))
    .sort({ scheduledAt: 1 })
    .populate("teacher", "name")
    .populate("subject", "name");
  const classes = docs.map((doc) => doc.toObject());
  // Students also see which classes they attended
  if (req.user.role === "student") {
    const records = await Attendance.find({ userId: req.user.id }).select("classId");
    const attended = new Set(records.map((r) => r.classId.toString()));
    for (const c of classes) c.attended = attended.has(c._id.toString());
  }
  res.json({ classes });
}));

router.post("/", requireRole("teacher", "admin"), wrap(async (req, res) => {
  const { subjectId, scheduledAt, durationMinutes = 60 } = req.body;
  const forTeachers = req.body.forTeachers === true;
  if (forTeachers && req.user.role !== "admin") {
    return res.status(403).json({ error: "Only the admin can schedule a class for teachers" });
  }
  const topic = typeof req.body.title === "string" ? req.body.title.trim() : "";
  if ((!forTeachers && !mongoose.isValidObjectId(subjectId)) || !scheduledAt) {
    return res.status(400).json({ error: "Subject and date/time are required" });
  }
  const when = new Date(scheduledAt);
  if (Number.isNaN(when.getTime())) {
    return res.status(400).json({ error: "Invalid date/time" });
  }
  const minutes = Number(durationMinutes);
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 480) {
    return res.status(400).json({ error: "Length must be between 5 and 480 minutes" });
  }
  if (forTeachers) {
    const created = await Class.create({
      title: topic || "Teachers’ meeting",
      forTeachers,
      scheduledAt: when,
      durationMinutes: minutes,
      teacher: req.user.id,
    });
    return res.status(201).json({ class: created });
  }
  const subject = await Subject.findById(subjectId);
  if (!subject) return res.status(404).json({ error: "Subject not found" });
  if (req.user.role !== "admin" && subject.teacher.toString() !== req.user.id) {
    return res.status(403).json({ error: "Only the subject teacher can schedule its classes" });
  }
  const created = await Class.create({
    title: topic || subject.name,
    subject: subject._id,
    scheduledAt: when,
    durationMinutes: minutes,
    teacher: subject.teacher,
  });
  res.status(201).json({ class: created });
}));

router.delete("/:id", requireRole("teacher", "admin"), wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: "Bad class id" });
  }
  const cls = await Class.findById(req.params.id);
  if (!cls) return res.status(404).json({ error: "Class not found" });
  if (req.user.role !== "admin" && cls.teacher.toString() !== req.user.id) {
    return res.status(403).json({ error: "Only the class teacher can delete it" });
  }
  await cls.deleteOne();
  // Both hold student names or emails, so they go with the class
  await Attendance.deleteMany({ classId: cls._id });
  await AgentRun.deleteMany({ classId: cls._id });
  res.json({ ok: true });
}));

router.post("/:id/insights", requireRole("teacher", "admin"), wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: "Bad class id" });
  }
  const cls = await Class.findById(req.params.id);
  if (!cls) return res.status(404).json({ error: "Class not found" });
  if (req.user.role !== "admin" && cls.teacher.toString() !== req.user.id) {
    return res.status(403).json({ error: "Only the class teacher can generate insights" });
  }
  if (cls.forTeachers) return res.status(400).json({ error: "Insights are for classes with students" });

  try {
    const run = await agentOrchestrator.run({
      type: "class-insights",
      requestedBy: req.user.id,
      classId: cls._id,
      plan: classInsightsPlan,
    });
    res.json({ runId: run._id, status: run.status, report: run.result });
  } catch (err) {
    console.error("Class insights workflow failed:", err.message);
    res.status(500).json({ error: "Could not generate class insights", runId: err.runId });
  }
}));

router.get("/:id/attendance", requireRole("teacher", "admin"), wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: "Bad class id" });
  }
  const cls = await Class.findById(req.params.id);
  if (!cls) return res.status(404).json({ error: "Class not found" });
  if (req.user.role !== "admin" && cls.teacher.toString() !== req.user.id) {
    return res.status(403).json({ error: "Only the class teacher can view attendance" });
  }
  const records = await Attendance.find({ classId: cls._id })
    .sort({ joinedAt: 1 })
    .populate("userId", "name email");
  // Who should be here: all teachers or the enrolled students. Unknown for old classes without a subject.
  let expected = null;
  if (cls.forTeachers) {
    expected = await User.find({ role: "teacher" }).select("name email").sort({ name: 1 });
  } else if (cls.subject) {
    const subject = await Subject.findById(cls.subject).populate("students", "name email");
    expected = subject?.students || [];
  }
  const joined = new Set(records.map((r) => String(r.userId?._id)));
  const absent = expected && expected.filter((u) => !joined.has(String(u._id)));
  res.json({ attendance: records, absent });
}));

export default router;
