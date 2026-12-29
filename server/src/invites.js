import { createHash, randomInt } from "crypto";
import TeacherInvite from "./models/TeacherInvite.js";
import User from "./models/User.js";

const DAYS_VALID = 14;
// No 0/O or 1/I/L, so codes are easy to read out loud
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

const tidy = (code) => (typeof code === "string" ? code.replace(/[\s-]/g, "").toUpperCase() : "");
const fingerprint = (code) => createHash("sha256").update(tidy(code)).digest("hex");

// Without an admin, teachers can sign up freely on your own computer but never online
export const invitesRequired = () => process.env.NODE_ENV === "production" || !!process.env.ADMIN_EMAIL;

// Make a code for this email. An earlier code for the same email stops working.
export async function createInvite(email) {
  const letters = Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
  const expiresAt = new Date(Date.now() + DAYS_VALID * 24 * 60 * 60 * 1000);
  await TeacherInvite.updateOne(
    { email },
    { $set: { codeHash: fingerprint(letters), expiresAt, usedAt: null } },
    { upsert: true }
  );
  return { code: `${letters.slice(0, 4)}-${letters.slice(4)}`, expiresAt };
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
