// Backend URL: empty in development (Vite proxy), set VITE_SERVER_URL in production.
export const SERVER_URL = import.meta.env.VITE_SERVER_URL || "";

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
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}
