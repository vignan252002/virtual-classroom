import mongoose from "mongoose";

// An admin's invitation for one teacher. The code itself is not kept, only a fingerprint of it.
const inviteSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    codeHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export default mongoose.model("TeacherInvite", inviteSchema);
