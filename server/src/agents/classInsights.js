import Class from "../models/Class.js";
import Attendance from "../models/Attendance.js";
import Subject from "../models/Subject.js";
import User from "../models/User.js";

const classContextAgent = {
  name: "class-context",
  async execute({ classId }) {
    const cls = await Class.findById(classId).populate("teacher", "name");
    if (!cls) throw Object.assign(new Error("Class not found"), { retryable: false });
    const attendance = await Attendance.find({ classId }).populate("userId", "name email").sort({ joinedAt: 1 });
    // Old classes have no subject, so the best we can compare with is every student account
    const subject = cls.subject ? await Subject.findById(cls.subject) : null;
    const enrolled = subject && new Set(subject.students.map(String));
    const counted = enrolled ? attendance.filter((row) => enrolled.has(String(row.userId?._id))) : attendance;
    return {
      class: {
        id: cls._id.toString(),
        title: cls.title,
        subject: subject?.name || null,
        scheduledAt: cls.scheduledAt,
        teacher: cls.teacher?.name || "Unknown",
      },
      attendance: counted.map((row) => ({ name: row.userId?.name || "Deleted user", email: row.userId?.email || null, joinedAt: row.joinedAt })),
      basis: enrolled ? "enrolled" : "registered",
      expectedStudents: enrolled ? enrolled.size : await User.countDocuments({ role: "student" }),
      notEnrolled: attendance.length - counted.length,
    };
  },
};

const attendanceAnalysisAgent = {
  name: "attendance-analysis",
  async execute({ previous }) {
    const attended = previous.attendance.length;
    const expected = previous.expectedStudents;
    return {
      ...previous,
      metrics: {
        attended,
        expectedStudents: expected,
        attendanceRate: expected ? Math.round((attended / expected) * 100) : null,
        firstJoinAt: previous.attendance[0]?.joinedAt || null,
        lastJoinAt: previous.attendance.at(-1)?.joinedAt || null,
      },
    };
  },
};

const reportQualityAgent = {
  name: "report-quality",
  async execute({ previous }) {
    if (!previous.class?.id || !Number.isInteger(previous.metrics?.attended)) {
      throw Object.assign(new Error("Report validation failed"), { retryable: false });
    }
    const notes = [
      previous.metrics.attended === 0
        ? "No attendance is recorded for this class yet."
        : "Attendance is based on the first recorded join per student.",
    ];
    if (previous.basis === "registered") {
      notes.push("This class has no subject, so it is compared with every student account.");
    }
    if (previous.notEnrolled > 0) {
      notes.push(`Joined but not enrolled now, so not counted: ${previous.notEnrolled}.`);
    }
    return { ...previous, generatedAt: new Date(), notes };
  },
};

export const classInsightsAgents = [classContextAgent, attendanceAnalysisAgent, reportQualityAgent];
export const classInsightsPlan = classInsightsAgents.map((agent) => agent.name);
