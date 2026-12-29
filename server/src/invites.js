import { createHash, randomBytes } from "crypto";
import TeacherInvite from "./models/TeacherInvite.js";
import User from "./models/User.js";

const DAYS_VALID = 14;

const fingerprint = (code) => createHash("sha256").update(typeof code === "string" ? code : "").digest("hex");

// Without an admin, teachers can sign up freely on your own computer but never online
export const invitesRequired = () => process.env.NODE_ENV === "production" || !!process.env.ADMIN_EMAIL;

// Make the secret part of an invitation link. An earlier link for the same email stops working.
export async function createInvite(email) {
  const code = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + DAYS_VALID * 24 * 60 * 60 * 1000);
  await TeacherInvite.updateOne(
    { email },
    { $set: { codeHash: fingerprint(code), expiresAt, usedAt: null } },
    { upsert: true }
  );
  return { code, expiresAt };
}

// Use up the code in one step, so it cannot be used twice at the same moment
export const useInvite = (email, code) =>
  TeacherInvite.findOneAndUpdate(
    { email, codeHash: fingerprint(code), usedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { usedAt: new Date() } }
  );

// The account could not be made after all: let the teacher try again
export const returnInvite = (invite) => TeacherInvite.updateOne({ _id: invite._id }, { $set: { usedAt: null } });

// ADMIN_EMAIL names the admin. The account must exist already: sign up first, then set it.
export async function makeAdmin() {
  const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  if (!email) return;
  const user = await User.findOne({ email });
  if (!user) return console.log("ADMIN_EMAIL is set, but nobody has signed up with it yet. Sign up, then restart.");
  if (user.role === "admin") return;
  await User.updateOne({ _id: user._id }, { $set: { role: "admin" } });
  console.log("The ADMIN_EMAIL account is now an admin.");
}
