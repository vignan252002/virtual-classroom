import { useEffect, useState } from "react";
import { api } from "../api.js";
import { day } from "../format.js";
import { Button } from "../ui/button.tsx";
import { useConfirm } from "./Confirm.jsx";

// Admin: invite teachers by email, see who teaches here, and remove them.
// onChange runs after subjects moved to someone else.
export function Teachers({ onChange }) {
  const [data, setData] = useState(null); // { teachers, invites }
  const [email, setEmail] = useState("");
  const [made, setMade] = useState(null); // the newest invitation: { email, link, expiresAt, sent }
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
      setMade(await api("/teachers/invites", { method: "POST", body: { email: address, site: `${window.location.origin}${import.meta.env.BASE_URL}` } }));
      setEmail("");
    });

  function cancel(i) {
    ask({
      title: `Cancel the invitation for ${i.email}?`,
      description: "Their link stops working.",
      confirmLabel: "Cancel invitation",
      danger: true,
      onConfirm: () => run(async () => {
        await api(`/teachers/invites/${i._id}`, { method: "DELETE" });
        if (made?.email === i.email) setMade(null);
      }),
    });
  }

  function remove(t) {
    const others = data.teachers.filter((o) => o._id !== t._id);
    let handTo = ""; // empty: the admin
    ask({
      title: `Remove ${t.name}?`,
      description: "They are logged out and cannot log in again. To come back, they need a new invitation from you.",
      children: t.subjects.length > 0 && (
        <label className="field">Who takes over {t.subjects.join(", ")}?
          <select key={t._id} defaultValue="" onChange={(e) => { handTo = e.target.value; }}>
            <option value="">Me</option>
            {others.map((o) => <option key={o._id} value={o._id}>{o.name} ({o.email})</option>)}
          </select>
        </label>
      ),
      confirmLabel: "Remove teacher",
      danger: true,
      onConfirm: () => run(async () => {
        await api(`/teachers/${t._id}`, { method: "DELETE", body: { handTo } });
        onChange();
      }),
    });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(made.link);
      setCopied(true);
    } catch {
      setError("The link could not be copied. Select it in the box and copy it.");
    }
  }

  return (
    <section className="section" aria-labelledby="teachers-heading">
      <h2 id="teachers-heading">Invite a teacher</h2>
      <form className="schedule" onSubmit={(e) => { e.preventDefault(); invite(email); }}>
        <label className="field grow">Teacher’s email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" maxLength={254} required />
        </label>
        <Button type="submit" size="lg" disabled={busy}>{busy ? "Please wait" : "Send invitation"}</Button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}

      {made && (
        <div className="panel" role="status">
          <h3>{made.sent ? `Invitation sent to ${made.email}` : `The email to ${made.email} was not sent`}</h3>
          <p>{made.sent
            ? "The teacher opens the link in the email, chooses a password and can start. If it does not arrive, they should look in spam."
            : "The invitation is ready. Copy the link and send it to the teacher yourself."}</p>
          {!made.sent && <label className="field">Link for this teacher only
            <input value={made.link} readOnly onFocus={(e) => e.target.select()} />
          </label>}
          <div><Button size="lg" variant={made.sent ? "secondary" : undefined} onClick={copy}>{copied ? "Copied" : "Copy link"}</Button></div>
          <p className="muted">The link works once, until {day(made.expiresAt)}. Send it to nobody else.</p>
        </div>
      )}

      {data?.invites.length > 0 && (
        <>
          <h3>Waiting to sign up</h3>
          <People heads={["Email", "Link works until", "Manage"]}>
            {data.invites.map((i) => (
              <tr key={i._id}>
                <td className="strong">{i.email}</td>
                <td>{new Date(i.expiresAt) > new Date() ? day(i.expiresAt) : "Ran out"}</td>
                <td className="cell-end">
                  <span className="row-actions">
                    <button className="link" disabled={busy} aria-label={`Send a new link to ${i.email}`} onClick={() => invite(i.email)}>Send again</button>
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
            <People heads={["Name", "Email", "Subjects", "Manage"]}>
              {data.teachers.map((t) => (
                <tr key={t._id}>
                  <td className="strong">{t.name}</td>
                  <td>{t.email}</td>
                  <td>{t.subjects.join(", ") || "No subjects"}</td>
                  <td className="cell-end">
                    <button className="link danger" disabled={busy} aria-label={`Remove ${t.name}, ${t.email}`} onClick={() => remove(t)}>Remove</button>
                  </td>
                </tr>
              ))}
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
