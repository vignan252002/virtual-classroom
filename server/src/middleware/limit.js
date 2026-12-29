export const MINUTE = 60 * 1000;

// Allows `max` tries per key in each time window. Kept in memory, so a restart clears it.
// Take a try before doing the work (so many requests at once are counted too), and give it
// back when the try turns out to be fine.
export function createLimiter({ max, windowMs }) {
  const windows = new Map(); // key -> { used, endsAt }

  return {
    take(key) {
      const now = Date.now();
      if (windows.size > 5000) {
        for (const [k, w] of windows) if (w.endsAt <= now) windows.delete(k);
      }
      let current = windows.get(key);
      if (!current || current.endsAt <= now) {
        current = { used: 0, endsAt: now + windowMs };
        windows.set(key, current);
      }
      if (current.used >= max) return false;
      current.used += 1;
      return true;
    },
    giveBack(key) {
      const current = windows.get(key);
      if (current?.used > 0) current.used -= 1;
    },
  };
}

// The visitor's address. On Render every request arrives through Cloudflare, which sets this header.
export function clientIp(req) {
  return (process.env.RENDER && req.headers["cf-connecting-ip"]) || req.socket.remoteAddress;
}

export function tooMany(res) {
  return res.status(429).json({ error: "Too many tries. Please wait 15 minutes and try again." });
}
