import Subject from "./models/Subject.js";

// Classes made before subjects existed have no subject. They stay open to everyone.
// Classes for teachers have no subject either, but are closed to students.

// Database filter for the classes a user may see
export async function visibleClasses(user) {
  if (user.role === "admin") return {};
  if (user.role === "teacher") return { $or: [{ teacher: user.id }, { subject: null }] };
  const subjects = await Subject.find({ students: user.id }).select("_id");
  return { $or: [{ subject: { $in: subjects.map((s) => s._id) } }, { subject: null, forTeachers: { $ne: true } }] };
}

// May this user enter this class's live room? Expects the class without populated fields.
export async function canJoinClass(user, cls) {
  if (user.role === "admin") return true;
  if (cls.forTeachers) return user.role === "teacher";
  if (!cls.subject) return true;
  if (cls.teacher.toString() === user.id) return true;
  return !!(await Subject.findOne({ _id: cls.subject, students: user.id }));
}
