import { useEffect, useState } from "react";
import { classLink } from "../invite.js";
import { Button } from "../ui/button.tsx";

// Teacher, outside the class: copies the link that brings students to it
export function CopyLink({ classId, code, name, onError }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(classLink(classId, code));
      setCopied(true);
    } catch {
      onError("The link could not be copied. Join the class and use Share class link there.");
    }
  }

  return (
    <Button size="lg" variant="secondary" onClick={copy} aria-label={`${copied ? "Link copied" : "Copy link"}: ${name}`}>
      <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
    </Button>
  );
}
