import { useState } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Login from "./pages/Login.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Room from "./pages/Room.jsx";
import { getSession, saveSession, clearSession } from "./api.js";

export default function App() {
  const [session, setSession] = useState(getSession());

  const onLogin = (s) => {
    saveSession(s);
    setSession(s);
  };
  const onLogout = () => {
    clearSession();
    setSession(null);
  };

  if (!session) {
    return (
      <Routes>
        <Route path="*" element={<Login onLogin={onLogin} />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/" element={<Dashboard session={session} onLogout={onLogout} />} />
      <Route path="/room/:classId" element={<Room session={session} />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
