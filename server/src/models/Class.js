import mongoose from "mongoose";

const classSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    scheduledAt: { type: Date, required: true },
    durationMinutes: { type: Number, default: 60, min: 5, max: 480 },
    // Missing on classes made before subjects existed
    subject: { type: mongoose.Schema.Types.ObjectId, ref: "Subject" },
    // Made by an admin for the teachers: students cannot see or join it. It has no subject.
    forTeachers: { type: Boolean, default: false },
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

export default mongoose.model("Class", classSchema);
