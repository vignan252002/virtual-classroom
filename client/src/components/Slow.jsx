import { useEffect, useState } from "react";

// The free server sleeps when nobody uses it, so say why the first request takes long
export function SlowNotice({ waiting }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (!waiting) return;
    const timer = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(timer);
  }, [waiting]);
  return (
    <div className="slow" role="status">
      {waiting && slow && <p className="muted">The server is waking up. This can take up to a minute.</p>}
    </div>
  );
}
