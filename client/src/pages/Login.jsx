import { useState } from "react";
import { api } from "../api.js";
import { Logo } from "../components/Icons.jsx";

export default function Login({ onLogin }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "student", teacherCode: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const path = mode === "login" ? "/auth/login" : "/auth/register";
      const data = await api(path, { method: "POST", body: form });
      onLogin(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="center">
      <form className="login" onSubmit={submit}>
        <span className="brand"><Logo />Classroom</span>
        <h1>{mode === "login" ? "Log in to join your class" : "Create your account"}</h1>

        {mode === "register" && (
          <>
            <label className="field">Full name
              <input value={form.name} onChange={set("name")} autoComplete="name" required />
            </label>
            <label className="field">I am a
              <select value={form.role} onChange={set("role")}>
                <option value="student">Student</option>
                <option value="teacher">Teacher</option>
              </select>
            </label>
            {form.role === "teacher" && (
              <label className="field">Teacher invite code
                <input value={form.teacherCode} onChange={set("teacherCode")} autoComplete="off" />
              </label>
            )}
          </>
        )}
        <label className="field">Email
          <input type="email" value={form.email} onChange={set("email")} autoComplete="email" required />
        </label>
        <label className="field">{mode === "login" ? "Password" : "Password (6 or more characters)"}
          <input
            type="password"
            value={form.password}
            onChange={set("password")}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            required
          />
        </label>

        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn big" disabled={busy}>{busy ? "Please wait..." : mode === "login" ? "Log in" : "Sign up"}</button>

        <p className="muted small">
          {mode === "login" ? "New here? " : "Already have an account? "}
          <button type="button" className="link" onClick={() => { setError(""); setMode(mode === "login" ? "register" : "login"); }}>
            {mode === "login" ? "Sign up" : "Log in"}
          </button>
        </p>
      </form>
    </main>
  );
}
