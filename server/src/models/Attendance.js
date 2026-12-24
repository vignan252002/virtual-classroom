import mongoose from "mongoose";

const attendanceSchema = new mongoose.Schema({
  classId: { type: mongoose.Schema.Types.ObjectId, ref: "Class", required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  joinedAt: { type: Date, default: Date.now },
});

// One attendance record per student per class
attendanceSchema.index({ classId: 1, userId: 1 }, { unique: true });

export default mongoose.model("Attendance", attendanceSchema);
