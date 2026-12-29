import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api.js";
import { Logo } from "../components/Icons.jsx";
import { SlowNotice } from "../components/Slow.jsx";
import { Button } from "../ui/button.tsx";

// Someone logged in opened a class link: enroll them if needed, then go to the class
export default function JoinByLink({ invite, user, onLogout }) {
  const { classId, code } = invite;
  const nav = useNavigate();
  const [error, setError] = useState("");
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let left = false;
    async function join() {
      setError("");
      try {
        if (user.role === "student" && code) await api("/subjects/join", { method: "POST", body: { code } });
      } catch (err) {
        if (left) return;
        if (err.status === 401) return onLogout(); // the link stays in the address, so it continues after login
        // An old code: students who are already enrolled still get in, and the class page tells the others
        if (err.status !== 404) return setError(err.message);
      }
      if (!left) nav(`/room/${classId}`, { replace: true });
    }
    join();
    return () => { left = true; };
  }, [classId, code, tries]);

  return (
    <main className="center">
      <div className="login-picture" aria-hidden="true" />
      <div className="login">
        <span className="brand"><Logo />Classroom</span>
        <h1>{error ? "You are not in the class yet" : "Joining your class"}</h1>
        {error && (
          <>
            <p className="error" role="alert">{error}</p>
            <Button size="lg" onClick={() => setTries(tries + 1)}>Try again</Button>
            <Button size="lg" variant="secondary" onClick={() => nav("/", { replace: true })}>Go to my classes</Button>
          </>
        )}
        <SlowNotice waiting={!error} />
      </div>
    </main>
  );
}
