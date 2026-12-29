import jwt from "jsonwebtoken";
import User from "../models/User.js";

export function signToken(user) {
  return jwt.sign(
    { id: user._id.toString(), name: user.name, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );
}

// Who this login belongs to, or null if it is not valid. The account is looked up every
// time, so a deleted account or a changed role counts immediately.
export async function userFromToken(token) {
  let id;
  try {
    ({ id } = jwt.verify(token, process.env.JWT_SECRET));
  } catch {
    return null;
  }
  const user = await User.findById(id).select("name role");
  return user && { id: user.id, name: user.name, role: user.role };
}

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Login required" });
  try {
    req.user = await userFromToken(token);
  } catch (err) {
    return next(err); // the database did not answer, which says nothing about the login
  }
  if (!req.user) return res.status(401).json({ error: "Please log in again" });
  next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: "You do not have permission" });
    }
    next();
  };
}
