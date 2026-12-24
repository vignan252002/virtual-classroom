import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import { Logo, VideoIcon, CheckIcon } from "../components/Icons.jsx";
import { StudentSubjects, TeacherSubjects } from "../components/Subjects.jsx";
import { initials, clock, day, minutesText, naming, timing } from "../format.js";

function greeting(now) {
  const h = new Date(now).getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function Dashboard({ session, onLogout }) {
  const { user } = session;
  const canTeach = user.role === "teacher" || user.role === "admin";

  const [now, setNow] = useState(Date.now());
  const [classes, setClasses] = useState(null); // null until loaded
  const [subjects, setSubjects] = useState([]);
  const [subjectId, setSubjectId] = useState("");
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState("");
  const [length, setLength] = useState("60");
  const [error, setError] = useState("");
  const [attendance, setAttendance] = useState(null); // { title, rows, absent }
  const [insightReport, setInsightReport] = useState(null);
  const [insightBusy, setInsightBusy] = useState(false);
  const panelRef = useRef(null);

  async function load() {
    try {
      const [c, s] = await Promise.all([api("/classes"), api("/subjects")]);
      setClasses(c.classes);
      setSubjects(s.subjects);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  // Bring a report into view when it opens
  useEffect(() => {
    if (attendance || insightReport) panelRef.current?.scrollIntoView({ block: "nearest" });
  }, [attendance, insightReport]);

  async function create(e) {
    e.preventDefault();
    setError("");
    try {
      await api("/classes", {
        method: "POST",
        // Send an exact moment, so the server's own time zone does not matter
        body: { subjectId, title, scheduledAt: new Date(when).toISOString(), durationMinutes: Number(length) },
      });
      setTitle("");
      setWhen("");
      setNow(Date.now());
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function remove(c) {
    if (!confirm(`Delete "${c.name}" on ${day(c.t.start)} and its attendance records?`)) return;
    setError("");
    try {
      await api(`/classes/${c._id}`, { method: "DELETE" });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function generateInsights(c) {
    setError("");
    setInsightBusy(true);
    try {
      const data = await api(`/classes/${c._id}/insights`, { method: "POST" });
      setAttendance(null);
      setInsightReport(data.report);
    } catch (err) {
      setError(err.message);
    } finally {
      setInsightBusy(false);
    }
  }

  async function showAttendance(c) {
    setError("");
    try {
      const data = await api(`/classes/${c._id}/attendance`);
      setInsightReport(null);
      setAttendance({ title: c.name, rows: data.attendance, absent: data.absent || [] });
    } catch (err) {
      setError(err.message);
    }
  }

  const all = (classes || []).map((c) => ({ ...c, ...naming(c), t: timing(c, now) }));
  const today = new Date(now).toDateString();
  const isToday = (c) => new Date(c.t.start).toDateString() === today || c.t.state === "live";
  const periods = all.filter(isToday);
  const coming = all.filter((c) => !isToday(c) && c.t.state === "upcoming");
  const earlier = all.filter((c) => !isToday(c) && c.t.state === "ended").reverse();

  const live = periods.find((c) => c.t.state === "live");
  const next = all.find((c) => c.t.state === "upcoming");
  const isMine = (c) => user.role === "admin" || c.teacher?._id === user.id;
  const teacherName = (c) => (c.teacher?._id === user.id ? "You" : c.teacher?.name || "Unknown");

  function summary() {
    if (!classes) return error ? "Your classes could not be loaded." : "Loading your classes...";
    if (live) {
      const ago = live.t.minutesIn < 1 ? "just started" : `started ${minutesText(live.t.minutesIn)} ago`;
      return `${live.name} ${ago}.`;
    }
    if (next) {
      const date = isToday(next) ? "today" : `on ${day(next.t.start)}`;
      return `Your next class is ${next.name}, ${date} at ${clock(next.t.start)}.`;
    }
    if (subjects.length === 0) {
      return canTeach
        ? "Start by adding a subject, then schedule its classes."
        : "Enter the subject code from your teacher to see your classes.";
    }
    return canTeach ? "Nothing is scheduled. Add your next class below." : "No classes are scheduled yet.";
  }

  const manage = (c) =>
    canTeach && isMine(c) && (
      <div className="actions">
        <button className="link" onClick={() => showAttendance(c)}>Attendance</button>
        <button className="link" disabled={insightBusy} onClick={() => generateInsights(c)}>Insights</button>
        <button className="link danger" onClick={() => remove(c)}>Delete</button>
      </div>
    );

  const attended = (c) =>
    c.attended ? <span className="mark"><CheckIcon />Attended</span> : <span>Not attended</span>;

  return (
    <>
      <header className="topbar">
        <div className="topbar-in">
          <span className="brand"><Logo />Classroom</span>
          <div className="who">
            <span className="avatar" aria-hidden="true">{initials(user.name)}</span>
            <span><strong>{user.name}</strong><br /><span className="muted small">{user.role[0].toUpperCase() + user.role.slice(1)}</span></span>
          </div>
          <button className="btn plain" onClick={onLogout}>Log out</button>
        </div>
      </header>

      <main className="page">
        <div className="hero">
          <div className="hero-text">
            <p className="muted small">
              {new Date(now).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}
            </p>
            <h1>{greeting(now)}, {user.name.split(" ")[0]}</h1>
            <p>{summary()}</p>
          </div>
          {live && (
            <Link className="btn big" to={`/room/${live._id}`}><VideoIcon />Join {live.name}</Link>
          )}
        </div>

        {error && <p className="error" role="alert">{error}</p>}

        {classes && (
          <section className="section" aria-labelledby="periods-heading">
            <h2 id="periods-heading">Today's periods</h2>
            {periods.length === 0 ? (
              <p className="empty">No classes today.</p>
            ) : (
              <ol className="periods">
                {periods.map((c) => (
                  <li key={c._id} className={`period ${c.t.state}`}>
                    {c.t.state === "live" && (
                      <span className="progress" style={{ width: `${c.t.progress * 100}%` }} aria-hidden="true" />
                    )}
                    <span className="mark">
                      {c.t.state === "live" && <><span className="live-dot" aria-hidden="true" /><strong>Live,</strong></>}
                      {clock(c.t.start)} to {clock(c.t.end)}
                    </span>
                    <span className="period-title">{c.name}</span>
                    {c.topic && <span>{c.topic}</span>}
                    <span>{teacherName(c)}</span>
                    <div className="period-foot">
                      {c.t.state === "live" && <Link className="btn" to={`/room/${c._id}`}>Join class</Link>}
                      {c.t.state === "upcoming" && <Link className="btn plain" to={`/room/${c._id}`}>Join early</Link>}
                      {c.t.state === "ended" && (
                        <>
                          {user.role === "student" ? attended(c) : <span>Ended</span>}
                          {/* Classes can run over, so today's rooms stay reachable */}
                          <Link className="link" to={`/room/${c._id}`}>Open room</Link>
                        </>
                      )}
                      {manage(c)}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}

        {insightReport && (
          <section className="panel" ref={panelRef} aria-labelledby="insights-heading">
            <div className="panel-head">
              <h2 id="insights-heading">Insights: {insightReport.class.subject || insightReport.class.title}</h2>
              <button className="btn plain" onClick={() => setInsightReport(null)}>Close</button>
            </div>
            <p>
              <strong>{insightReport.metrics.attended}</strong> of{" "}
              <strong>{insightReport.metrics.expectedStudents}</strong> {insightReport.basis}{" "}
              {insightReport.metrics.expectedStudents === 1 ? "student" : "students"} attended
              {insightReport.metrics.attendanceRate !== null && ` (${insightReport.metrics.attendanceRate}%)`}.
            </p>
            <ul className="small">{insightReport.notes.map((note, i) => <li key={i}>{note}</li>)}</ul>
            <p className="muted small">
              Calculated from attendance records on {new Date(insightReport.generatedAt).toLocaleString()}. Not AI-generated.
            </p>
          </section>
        )}

        {attendance && (
          <section className="panel" ref={panelRef} aria-labelledby="attendance-heading">
            <div className="panel-head">
              <h2 id="attendance-heading">Attendance: {attendance.title}</h2>
              <button className="btn plain" onClick={() => setAttendance(null)}>Close</button>
            </div>
            {attendance.rows.length + attendance.absent.length === 0 ? (
              <p className="muted">No students have joined yet.</p>
            ) : (
              <div className="scroll">
                <table>
                  <thead>
                    <tr><th scope="col">Student</th><th scope="col">Email</th><th scope="col">Joined at</th></tr>
                  </thead>
                  <tbody>
                    {attendance.rows.map((r) => (
                      <tr key={r._id}>
                        <td className="strong">{r.userId?.name || "Deleted user"}</td>
                        <td>{r.userId?.email}</td>
                        <td>{new Date(r.joinedAt).toLocaleString()}</td>
                      </tr>
                    ))}
                    {attendance.absent.map((s) => (
                      <tr key={s._id} className="muted">
                        <td className="strong">{s.name}</td>
                        <td>{s.email}</td>
                        <td>Has not joined</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {classes && canTeach && <TeacherSubjects subjects={subjects} user={user} onChange={load} />}
        {classes && !canTeach && <StudentSubjects subjects={subjects} onChange={load} />}

        {canTeach && subjects.length > 0 && (
          <section className="section" aria-labelledby="schedule-heading">
            <h2 id="schedule-heading">Schedule a class</h2>
            <form className="schedule" onSubmit={create}>
              <label className="field">Subject
                <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} required>
                  <option value="">Choose a subject</option>
                  {subjects.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
                </select>
              </label>
              <label className="field grow">Topic (optional)
                <input value={title} onChange={(e) => setTitle(e.target.value)} />
              </label>
              <label className="field">Starts
                <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} required />
              </label>
              <label className="field length">Minutes
                <input type="number" min="5" max="480" value={length} onChange={(e) => setLength(e.target.value)} required />
              </label>
              <button className="btn">Schedule class</button>
            </form>
          </section>
        )}

        {coming.length > 0 && (
          <section className="section" aria-labelledby="coming-heading">
            <h2 id="coming-heading">Coming up</h2>
            <ClassTable rows={coming} teacherName={teacherName} last={canTeach ? "Manage" : null} cell={manage} />
          </section>
        )}

        {earlier.length > 0 && (
          <section className="section" aria-labelledby="earlier-heading">
            <h2 id="earlier-heading">Earlier classes</h2>
            <ClassTable
              rows={earlier}
              teacherName={teacherName}
              last={canTeach ? "Manage" : "Attendance"}
              cell={canTeach ? manage : attended}
            />
          </section>
        )}
      </main>
    </>
  );
}

function ClassTable({ rows, teacherName, last, cell }) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">Class</th>
            <th scope="col">Teacher</th>
            <th scope="col">When</th>
            {last && <th scope="col">{last}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c._id}>
              <td>
                <strong>{c.name}</strong>
                {c.topic && <div className="muted small">{c.topic}</div>}
              </td>
              <td>{teacherName(c)}</td>
              <td>{day(c.t.start)}, {clock(c.t.start)} to {clock(c.t.end)}</td>
              {last && <td>{cell(c)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
