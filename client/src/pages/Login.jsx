import { useState } from "react";
import { api } from "../api.js";
import { Logo } from "../components/Icons.jsx";
import { SlowNotice } from "../components/Slow.jsx";
import { ThemeSwitch } from "../components/ThemeSwitch.jsx";
import { Button } from "../ui/button.tsx";
import { SegmentedControl } from "../ui/segmented-control.tsx";

const MIN_PASSWORD = 6;

export default function Login({ onLogin, invited, ended }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "student", teacherCode: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const short = MIN_PASSWORD - form.password.length;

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
      <div className="login-picture" aria-hidden="true" />
      <form className="login" onSubmit={submit}>
        <div className="login-top">
          <span className="brand"><Logo />Classroom</span>
          <ThemeSwitch />
        </div>
        <h1>{mode === "login" ? "Log in to join your class" : "Create your account"}</h1>
        {ended && <p role="status">You were logged out. Please log in again.</p>}
        {invited && <p>{mode === "login" ? "New here? Choose Sign up. You go straight to the class after that." : "You go straight to the class after that."}</p>}
        <SegmentedControl
          size="lg" fullWidth aria-label="Log in or sign up" value={mode} disabled={busy}
          onChange={(next) => { setError(""); setMode(next); }}
          options={[{ value: "login", label: "Log in" }, { value: "register", label: "Sign up" }]}
        />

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
              <label className="field">Teacher code
                <input value={form.teacherCode} onChange={set("teacherCode")} autoComplete="off" autoCapitalize="characters"
                  spellCheck="false" maxLength={20} aria-describedby="teacher-hint" />
                <span id="teacher-hint" className="code-hint">The admin gives you this code. Use the email they invited.</span>
              </label>
            )}
          </>
        )}
        <label className="field">Email
          <input type="email" value={form.email} onChange={set("email")} autoComplete="email" required />
        </label>
        <label className="field">Password
          <input
            type="password"
            value={form.password}
            onChange={set("password")}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            aria-describedby={mode === "register" ? "password-hint" : undefined}
            required
          />
        </label>
        {mode === "register" && (
          <p id="password-hint" className={`code-hint ${short <= 0 ? "ok" : ""}`}>
            {form.password === "" ? `Use ${MIN_PASSWORD} or more characters`
              : short > 0 ? `${short} more ${short === 1 ? "character" : "characters"} needed` : "Long enough"}
          </p>
        )}

        {error && <p className="error" role="alert">{error}</p>}
        <Button type="submit" size="lg" disabled={busy}>{busy ? "Please wait" : mode === "login" ? "Log in" : "Create account"}</Button>
        <SlowNotice waiting={busy} />
      </form>
    </main>
  );
}
