import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api.js";
import { Logo } from "../components/Icons.jsx";
import { SlowNotice } from "../components/Slow.jsx";
import { Button } from "../ui/button.tsx";
import { MIN_PASSWORD } from "./Login.jsx";

// A teacher opened the link from their invitation email: they choose a password and are logged in
export default function TeacherInvite({ invite, user, onLogin }) {
  const nav = useNavigate();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const body = { name, password, email: invite.email, role: "teacher", teacherCode: invite.code };
      onLogin(await api("/auth/register", { method: "POST", body }));
      nav("/", { replace: true });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  const hasAccount = error?.status === 409;
  return (
    <main className="center">
      <div className="login-picture" aria-hidden="true" />
      <form className="login" onSubmit={submit}>
        <span className="brand"><Logo />Classroom</span>
        <h1>{hasAccount ? "You already have an account" : "Welcome, teacher"}</h1>
        {hasAccount ? (
          <>
            <p>Log in with {invite.email} and your password.</p>
            <Button size="lg" onClick={() => nav("/", { replace: true })}>{user ? "Go to my classes" : "Go to log in"}</Button>
          </>
        ) : (
          <>
            <p>Choose a password to start. Next time, log in with your email and this password.</p>
            {user && <p>This browser is logged in as {user.name}. Continuing logs that account out here.</p>}
            <label className="field">Email
              <input type="email" value={invite.email} autoComplete="username" readOnly />
            </label>
            <label className="field">Full name
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} required />
            </label>
            <label className="field">Password
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password"
                minLength={MIN_PASSWORD} maxLength={200} aria-describedby="password-hint" required />
              <span id="password-hint" className="code-hint">At least {MIN_PASSWORD} characters</span>
            </label>
            {error && <p className="error" role="alert">{error.message}</p>}
            <Button type="submit" size="lg" disabled={busy}>{busy ? "Please wait" : "Start teaching"}</Button>
            <SlowNotice waiting={busy} />
          </>
        )}
      </form>
    </main>
  );
}
