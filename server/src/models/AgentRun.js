import mongoose from "mongoose";

const agentStepSchema = new mongoose.Schema({
  agent: { type: String, required: true },
  status: { type: String, enum: ["completed", "failed"], required: true },
  attempts: { type: Number, default: 1 },
  startedAt: Date,
  finishedAt: Date,
  output: mongoose.Schema.Types.Mixed,
  error: String,
}, { _id: false });

const agentRunSchema = new mongoose.Schema({
  type: { type: String, required: true },
  requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  classId: { type: mongoose.Schema.Types.ObjectId, ref: "Class", required: true },
  status: { type: String, enum: ["running", "completed", "failed"], default: "running" },
  steps: [agentStepSchema],
  result: mongoose.Schema.Types.Mixed,
  error: String,
  startedAt: { type: Date, default: Date.now },
  finishedAt: Date,
}, { timestamps: true });

export default mongoose.model("AgentRun", agentRunSchema);
