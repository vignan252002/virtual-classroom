import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Avatar } from "../ui/avatar.tsx";
import { Badge } from "../ui/badge.tsx";
import { Button } from "../ui/button.tsx";
import { Card, CardHeader, CardContent, CardFooter } from "../ui/card.tsx";
import { DropdownMenu } from "../ui/dropdown-menu.tsx";
import { EmptyState } from "../ui/empty-state.tsx";
import { SegmentedControl } from "../ui/segmented-control.tsx";
import { Loading, Skeleton } from "../ui/skeleton.tsx";
import { ClassTime } from "../components/ClassTime.jsx";
import { useConfirm } from "../components/Confirm.jsx";
import { CopyLink } from "../components/CopyLink.jsx";
import { MoreMenu } from "../components/MoreMenu.jsx";
import { SlowNotice } from "../components/Slow.jsx";
import { ThemeSwitch } from "../components/ThemeSwitch.jsx";
import { api } from "../api.js";
import { Logo, VideoIcon, CheckIcon } from "../components/Icons.jsx";
import { Teachers } from "../components/Teachers.jsx";
import { StudentSubjects, TeacherSubjects } from "../components/Subjects.jsx";
import { clock, day, minutesText, moment, naming, subjectTones, timing } from "../format.js";

const FOR_TEACHERS = "teachers"; // the admin's choice in the subject list for a class without students
const TABS = { today: "Today", coming: "Coming up", earlier: "Earlier", subjects: "Subjects", teachers: "Teachers" };

export default function Dashboard({ session, onLogout }) {
  const { user } = session;
  const canTeach = user.role === "teacher" || user.role === "admin";

  const navigate = useNavigate();
  const [tab, setTab] = useState("today");
  const [ask, confirmDialog] = useConfirm();
  const [now, setNow] = useState(Date.now());
  const [classes, setClasses] = useState(null); // null until loaded
  const [subjects, setSubjects] = useState([]);
  const [subjectId, setSubjectId] = useState(user.role === "admin" ? FOR_TEACHERS : "");
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState("");
  const [noTime, setNoTime] = useState(false); // tried to schedule without a day and time
  const [length, setLength] = useState("60");
  const [error, setError] = useState("");
  const [attendance, setAttendance] = useState(null); // { title, rows, absent }
  const [insightReport, setInsightReport] = useState(null);
  const [insightBusy, setInsightBusy] = useState(false);
  const panelRef = useRef(null);

  async function load() {
    setError("");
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
    if (!when) return setNoTime(true);
    try {
      await api("/classes", {
        method: "POST",
        // Send an exact moment, so the server's own time zone does not matter
        body: { ...(subjectId === FOR_TEACHERS ? { forTeachers: true } : { subjectId }), title, scheduledAt: new Date(when).toISOString(), durationMinutes: Number(length) },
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
      setAttendance({ title: c.name, people: c.forTeachers ? "Teacher" : "Student", rows: data.attendance, absent: data.absent || [] });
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

  const tone = subjectTones(subjects);
  const live = periods.find((c) => c.t.state === "live");
  const next = all.find((c) => c.t.state === "upcoming");
  const isMine = (c) => user.role === "admin" || c.teacher?._id === user.id;
  const teacherName = (c) => (c.teacher?._id === user.id ? "You" : c.teacher?.name || "Unknown");

  function summary() {
    if (!classes) return error ? "Your classes could not be loaded." : "Loading your classes";
    if (live) {
      const ago = live.t.minutesIn < 1 ? "just started" : `started ${minutesText(live.t.minutesIn)} ago`;
      return `${live.name} ${ago}.`;
    }
    if (next) {
      const date = isToday(next) ? "today" : `on ${day(next.t.start)}`;
      return `Your next class is ${next.name}, ${date} at ${clock(next.t.start)}.`;
    }
    if (subjects.length === 0 && user.role === "admin") return "Schedule a class for your teachers in the Coming up tab.";
    if (subjects.length === 0) {
      return canTeach
        ? "Start by adding a subject in the Subjects tab, then schedule its classes."
        : "Open the Subjects tab and enter the code from your teacher.";
    }
    return canTeach ? "Nothing is scheduled. Add your next class in the Coming up tab." : "No classes are scheduled yet.";
  }

  // Reports belong to the class they were opened from, so close them when moving on
  function changeTab(next) {
    setTab(next);
    setAttendance(null);
    setInsightReport(null);
  }

  const manage = (c) =>
    canTeach && isMine(c) && (
      <MoreMenu label={`Manage ${c.name}`} items={[
        { label: "Attendance", onSelect: () => showAttendance(c) },
        ...(c.forTeachers ? [] : [{ label: "Insights", disabled: insightBusy, onSelect: () => generateInsights(c) }]),
        { label: "Delete class", danger: true, divider: true, onSelect: () => ask({
          title: "Delete this class?",
          description: `${c.name}, ${day(c.t.start)} at ${clock(c.t.start)}. Its attendance records are deleted too.`,
          confirmLabel: "Delete class",
          danger: true,
          onConfirm: () => remove(c),
        }) },
      ]} />
    );

  // Links are for classes people can still join
  const copyLink = (c) =>
    canTeach && isMine(c) && c.t.state !== "ended" && (
      <CopyLink classId={c._id} name={c.name} code={subjects.find((s) => s._id === c.subject?._id)?.code} onError={setError} />
    );

  const attended = (c) =>
    c.attended ? <span className="mark"><CheckIcon />Attended</span> : <span>Not attended</span>;

  return (
    <>
      <header className="topbar">
        <div className="topbar-in">
          <span className="brand"><Logo />Classroom</span>
          <ThemeSwitch />
          <DropdownMenu
            align="end"
            aria-label="Your account"
            header={<div className="menu-who"><strong>{user.name}</strong><span>{user.role[0].toUpperCase() + user.role.slice(1)}</span></div>}
            items={[{ label: "Log out", onSelect: onLogout }]}
            trigger={({ triggerProps }) => (
              <button className="account" {...triggerProps} aria-label={`Account: ${user.name}`}><Avatar name={user.name} size={40} /></button>
            )}
          />
        </div>
      </header>

      <main className="page">
        <div className="hero">
          <div className="hero-text">
            <h1>{new Date(now).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}</h1>
            <p>{summary()}</p>
          </div>
          {live && (
            <Link className="btn big gold" to={`/room/${live._id}`}><VideoIcon />Join {live.name}</Link>
          )}
        </div>

        {error && (
          <div className="error" role="alert">
            <span>{error}</span>
            {!classes && <Button variant="secondary" onClick={load}>Try again</Button>}
          </div>
        )}

        {!classes && !error && (
          <Loading label="Loading your classes" className="cards">
            {[1, 2, 3].map((n) => (
              <Card key={n}>
                <CardContent className="card-loading">
                  <Skeleton width="60%" height={20} />
                  <Skeleton width="40%" height={14} />
                  <Skeleton width="75%" height={14} />
                </CardContent>
                <CardFooter><Skeleton width={110} height={40} radius={10} /></CardFooter>
              </Card>
            ))}
          </Loading>
        )}
        <SlowNotice waiting={!classes && !error} />

        {classes && (
          <SegmentedControl
            kind="tabs" variant="underline" size="lg" aria-label="Your classes" value={tab} onChange={changeTab}
            options={[
              { value: "today", label: "Today", count: periods.length },
              { value: "coming", label: "Coming up", count: coming.length },
              { value: "earlier", label: "Earlier", count: earlier.length },
              { value: "subjects", label: "Subjects", count: subjects.length },
              ...(user.role === "admin" ? [{ value: "teachers", label: "Teachers" }] : []),
            ].map((o) => ({ ...o, controls: "tab-panel" }))}
          />
        )}

        <div className="tab-panel" id="tab-panel" role="tabpanel" aria-label={TABS[tab]} hidden={!classes}>
        {classes && tab === "today" && (
          <section className="section" aria-labelledby="periods-heading">
            <h2 id="periods-heading">Today’s periods</h2>
            {periods.length === 0 ? (
              <EmptyState title="No classes today" text={canTeach ? "You can schedule one in the Coming up tab." : "Your next class will show here."} />
            ) : (
              <ul className="cards">
                {periods.map((c) => (
                  <Card as="li" key={c._id} className={c.t.state === "live" ? "is-live" : tone(c.subject?._id)}>
                    <CardHeader
                      title={c.name}
                      description={[c.topic, teacherName(c)].filter(Boolean).join(", ")}
                      action={manage(c)}
                    />
                    <CardContent className="card-body">
                      <span>{clock(c.t.start)} to {clock(c.t.end)}</span>
                      {c.t.state === "live" && <Badge tone="danger" size="md" dot live>Live now</Badge>}
                      {c.t.state === "upcoming" && <Badge tone="info" size="md">Upcoming</Badge>}
                      {c.t.state === "ended" && (user.role === "student" && c.attended
                        ? <Badge tone="success" size="md" dot>Attended</Badge>
                        : <Badge size="md">Ended</Badge>)}
                    </CardContent>
                    <CardFooter>
                      <Button size="lg" variant={c.t.state === "live" ? "primary" : "secondary"} onClick={() => navigate(`/room/${c._id}`)}>
                        {c.t.state === "live" ? "Join class" : c.t.state === "upcoming" ? "Join early" : "Open room"}
                      </Button>
                      {copyLink(c)}
                    </CardFooter>
                  </Card>
                ))}
              </ul>
            )}
          </section>
        )}

        {insightReport && (
          <section className="panel" ref={panelRef} aria-labelledby="insights-heading">
            <div className="panel-head">
              <h2 id="insights-heading">Insights: {insightReport.class.subject || insightReport.class.title}</h2>
              <Button variant="secondary" onClick={() => setInsightReport(null)}>Close</Button>
            </div>
            <p>
              <strong>{insightReport.metrics.attended}</strong> of{" "}
              <strong>{insightReport.metrics.expectedStudents}</strong> {insightReport.basis}{" "}
              {insightReport.metrics.expectedStudents === 1 ? "student" : "students"} attended
              {insightReport.metrics.attendanceRate !== null && ` (${insightReport.metrics.attendanceRate}%)`}.
            </p>
            <ul className="small">{insightReport.notes.map((note, i) => <li key={i}>{note}</li>)}</ul>
            <p className="muted small">
              From attendance records, {moment(insightReport.generatedAt)}
            </p>
          </section>
        )}

        {attendance && (
          <section className="panel" ref={panelRef} aria-labelledby="attendance-heading">
            <div className="panel-head">
              <h2 id="attendance-heading">Attendance: {attendance.title}</h2>
              <Button variant="secondary" onClick={() => setAttendance(null)}>Close</Button>
            </div>
            {attendance.rows.length + attendance.absent.length === 0 ? (
              <p className="muted">No {attendance.people.toLowerCase()}s have joined yet</p>
            ) : (
              <div className="scroll">
                <table>
                  <thead>
                    <tr><th scope="col">{attendance.people}</th><th scope="col">Email</th><th scope="col">Joined at</th></tr>
                  </thead>
                  <tbody>
                    {attendance.rows.map((r) => (
                      <tr key={r._id}>
                        <td className="strong">{r.userId?.name || "Deleted user"}</td>
                        <td>{r.userId?.email}</td>
                        <td>{moment(r.joinedAt)}</td>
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

        {tab === "coming" && (<>
        {canTeach && (subjects.length > 0 || user.role === "admin") && (
          <section className="section" aria-labelledby="schedule-heading">
            <h2 id="schedule-heading">Schedule a class</h2>
            <form className="schedule" onSubmit={create}>
              <label className="field">{user.role === "admin" ? "Class for" : "Subject"}
                <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} required>
                  {user.role === "admin" ? <option value={FOR_TEACHERS}>All teachers, no students</option> : <option value="">Choose a subject</option>}
                  {subjects.map((s) => <option key={s._id} value={s._id}>{user.role === "admin" ? `Students of ${s.name}` : s.name}</option>)}
                </select>
              </label>
              <label className="field grow">Topic (optional)
                <input value={title} onChange={(e) => setTitle(e.target.value)} />
              </label>
              <ClassTime value={when} missing={noTime} onChange={(next) => { setWhen(next); setNoTime(false); }} />
              <label className="field length">Minutes
                <input type="number" min="5" max="480" value={length} onChange={(e) => setLength(e.target.value)} required />
              </label>
              <Button type="submit" size="lg">Schedule class</Button>
            </form>
          </section>
        )}

        {coming.length > 0 && (
          <section className="section" aria-labelledby="coming-heading">
            <h2 id="coming-heading">Coming up</h2>
            <ClassTable rows={coming} tone={tone} teacherName={teacherName} last={canTeach ? "Manage" : null} cell={(c) => <span className="row-actions">{copyLink(c)}{manage(c)}</span>} />
          </section>
        )}

          {classes && coming.length === 0 && <EmptyState title="Nothing coming up" />}
        </>)}
        {tab === "earlier" && (<>
        {earlier.length > 0 && (
          <section className="section" aria-labelledby="earlier-heading">
            <h2 id="earlier-heading">Earlier classes</h2>
            <ClassTable
              rows={earlier}
              tone={tone}
              teacherName={teacherName}
              last={canTeach ? "Manage" : "Attendance"}
              cell={canTeach ? manage : attended}
            />
          </section>
        )}
          {earlier.length === 0 && <EmptyState title="No earlier classes" />}
        </>)}
        {tab === "subjects" && (<>
        {classes && canTeach && <TeacherSubjects subjects={subjects} user={user} onChange={load} />}
        {classes && !canTeach && <StudentSubjects subjects={subjects} onChange={load} />}

        </>)}
        {classes && tab === "teachers" && <Teachers onChange={load} />}
        </div>
        {confirmDialog}
      </main>
    </>
  );
}

function ClassTable({ rows, tone, teacherName, last, cell }) {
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
                <strong><span className={`tone-dot ${tone(c.subject?._id)}`} aria-hidden="true" />{c.name}</strong>
                {c.topic && <div className="muted small">{c.topic}</div>}
              </td>
              <td>{teacherName(c)}</td>
              <td>{day(c.t.start)}, {clock(c.t.start)} to {clock(c.t.end)}</td>
              {last && <td className="cell-end">{cell(c)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
