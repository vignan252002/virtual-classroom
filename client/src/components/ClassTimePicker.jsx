import { DateTimeInput } from "@astryxdesign/core/DateTimeInput";
import "@astryxdesign/core/astryx.css";
import "./ClassTimePicker.css";

// A calendar and a list of times. Phones and tablets get their own date and time pickers instead.
const touch = window.matchMedia("(pointer: coarse)").matches;

// Choosing a day first fills in this very minute, which is rarely when a class starts, so begin at 9:00 AM instead
function startAtNine(next) {
  const now = new Date();
  const minute = `T${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  return next.slice(10, 16) === minute ? `${next.slice(0, 10)}T09:00` : next;
}

export default function ClassTimePicker({ value, missing, onChange }) {
  return (
    <DateTimeInput
      label="Starts" size="lg" width="100%"
      value={value || undefined} onChange={(next) => onChange(next && !value ? startAtNine(next) : next || "")}
      status={missing ? { type: "error", message: "Choose a day and a time" } : undefined}
      placeholder="Choose a day" timePlaceholder="Time" timeOptionInterval={touch ? undefined : 15}
    />
  );
}
