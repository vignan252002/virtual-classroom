// Address of the server. Empty when the server delivers this website itself (and in
// development); set VITE_SERVER_URL when the website is hosted elsewhere, like GitHub Pages.
export const SERVER_URL = (import.meta.env.VITE_SERVER_URL || "").replace(/\/+$/, "");

export function getSession() {
  try {
    const raw = localStorage.getItem("session");
    return raw ? JSON.parse(raw) : null;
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
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}
