import Subject from "./models/Subject.js";

// Classes made before subjects existed have no subject. They stay open to everyone.

// Database filter for the classes a user may see
export async function visibleClasses(user) {
  if (user.role === "admin") return {};
  if (user.role === "teacher") return { $or: [{ teacher: user.id }, { subject: null }] };
  const subjects = await Subject.find({ students: user.id }).select("_id");
  return { $or: [{ subject: { $in: subjects.map((s) => s._id) } }, { subject: null }] };
}

// May this user enter this class's live room? Expects the class without populated fields.
export async function canJoinClass(user, cls) {
  if (user.role === "admin" || !cls.subject) return true;
  if (cls.teacher.toString() === user.id) return true;
  return !!(await Subject.findOne({ _id: cls.subject, students: user.id }));
}
