export function initials(name = "") {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return letters.map((w) => w[0].toUpperCase()).join("") || "?";
}

export function clock(date) {
  return new Date(date).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function day(date) {
  return new Date(date).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
}

export function minutesText(n) {
  if (n < 1) return "less than a minute";
  if (n < 60) return `${n} minute${n === 1 ? "" : "s"}`;
  const h = Math.floor(n / 60);
  const m = n % 60;
  return `${h} hour${h === 1 ? "" : "s"}${m ? ` ${m} min` : ""}`;
}

// Classes show their subject first, and the topic too when it says something more
export function naming(cls) {
  const name = cls.subject?.name || cls.title;
  return { name, topic: cls.title !== name ? cls.title : "" };
}

// Start, end and current state of a class: "upcoming", "live" or "ended"
export function timing(cls, now) {
  const start = new Date(cls.scheduledAt).getTime();
  const length = (cls.durationMinutes || 60) * 60000;
  const end = start + length;
  const state = now < start ? "upcoming" : now < end ? "live" : "ended";
  return {
    start,
    end,
    state,
    minutesIn: Math.floor((now - start) / 60000),
    progress: Math.min(1, Math.max(0, (now - start) / length)),
  };
}
