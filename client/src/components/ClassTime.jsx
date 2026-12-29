import { lazy, Suspense } from "react";

function PlainTime({ value, onChange }) {
  return (
    <label className="field">Starts
      <input type="datetime-local" value={value} onChange={(e) => onChange(e.target.value)} required />
    </label>
  );
}

// The calendar is large, so it is only fetched when a teacher schedules. If that fails, the browser's own box is used.
const Picker = lazy(() => import("./ClassTimePicker.jsx").catch(() => ({ default: PlainTime })));

export function ClassTime(props) {
  return (
    <div className="class-time">
      <Suspense fallback={<PlainTime {...props} />}><Picker {...props} /></Suspense>
    </div>
  );
}
