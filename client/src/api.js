// Address of the server. Empty when the server delivers this website itself (and in
// development); set VITE_SERVER_URL when the website is hosted elsewhere, like GitHub Pages.
export const SERVER_URL = (import.meta.env.VITE_SERVER_URL || "").replace(/\/+$/, "");

// Logins last 7 days; after that the server refuses them, so ask for a new login
function expired(token) {
  const { exp } = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
  return exp * 1000 <= Date.now();
}

export function getSession() {
  try {
    const raw = localStorage.getItem("session");
    const session = raw ? JSON.parse(raw) : null;
    return session && !expired(session.token) ? session : null;
  } catch {
    return null;
  }
}

export function saveSession(session) {
  localStorage.setItem("session", JSON.stringify(session));
}

export function clearSession() {
  localStorage.removeItem("session");
}

// The server no longer accepts this login, for example because the account was deleted
export function endSession(token) {
  if (getSession()?.token !== token) return; // already logged out, or logged in again
  clearSession();
  window.dispatchEvent(new Event("session-ended"));
}

export async function api(path, { method = "GET", body } = {}) {
  const session = getSession();
  const res = await fetch(`${SERVER_URL}/api${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => {
    throw new Error("Could not reach the server. It may be starting up, so try again in a minute.");
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && session) endSession(session.token);
  if (!res.ok) throw Object.assign(new Error(data.error || "Something went wrong"), { status: res.status });
  return data;
}
