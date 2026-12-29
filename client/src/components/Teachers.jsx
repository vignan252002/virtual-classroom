import { useEffect, useState } from "react";
import { api } from "../api.js";
import { day } from "../format.js";
import { Button } from "../ui/button.tsx";
import { useConfirm } from "./Confirm.jsx";

// Admin: invite teachers with a one-time code, and see who teaches here
export function Teachers() {
  const [data, setData] = useState(null); // { teachers, invites }
  const [email, setEmail] = useState("");
  const [made, setMade] = useState(null); // the newest code: { email, code, expiresAt }
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ask, confirmDialog] = useConfirm();

  // Runs one request at a time, then loads the lists again
  async function run(action) {
    setBusy(true);
    setError("");
    try {
      await action?.();
      setData(await api("/teachers"));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => { run(); }, []);

  const invite = (address) =>
    run(async () => {
      setMade(null);
      setCopied(false);
      setMade(await api("/teachers/invites", { method: "POST", body: { email: address } }));
      setEmail("");
    });

  function cancel(i) {
    ask({
      title: `Cancel the invitation for ${i.email}?`,
      description: "Their code stops working.",
      confirmLabel: "Cancel invitation",
      danger: true,
      onConfirm: () => run(async () => {
        await api(`/teachers/invites/${i._id}`, { method: "DELETE" });
        if (made?.email === i.email) setMade(null);
      }),
    });
  }

  const site = `${window.location.origin}${import.meta.env.BASE_URL}`;
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        `You are invited to teach on Classroom.\n1. Open ${site}\n2. Choose Sign up, then Teacher\n3. Use this email: ${made.email}\n4. Your teacher code: ${made.code}\nThe code works once, until ${day(made.expiresAt)}.`
      );
      setCopied(true);
    } catch {
      setError("The message could not be copied. Write the code down instead.");
    }
  }

  return (
    <section className="section" aria-labelledby="teachers-heading">
      <h2 id="teachers-heading">Invite a teacher</h2>
      <form className="schedule" onSubmit={(e) => { e.preventDefault(); invite(email); }}>
        <label className="field grow">Teacher’s email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" maxLength={254} required />
        </label>
        <Button type="submit" size="lg" disabled={busy}>Make code</Button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}

      {made && (
        <div className="panel" role="status">
          <h3>Code for {made.email}</h3>
          <p><strong className="code">{made.code}</strong></p>
          <p className="muted">Copy it now, because it is not shown again. It works once, only for this email, until {day(made.expiresAt)}.</p>
          <div><Button size="lg" onClick={copy}>{copied ? "Copied" : "Copy message for the teacher"}</Button></div>
        </div>
      )}

      {data?.invites.length > 0 && (
        <>
          <h3>Waiting to sign up</h3>
          <People heads={["Email", "Code works until", "Manage"]}>
            {data.invites.map((i) => (
              <tr key={i._id}>
                <td className="strong">{i.email}</td>
                <td>{new Date(i.expiresAt) > new Date() ? day(i.expiresAt) : "Ran out"}</td>
                <td className="cell-end">
                  <span className="row-actions">
                    <button className="link" disabled={busy} aria-label={`New code for ${i.email}`} onClick={() => invite(i.email)}>New code</button>
                    <button className="link danger" disabled={busy} aria-label={`Cancel the invitation for ${i.email}`} onClick={() => cancel(i)}>Cancel</button>
                  </span>
                </td>
              </tr>
            ))}
          </People>
        </>
      )}

      {data && (
        <>
          <h3>Teachers</h3>
          {data.teachers.length === 0 ? <p className="muted">No teachers yet</p> : (
            <People heads={["Name", "Email"]}>
              {data.teachers.map((t) => <tr key={t._id}><td className="strong">{t.name}</td><td>{t.email}</td></tr>)}
            </People>
          )}
        </>
      )}
      {confirmDialog}
    </section>
  );
}

function People({ heads, children }) {
  return (
    <div className="scroll">
      <table>
        <thead><tr>{heads.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
