import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { classLink } from "../invite.js";

// Teacher, in a live class: the link that brings students here
export function ShareClass({ classId, info, onClose }) {
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");
  const inputRef = useRef(null);
  const subjectId = info.subject?._id;
  const people = info.forTeachers ? "teachers" : "students";

  useEffect(() => {
    let left = false;
    async function load() {
      if (!subjectId) return setLink(classLink(classId)); // no code: a class for teachers, or an old one that is open to everyone
      try {
        const { subjects } = await api("/subjects");
        const code = subjects.find((s) => s._id === subjectId)?.code;
        if (!left) setLink(classLink(classId, code));
      } catch {
        if (!left) setNote("The link could not be loaded. Close this and open it again.");
      }
    }
    load();
    return () => { left = true; };
  }, [classId, subjectId]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setNote(`Link copied. Paste it in a message to your ${people}.`);
    } catch {
      inputRef.current.select();
      setNote("Press Ctrl+C to copy the link.");
    }
  }

  // Opens the phone's own list of apps, such as WhatsApp
  const send = () => navigator.share({ title: info.subject?.name || info.title, url: link }).catch(() => {});

  return (
    <section className="share" aria-labelledby="share-heading">
      <div className="share-head">
        <h2 id="share-heading">Invite your {people}</h2>
        <button type="button" className="btn plain" onClick={onClose}>Close</button>
      </div>
      <p>{info.forTeachers
        ? "Teachers open this link, log in, and come straight into this class. Students cannot join."
        : "Students open this link, log in or sign up, and come straight into this class."}</p>
      <div className="share-row">
        <input ref={inputRef} readOnly value={link} aria-label="Class link" onFocus={(e) => e.target.select()} />
        <button type="button" className="btn" disabled={!link} onClick={copy}>Copy link</button>
        {navigator.share && <button type="button" className="btn plain" disabled={!link} onClick={send}>Send</button>}
      </div>
      <p className="small" role="status">{note || (info.forTeachers ? "Teachers also see this class on their own page." : "Anyone with this link can join, so send it only to your students.")}</p>
    </section>
  );
}
