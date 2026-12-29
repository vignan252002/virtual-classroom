import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { io } from "socket.io-client";
import { endSession, SERVER_URL } from "../api.js";
import { MicIcon, VideoIcon, ScreenIcon, HandIcon, LeaveIcon, BackIcon, LinkIcon, SpeakerIcon, HeadsetIcon, FullIcon } from "../components/Icons.jsx";
import { Devices, useDevices } from "../components/Devices.jsx";
import { ShareClass } from "../components/ShareClass.jsx";
import { getMedia, getMic } from "../media.js";
import { Avatar } from "../ui/avatar.tsx";
import { Badge } from "../ui/badge.tsx";
import { SegmentedControl } from "../ui/segmented-control.tsx";
import { Spinner } from "../ui/spinner.tsx";
import { initials, clock, minutesText, naming, timing } from "../format.js";

// Free public STUN server. For users behind strict firewalls you would also need a TURN server.
const ICE = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };

// Phone browsers cannot share the screen, so the button is left out there
const canShare = Boolean(navigator.mediaDevices?.getDisplayMedia);

const without = (obj, key) => {
  const next = { ...obj };
  delete next[key];
  return next;
};

// Fills the screen with one video. iPhones only allow this for their own player, so there
// (and wherever the browser says no) the video fills the browser window instead.
function useFullScreen() {
  const [full, setFull] = useState(false);

  useEffect(() => {
    if (!full) return;
    // Leaving with the Esc key, the back gesture or the browser's own button
    const left = () => !(document.fullscreenElement || document.webkitFullscreenElement) && setFull(false);
    const key = (e) => e.key === "Escape" && setFull(false);
    document.addEventListener("fullscreenchange", left);
    document.addEventListener("webkitfullscreenchange", left);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("fullscreenchange", left);
      document.removeEventListener("webkitfullscreenchange", left);
      document.removeEventListener("keydown", key);
      const leave = document.exitFullscreen || document.webkitExitFullscreen;
      if (document.fullscreenElement || document.webkitFullscreenElement) Promise.resolve(leave.call(document)).catch(() => {});
    };
  }, [full]);

  async function open(element) {
    setFull(true);
    try {
      await (element.requestFullscreen || element.webkitRequestFullscreen).call(element);
    } catch {
      // the video still fills the browser window
    }
  }
  return [full, open, () => setFull(false)];
}

function VideoTile({ person, me, featured, onFeature, onBlocked, speakerOn, speaker }) {
  const ref = useRef(null);
  const tileRef = useRef(null);
  const [full, openFull, closeFull] = useFullScreen();

  useEffect(() => {
    if (!featured) closeFull();
  }, [featured]);

  // Play through the chosen speaker. One that is gone falls back to the normal one.
  useEffect(() => {
    if (!me) ref.current.setSinkId?.(speaker).catch(() => {});
  }, [speaker]);

  useEffect(() => {
    ref.current.srcObject = person.stream || null;
    if (!person.stream) return;
    // Browsers may refuse to play sound until someone clicks, for example after a reload
    ref.current.play().catch((err) => err.name === "NotAllowedError" && onBlocked());
  }, [person.stream]);

  const label = `${person.name}${me ? " (you)" : ""}${person.mic ? "" : ", muted"}`;
  return (
    <div ref={tileRef} className={`tile ${featured ? "featured" : ""} ${full ? "full" : ""}`}>
      {!person.cam && <span className="initials" aria-hidden="true">{initials(person.name)}</span>}
      <video ref={ref} className={person.cam ? "" : "hidden"} autoPlay playsInline muted={me || !speakerOn} />
      {person.hand && <span className="hand"><HandIcon /></span>}
      <span className="label">{label}</span>
      {featured && (
        <button type="button" className="tile-full" onClick={() => (full ? closeFull() : openFull(tileRef.current))}>
          <FullIcon off={full} />{full ? "Exit full screen" : "Full screen"}
        </button>
      )}
      {!featured && (
        <button type="button" className="tile-pick" onClick={onFeature} aria-label={`Show ${person.name} large`} />
      )}
    </div>
  );
}

export default function Room({ session }) {
  const { classId } = useParams();
  const nav = useNavigate();
  const { user } = session;
  const notesKey = `notes:${user.id}:${classId}`;

  const [info, setInfo] = useState(null); // class title, teacher, times
  const [now, setNow] = useState(Date.now());
  const [localStream, setLocalStream] = useState(null);
  const [remotes, setRemotes] = useState({}); // socketId -> { name, role, mic, cam, hand, stream }
  const [pinned, setPinned] = useState(null); // socketId or "me"
  const [tab, setTab] = useState("chat");
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [notes, setNotes] = useState(() => localStorage.getItem(notesKey) || "");
  const [myHand, setMyHand] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [has, setHas] = useState({ mic: true, cam: true, problem: "" }); // what this device can use, and why not
  const [sharing, setSharing] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [micId, setMicId] = useState(() => localStorage.getItem("mic") || ""); // "" lets the browser choose
  const [speakerId, setSpeakerId] = useState(() => localStorage.getItem("speaker") || "");
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [micBusy, setMicBusy] = useState(false);
  const [deviceNote, setDeviceNote] = useState("");
  const devices = useDevices(!!localStream);
  const speaker = devices.speakers.some((d) => d.deviceId === speakerId) ? speakerId : "";
  const [error, setError] = useState("");
  const [chatNote, setChatNote] = useState("");
  const [shareOpen, setShareOpen] = useState(null); // null until we know whether anyone is here
  const [blocked, setBlocked] = useState(false); // the browser waits for a click before it plays video

  const socketRef = useRef(null);
  const localRef = useRef(null); // camera + mic stream
  const screenRef = useRef(null); // screen share stream
  const pcsRef = useRef({}); // socketId -> RTCPeerConnection
  const pendingRef = useRef({}); // socketId -> ICE candidates that arrived early
  const statusRef = useRef({ mic: true, cam: true, hand: false });
  const chatEndRef = useRef(null);
  const micOnRef = useRef(true);
  micOnRef.current = micOn;

  useEffect(() => {
    let closed = false;
    let media = null;
    const pcs = pcsRef.current;
    const pending = pendingRef.current;

    // Add or update what we know about someone, keeping their video stream
    const upsert = (id, details) =>
      setRemotes((r) => ({ ...r, [id]: { ...r[id], ...details } }));

    function closeAll() {
      Object.values(pcs).forEach((pc) => pc.close());
      Object.keys(pcs).forEach((k) => delete pcs[k]);
      Object.keys(pending).forEach((k) => delete pending[k]);
    }

    function createPeer(person) {
      const pc = new RTCPeerConnection(ICE);
      // Someone who joins during a screen share should get the screen, not the camera
      const video = screenRef.current?.getVideoTracks()[0] || localRef.current.getVideoTracks()[0];
      [...localRef.current.getAudioTracks(), video].forEach((t) => pc.addTrack(t, localRef.current));
      pc.onicecandidate = (e) => {
        if (e.candidate) {
          socketRef.current.emit("signal", { to: person.id, data: { candidate: e.candidate } });
        }
      };
      pc.ontrack = (e) => upsert(person.id, { stream: e.streams[0] });
      pcs[person.id] = pc;
      return pc;
    }

    async function start() {
      media = await getMedia(micId);
      const { stream, hasMic, hasCam, problem } = media;
      if (closed) {
        stream.getTracks().forEach((t) => t.stop());
        media.close();
        return;
      }
      setHas({ mic: hasMic, cam: hasCam, problem });
      setMicOn(hasMic);
      setCamOn(hasCam);
      statusRef.current = { ...statusRef.current, mic: hasMic, cam: hasCam };
      localRef.current = stream;
      setLocalStream(stream);

      const socket = io(SERVER_URL || undefined, { auth: { token: session.token } });
      socketRef.current = socket;

      // Runs on the first connection and again after a dropped connection comes back
      socket.on("connect", () => {
        closeAll();
        setRemotes({});
        setError("");
        socket.emit("status", statusRef.current);
        socket.emit("join-room", classId);
      });
      socket.on("connect_error", (e) => {
        if (e.message === "Unauthorized") return endSession(session.token);
        setError(`Connection failed: ${e.message}`);
      });
      socket.on("disconnect", (reason) => {
        // "server" and "client" disconnects are on purpose and do not reconnect
        if (!closed && !/^io (server|client) disconnect$/.test(reason)) setError("Connection lost. Reconnecting.");
      });
      // Removed by the teacher, or this class was opened in another tab
      socket.on("room-closed", (reason) => {
        closeAll();
        setRemotes({});
        setInfo(null);
        localRef.current?.getTracks().forEach((t) => t.stop());
        screenRef.current?.getTracks().forEach((t) => t.stop());
        setLocalStream(null);
        setError(reason);
      });
      socket.on("room-error", (m) => setError(m));
      socket.on("room-info", setInfo);

      // We just joined: connect to everyone already in the room (we send the offers).
      socket.on("room-peers", async (peers) => {
        peers.forEach((p) => upsert(p.id, p));
        setShareOpen((open) => open ?? peers.length === 0);
        for (const p of peers) {
          const pc = createPeer(p);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit("signal", { to: p.id, data: { description: pc.localDescription } });
        }
      });

      // Offers, answers and ICE candidates from other people
      socket.on("signal", async ({ from, data }) => {
        let pc = pcs[from.id];
        if (data.description) {
          if (!pc) {
            upsert(from.id, from);
            pc = createPeer(from);
          }
          await pc.setRemoteDescription(data.description);
          for (const c of pending[from.id] || []) await pc.addIceCandidate(c).catch(() => {});
          pending[from.id] = [];
          if (data.description.type === "offer") {
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            socket.emit("signal", { to: from.id, data: { description: pc.localDescription } });
          }
        } else if (data.candidate) {
          if (pc && pc.remoteDescription) {
            await pc.addIceCandidate(data.candidate).catch(() => {});
          } else {
            (pending[from.id] = pending[from.id] || []).push(data.candidate);
          }
        }
      });

      // The newcomer sends the video offer; until then show them without a picture
      socket.on("peer-joined", (p) => upsert(p.id, p));

      socket.on("peer-status", (p) => setRemotes((r) => (r[p.id] ? { ...r, [p.id]: { ...r[p.id], ...p } } : r)));

      socket.on("peer-left", (id) => {
        pcs[id]?.close();
        delete pcs[id];
        delete pending[id];
        setRemotes((r) => without(r, id));
      });

      socket.on("chat", (msg) => setMessages((m) => [...m, msg]));
      socket.on("chat-refused", (unsent) => {
        setChatNote("You are sending messages too quickly. Wait a few seconds and try again.");
        setText((current) => current || unsent);
      });
    }

    start();
    const timer = setInterval(() => setNow(Date.now()), 15000);

    return () => {
      closed = true;
      clearInterval(timer);
      socketRef.current?.disconnect();
      closeAll();
      localRef.current?.getTracks().forEach((t) => t.stop());
      screenRef.current?.getTracks().forEach((t) => t.stop());
      media?.close();
    };
  }, [classId, session.token]);

  // Tell the others when our mic, camera or hand changes
  const videoOn = camOn || sharing;
  useEffect(() => {
    statusRef.current = { mic: micOn, cam: videoOn, hand: myHand };
    if (socketRef.current?.connected) socketRef.current.emit("status", statusRef.current);
  }, [micOn, videoOn, myHand]);

  useEffect(() => {
    // Scroll only the chat list, not the whole page
    const list = chatEndRef.current?.parentElement;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages, tab]);

  // Swap the microphone for everyone in the class, without leaving it
  async function chooseMic(id, remember = true) {
    setMicBusy(true);
    setDeviceNote("");
    try {
      const track = await getMic(id);
      const stream = localRef.current;
      if (!stream?.active && !socketRef.current?.connected) return track.stop(); // left the class meanwhile
      const on = has.mic ? micOnRef.current : true;
      track.enabled = on;
      stream.getAudioTracks().forEach((old) => {
        stream.removeTrack(old);
        old.stop();
      });
      stream.addTrack(track);
      Object.values(pcsRef.current).forEach((pc) =>
        pc.getSenders().find((s) => s.track?.kind === "audio")?.replaceTrack(track)
      );
      setLocalStream((shown) => new MediaStream([...shown.getVideoTracks(), track]));
      setHas((h) => ({ ...h, mic: true }));
      setMicOn(on);
      setMicId(id);
      if (remember) localStorage.setItem("mic", id);
    } catch (err) {
      setDeviceNote(err.message);
      return false;
    } finally {
      setMicBusy(false);
    }
    return true;
  }

  // The headset in use was switched off or ran out of battery: carry on with another microphone
  const mic = localStream?.getAudioTracks()[0];
  useEffect(() => {
    if (!mic || !has.mic) return;
    const lost = async () => {
      if (await chooseMic("", false)) return;
      setHas((h) => ({ ...h, mic: false }));
      setMicOn(false);
      setDevicesOpen(true);
    };
    mic.addEventListener("ended", lost);
    return () => mic.removeEventListener("ended", lost);
  }, [mic, has.mic]);

  function chooseSpeaker(id) {
    setSpeakerId(id);
    localStorage.setItem("speaker", id);
  }

  function toggleMic() {
    localRef.current?.getAudioTracks().forEach((t) => (t.enabled = !micOn));
    setMicOn(!micOn);
  }

  function toggleCam() {
    localRef.current?.getVideoTracks().forEach((t) => (t.enabled = !camOn));
    setCamOn(!camOn);
  }

  // Swap the outgoing video track for every connected peer
  function replaceVideo(track) {
    Object.values(pcsRef.current).forEach((pc) => {
      const sender = pc.getSenders().find((s) => s.track && s.track.kind === "video");
      if (sender) sender.replaceTrack(track);
    });
    setLocalStream(new MediaStream([track, ...localRef.current.getAudioTracks()]));
  }

  function stopShare() {
    screenRef.current?.getTracks().forEach((t) => t.stop());
    screenRef.current = null;
    replaceVideo(localRef.current.getVideoTracks()[0]);
    setSharing(false);
  }

  async function toggleShare() {
    if (sharing) return stopShare();
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({ video: true });
      screenRef.current = screen;
      const track = screen.getVideoTracks()[0];
      track.onended = stopShare; // user clicked the browser's "Stop sharing" button
      replaceVideo(track);
      setSharing(true);
    } catch {
      // user cancelled the screen picker
    }
  }

  function playAll() {
    setBlocked(false);
    document.querySelectorAll(".tile video").forEach((v) => v.play().catch(() => {}));
  }

  function sendChat(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setChatNote("");
    socketRef.current?.emit("chat", text);
    setText("");
  }

  function changeNotes(e) {
    setNotes(e.target.value);
    localStorage.setItem(notesKey, e.target.value);
  }

  const me = { id: "me", name: user.name, role: user.role, mic: micOn, cam: videoOn, hand: myHand, stream: localStream };
  const others = Object.entries(remotes).map(([id, p]) => ({ ...p, id }));
  const people = localStream ? [me, ...others] : others;
  // Large picture: whoever was clicked, else who leads the class, else the first other person, else us.
  // The admin leads a class for teachers, and other classes when no teacher is there.
  const leading = (role) => others.find((p) => p.role === role) || (user.role === role ? me : null);
  const featured =
    people.find((p) => p.id === pinned) ||
    (!info?.forTeachers && leading("teacher")) ||
    leading("admin") ||
    others[0] ||
    me;

  const handNames = others.filter((p) => p.hand).map((p) => p.name);
  const t = info && timing(info, now);
  const when =
    t &&
    (t.state === "live"
      ? `Live for ${minutesText(t.minutesIn)}`
      : t.state === "upcoming"
        ? `Starts at ${clock(t.start)}`
        : `Ended at ${clock(t.end)}`);

  const canInvite = info?.forTeachers ? user.role === "admin" : user.role !== "student";
  const missing = !has.mic && !has.cam ? "camera or microphone" : !has.cam ? "camera" : !has.mic ? "microphone" : "";

  return (
    <div className="room" data-theme="dark">
      <header className="room-head">
        <div className="room-in">
          <Link className="back" to="/"><BackIcon />Today</Link>
          <div className="room-title">
            <h1>{info ? naming(info).name : "Live class"}</h1>
            {info && (
              <p className="muted small">
                {naming(info).topic ? `${naming(info).topic}, with` : "With"} {info.teacher}
              </p>
            )}
          </div>
          {when && (
            <strong className="mark">
              {t.state === "live" && <span className="live-dot" aria-hidden="true" />}
              {when}
            </strong>
          )}
          {info && <span className="muted">{people.length} in class</span>}
          {info && canInvite && (
            <button type="button" className="btn plain share-open" aria-expanded={!!shareOpen} onClick={() => setShareOpen(!shareOpen)}>
              <LinkIcon />Share class link
            </button>
          )}
        </div>
      </header>

      <main className="room-in room-main">
        <section className="stage" aria-label="Video">
          {error && <p className="error" role="alert">{error}</p>}
          {info && canInvite && shareOpen && <ShareClass classId={classId} info={info} onClose={() => setShareOpen(false)} />}
          {missing && localStream && (
            <div className="notice notice-action" role="status">
              <span>
                <strong>You joined without a {missing}.</strong>{" "}
                {has.problem || "Allow it in the browser, then try again."}{" "}
                {has.mic ? "Others can hear you." : "You can still watch, listen and use the chat."}
              </span>
              <button type="button" className="btn" onClick={() => window.location.reload()}>Try again</button>
            </div>
          )}
          {blocked && (
            <div className="notice notice-action" role="alert">
              Your browser is waiting for a click before it plays the class.
              <button type="button" className="btn" onClick={playAll}>Play video and sound</button>
            </div>
          )}
          {people.length === 0 ? (
            <div className="stage-empty">
              {error ? "No video to show" : <><Spinner size={28} />Choose whether to allow your camera and microphone. You can join without them.</>}
            </div>
          ) : (
            <div className="tiles">
              {people.map((p) => (
                <VideoTile
                  key={p.id}
                  person={p}
                  me={p.id === "me"}
                  featured={p.id === featured.id}
                  onFeature={() => setPinned(p.id)}
                  onBlocked={() => setBlocked(true)}
                  speakerOn={speakerOn}
                  speaker={speaker}
                />
              ))}
            </div>
          )}
        </section>

        <aside className="side" aria-label="Class panel">
          <SegmentedControl
            size="lg" fullWidth aria-label="Class panel" value={tab} onChange={setTab}
            options={[
              { value: "chat", label: "Chat" },
              { value: "people", label: "People", count: people.length },
              { value: "notes", label: "Notes" },
            ]}
          />

          {handNames.length > 0 && <p className="notice" role="status">Hand raised: {handNames.join(", ")}</p>}
          {myHand && <p className="notice" role="status">Your hand is raised. Everyone in the class can see it.</p>}

          {tab === "chat" && (
            <>
              <ul className="list" aria-live="polite">
                {messages.length === 0 && <li className="muted">No messages yet</li>}
                {messages.map((m, i) => (
                  <li key={i}>
                    <span className="small">
                      <strong>{m.from}</strong>{" "}
                      <span className="muted">{m.role === "teacher" ? "Teacher, " : ""}{clock(m.at)}</span>
                    </span>
                    <div>{m.text}</div>
                  </li>
                ))}
                <li ref={chatEndRef} aria-hidden="true" />
              </ul>
              <form onSubmit={sendChat}>
                <label htmlFor="chat-message">Message the class</label>
                <div className="send">
                  <input id="chat-message" placeholder="Ask a question" maxLength={500} autoComplete="off"
                    value={text} onChange={(e) => setText(e.target.value)} />
                  <button className="btn" disabled={!info}>Send</button>
                </div>
                {chatNote && <p className="notice" role="status">{chatNote}</p>}
              </form>
            </>
          )}

          {tab === "people" && (
            <ul className="list">
              {people.map((p) => (
                <li key={p.id} className="person">
                  <Avatar name={p.name} size={32} aria-hidden="true" />
                  <span className="person-name">
                    <strong>{p.name}{p.id === "me" ? " (you)" : ""}</strong>
                    {p.role !== "student" && <span className="muted small">{p.role === "teacher" ? "Teacher" : "Admin"}</span>}
                  </span>
                  {p.hand && <Badge tone="warning" size="md">Hand raised</Badge>}
                  <Badge tone={p.mic ? "success" : "neutral"} size="md">{p.mic ? "Mic on" : "Muted"}</Badge>
                </li>
              ))}
            </ul>
          )}

          {tab === "notes" && (
            <>
              <label htmlFor="notes">Only you can see these. They are saved in this browser.</label>
              <textarea id="notes" value={notes} onChange={changeNotes} />
            </>
          )}
        </aside>
      </main>

      <footer className="controls">
        {devicesOpen && localStream && (
          <Devices devices={devices} mic={micId} speaker={speaker} onMic={chooseMic} onSpeaker={chooseSpeaker}
            busy={micBusy} note={deviceNote} onClose={() => setDevicesOpen(false)} />
        )}
        <div className="room-in">
          <button className="control" disabled={!localStream || !has.mic} aria-pressed={micOn} onClick={toggleMic}>
            <MicIcon />{!has.mic ? "No mic" : micOn ? "Mic on" : "Mic off"}
          </button>
          <button className="control" aria-pressed={speakerOn} onClick={() => setSpeakerOn(!speakerOn)}>
            <SpeakerIcon off={!speakerOn} />{speakerOn ? "Speaker on" : "Speaker off"}
          </button>
          <button className="control" disabled={!localStream || !has.cam} aria-pressed={camOn} onClick={toggleCam}>
            <VideoIcon />{!has.cam ? "No camera" : camOn ? "Camera on" : "Camera off"}
          </button>
          {canShare && (
            <button className="control" disabled={!localStream} aria-pressed={sharing} onClick={toggleShare}>
              <ScreenIcon />{sharing ? "Stop sharing" : "Share screen"}
            </button>
          )}
          <button className={`control ${myHand ? "hand-up" : ""}`} disabled={!info} onClick={() => setMyHand(!myHand)}>
            <HandIcon />{myHand ? "Lower hand" : "Raise hand"}
          </button>
          <button className="control" disabled={!localStream} aria-expanded={devicesOpen} onClick={() => setDevicesOpen(!devicesOpen)}>
            <HeadsetIcon />Devices
          </button>
          <button className="control leave" onClick={() => nav("/")}><LeaveIcon />Leave class</button>
        </div>
      </footer>
    </div>
  );
}
