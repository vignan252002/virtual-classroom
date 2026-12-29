import { useState } from "react";
import { api } from "../api.js";

// Runs one request at a time and keeps its error or success message next to the form
function useAction(onChange) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  async function run(action, message = "") {
    setBusy(true);
    setError("");
    setDone("");
    try {
      const result = await action();
      setDone(typeof message === "function" ? message(result) : message);
      await onChange();
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const status = (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      {done && <p className="done" role="status">{done}</p>}
    </>
  );
  return { busy, run, status };
}

// Student: enroll with a code and see enrolled subjects
export function StudentSubjects({ subjects, onChange }) {
  const [code, setCode] = useState("");
  const { busy, run, status } = useAction(onChange);

  async function join(e) {
    e.preventDefault();
    const ok = await run(
      () => api("/subjects/join", { method: "POST", body: { code } }),
      (data) => `You are enrolled in ${data.subject.name}.`
    );
    if (ok) setCode("");
  }

  return (
    <section className="section" aria-labelledby="subjects-heading">
      <h2 id="subjects-heading">My subjects</h2>
      {subjects.length > 0 && (
        <ul className="subjects">
          {subjects.map((s) => (
            <li key={s._id} className="subject">
              <span className="period-title">{s.name}</span>
              <span className="muted small">{s.teacher?.name || "Unknown"}</span>
            </li>
          ))}
        </ul>
      )}
      <form className="schedule" onSubmit={join}>
        <label className="field">Subject code from your teacher
          <input className="code-input" value={code} onChange={(e) => setCode(e.target.value)}
            maxLength={10} autoComplete="off" autoCapitalize="characters" spellCheck="false" required />
        </label>
        <button className="btn" disabled={busy}>Enroll</button>
      </form>
      {status}
    </section>
  );
}

// Teacher: create subjects, share codes and manage who is enrolled
export function TeacherSubjects({ subjects, user, onChange }) {
  const [name, setName] = useState("");
  const [openId, setOpenId] = useState(null);
  const { busy, run, status } = useAction(onChange);
  const open = subjects.find((s) => s._id === openId);

  async function create(e) {
    e.preventDefault();
    const ok = await run(
      () => api("/subjects", { method: "POST", body: { name } }),
      (data) => `${data.subject.name} is ready. Give students the code ${data.subject.code}.`
    );
    if (ok) setName("");
  }

  function remove(s) {
    if (!confirm(`Delete the subject "${s.name}" and its student list?`)) return;
    run(() => api(`/subjects/${s._id}`, { method: "DELETE" }), `${s.name} was deleted.`);
  }

  function changeCode(s) {
    if (!confirm(`Make a new code for ${s.name}? The old code stops working. Students already enrolled stay enrolled.`)) return;
    run(() => api(`/subjects/${s._id}/code`, { method: "POST" }), (data) => `The new code for ${s.name} is ${data.code}.`);
  }

  return (
    <section className="section" aria-labelledby="subjects-heading">
      <h2 id="subjects-heading">My subjects</h2>
      {subjects.length > 0 && (
        <ul className="subjects">
          {subjects.map((s) => (
            <li key={s._id} className="subject">
              <span className="period-title">{s.name}</span>
              {s.teacher?._id !== user.id && <span className="muted small">{s.teacher?.name || "Unknown"}</span>}
              <span className="small">Code <strong className="code">{s.code}</strong></span>
              <div className="actions">
                <button className="link" aria-expanded={openId === s._id}
                  onClick={() => setOpenId(openId === s._id ? null : s._id)}>
                  {s.students.length} {s.students.length === 1 ? "student" : "students"}
                </button>
                <button className="link" disabled={busy} onClick={() => changeCode(s)}>New code</button>
                <button className="link danger" disabled={busy} onClick={() => remove(s)}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {open && <Students key={open._id} subject={open} onChange={onChange} onClose={() => setOpenId(null)} />}
      <form className="schedule" onSubmit={create}>
        <label className="field">New subject name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
        </label>
        <button className="btn plain" disabled={busy}>Add subject</button>
      </form>
      {status}
    </section>
  );
}

function Students({ subject, onChange, onClose }) {
  const [email, setEmail] = useState("");
  const { busy, run, status } = useAction(onChange);
  const path = `/subjects/${subject._id}/students`;

  async function add(e) {
    e.preventDefault();
    if (await run(() => api(path, { method: "POST", body: { email } }), `${email} is enrolled.`)) setEmail("");
  }

  function remove(s) {
    if (!confirm(`Remove ${s.name} from ${subject.name}? They cannot use the code again, but you can add them back by email.`)) return;
    run(() => api(`${path}/${s._id}`, { method: "DELETE" }), `${s.name} was removed.`);
  }

  return (
    <div className="panel">
      <div className="panel-head">
        <h3>Students in {subject.name}</h3>
        <button className="btn plain" onClick={onClose}>Close</button>
      </div>
      {subject.students.length === 0 ? (
        <p className="muted">Nobody is enrolled yet. Share the code <strong className="code">{subject.code}</strong> or add a student by email.</p>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr><th scope="col">Student</th><th scope="col">Email</th><th scope="col">Manage</th></tr>
            </thead>
            <tbody>
              {subject.students.map((s) => (
                <tr key={s._id}>
                  <td className="strong">{s.name}</td>
                  <td>{s.email}</td>
                  <td>
                    <button className="link danger" disabled={busy} aria-label={`Remove ${s.name}`} onClick={() => remove(s)}>Remove</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <form className="schedule" onSubmit={add}>
        <label className="field">Add a student by email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" required />
        </label>
        <button className="btn" disabled={busy}>Add student</button>
      </form>
      {status}
    </div>
  );
}
