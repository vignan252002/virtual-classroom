import mongoose from "mongoose";

// A subject (for example "Cloud Computing") has one teacher and a list of enrolled students.
// Classes are single sessions scheduled under a subject.
const subjectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    code: { type: String, required: true, unique: true }, // students type this to enroll
    students: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    // Removed by the teacher: the code no longer works for them, only being added by email does
    removed: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  },
  { timestamps: true }
);
subjectSchema.index({ students: 1 });

export default mongoose.model("Subject", subjectSchema);
