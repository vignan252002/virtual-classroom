import { useState } from "react";
import { api } from "../api.js";
import { subjectTones } from "../format.js";
import { Card, CardHeader, CardContent, CardFooter } from "../ui/card.tsx";
import { Button } from "../ui/button.tsx";
import { EmptyState } from "../ui/empty-state.tsx";
import { Spinner } from "../ui/spinner.tsx";
import { useConfirm } from "./Confirm.jsx";
import { CheckIcon } from "./Icons.jsx";
import { MoreMenu } from "./MoreMenu.jsx";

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

const CODE_LENGTH = 6;

// Student: enroll with a code and see enrolled subjects
export function StudentSubjects({ subjects, onChange }) {
  const tone = subjectTones(subjects);
  const [code, setCode] = useState("");
  const [result, setResult] = useState(null); // { ok, text } from the last try
  const [busy, setBusy] = useState(false);
  const typed = code.replace(/[\s-]/g, "").length;

  async function join(e) {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    try {
      const { subject } = await api("/subjects/join", { method: "POST", body: { code } });
      setCode("");
      setResult({ ok: true, text: `You are enrolled in ${subject.name}.` });
      await onChange();
    } catch (err) {
      setResult({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }

  // What the box says while someone types, checks and finishes
  const state = busy ? "busy" : result ? (result.ok ? "ok" : "bad") : typed === CODE_LENGTH ? "ready" : "";
  const hint = busy
    ? "Checking the code"
    : result?.text || (typed === 0
      ? `The code has ${CODE_LENGTH} letters and numbers`
      : typed > CODE_LENGTH
        ? `That is too long. The code has ${CODE_LENGTH} characters.`
        : typed === CODE_LENGTH ? "Ready. Press Enroll." : `${typed} of ${CODE_LENGTH} characters`);

  return (
    <section className="section" aria-labelledby="subjects-heading">
      <h2 id="subjects-heading">My subjects</h2>
      <form className="schedule" onSubmit={join}>
        <label className="field">Subject code from your teacher
          <span className={`code-box ${state}`}>
            <input className="code-input" value={code} onChange={(e) => { setCode(e.target.value); setResult(null); }}
              maxLength={10} autoComplete="off" autoCapitalize="characters" spellCheck="false" readOnly={busy}
              aria-invalid={state === "bad"} aria-describedby="code-hint" required />
            <span className="code-mark" aria-hidden="true">
              {state === "busy" && <Spinner size={20} />}
              {(state === "ok" || state === "ready") && <CheckIcon />}
            </span>
          </span>
        </label>
        <Button type="submit" size="lg" disabled={busy || typed !== CODE_LENGTH}>Enroll</Button>
      </form>
      <p id="code-hint" className={`code-hint ${state}`} role={result || busy ? "status" : undefined}>{hint}</p>
      {subjects.length === 0 ? (
        <EmptyState title="No subjects yet" text="Your subjects show here after you enter a code." />
      ) : (
        <ul className="cards">
          {subjects.map((s) => (
            <Card as="li" key={s._id} className={tone(s._id)}><CardHeader title={s.name} description={s.teacher?.name || "Unknown"} /></Card>
          ))}
        </ul>
      )}
    </section>
  );
}

// Teacher: create subjects, share codes and manage who is enrolled
export function TeacherSubjects({ subjects, user, onChange }) {
  const tone = subjectTones(subjects);
  const [name, setName] = useState("");
  const [openId, setOpenId] = useState(null);
  const { busy, run, status } = useAction(onChange);
  const [ask, confirmDialog] = useConfirm();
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
    ask({
      title: `Delete ${s.name}?`,
      description: "Its student list is deleted too.",
      confirmLabel: "Delete subject",
      danger: true,
      onConfirm: () => run(() => api(`/subjects/${s._id}`, { method: "DELETE" }), `${s.name} was deleted.`),
    });
  }

  function changeCode(s) {
    ask({
      title: `Make a new code for ${s.name}?`,
      description: "The old code stops working. Students already enrolled stay enrolled.",
      confirmLabel: "Make new code",
      onConfirm: () =>
        run(() => api(`/subjects/${s._id}/code`, { method: "POST" }), (data) => `The new code for ${s.name} is ${data.code}.`),
    });
  }

  return (
    <section className="section" aria-labelledby="subjects-heading">
      <h2 id="subjects-heading">My subjects</h2>
      {subjects.length > 0 && (
        <ul className="cards">
          {subjects.map((s) => (
            <Card as="li" key={s._id} className={tone(s._id)}>
              <CardHeader title={s.name} description={s.teacher?._id === user.id ? "Students join with this code" : `Teacher: ${s.teacher?.name || "Unknown"}`}
                action={<MoreMenu label={`Manage ${s.name}`} items={[
                  { label: "New code", onSelect: () => changeCode(s) },
                  { label: "Delete subject", danger: true, divider: true, onSelect: () => remove(s) },
                ]} />} />
              <CardContent className="card-body"><strong className="code">{s.code}</strong></CardContent>
              <CardFooter>
                <Button size="lg" variant="secondary" aria-expanded={openId === s._id} onClick={() => setOpenId(openId === s._id ? null : s._id)}>
                  {s.students.length} {s.students.length === 1 ? "student" : "students"}
                </Button>
              </CardFooter>
            </Card>
          ))}
        </ul>
      )}
      {open && <Students key={open._id} subject={open} onChange={onChange} onClose={() => setOpenId(null)} />}
      <form className="schedule" onSubmit={create}>
        <label className="field">New subject name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
        </label>
        <Button type="submit" size="lg" variant="secondary" disabled={busy}>Add subject</Button>
      </form>
      {status}
      {confirmDialog}
    </section>
  );
}

function Students({ subject, onChange, onClose }) {
  const [email, setEmail] = useState("");
  const { busy, run, status } = useAction(onChange);
  const [ask, confirmDialog] = useConfirm();
  const path = `/subjects/${subject._id}/students`;

  async function add(e) {
    e.preventDefault();
    if (await run(() => api(path, { method: "POST", body: { email } }), `${email} is enrolled.`)) setEmail("");
  }

  function remove(s) {
    ask({
      title: `Remove ${s.name} from ${subject.name}?`,
      description: "They cannot use the code again, but you can add them back by email.",
      confirmLabel: "Remove student",
      danger: true,
      onConfirm: () => run(() => api(`${path}/${s._id}`, { method: "DELETE" }), `${s.name} was removed.`),
    });
  }

  return (
    <div className="panel">
      <div className="panel-head">
        <h3>Students in {subject.name}</h3>
        <Button variant="secondary" onClick={onClose}>Close</Button>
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
                  <td className="cell-end">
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
        <Button type="submit" size="lg" disabled={busy}>Add student</Button>
      </form>
      {status}
      {confirmDialog}
    </div>
  );
}
