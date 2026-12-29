import { useEffect, useState } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import Login from "./pages/Login.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Room from "./pages/Room.jsx";
import JoinByLink from "./pages/JoinByLink.jsx";
import { getSession, saveSession, clearSession } from "./api.js";
import TeacherInvite from "./pages/TeacherInvite.jsx";
import { readInvite, readTeacherInvite } from "./invite.js";

export default function App() {
  const [session, setSession] = useState(getSession());
  const [ended, setEnded] = useState(false); // the server refused the login they had
  const { hash } = useLocation();
  const invite = readInvite(hash);
  const teacherInvite = readTeacherInvite(hash);

  useEffect(() => {
    const onEnded = () => {
      setSession(null);
      setEnded(true);
    };
    window.addEventListener("session-ended", onEnded);
    return () => window.removeEventListener("session-ended", onEnded);
  }, []);

  const onLogin = (s) => {
    setEnded(false);
    saveSession(s);
    setSession(s);
  };
  const onLogout = () => {
    clearSession();
    setSession(null);
  };

  if (teacherInvite) return <TeacherInvite invite={teacherInvite} user={session?.user} onLogin={onLogin} />;

  if (!session) {
    return (
      <Routes>
        <Route path="*" element={<Login onLogin={onLogin} invited={!!invite} ended={ended} />} />
      </Routes>
    );
  }

  if (invite) return <JoinByLink invite={invite} user={session.user} onLogout={onLogout} />;

  return (
    <Routes>
      <Route path="/" element={<Dashboard session={session} onLogout={onLogout} />} />
      <Route path="/room/:classId" element={<Room session={session} />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
