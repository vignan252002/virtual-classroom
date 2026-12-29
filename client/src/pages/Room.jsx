import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { io } from "socket.io-client";
import { SERVER_URL } from "../api.js";
import { MicIcon, VideoIcon, ScreenIcon, HandIcon, LeaveIcon, BackIcon } from "../components/Icons.jsx";
import { initials, clock, minutesText, naming, timing } from "../format.js";

// Free public STUN server. For users behind strict firewalls you would also need a TURN server.
const ICE = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };

const without = (obj, key) => {
  const next = { ...obj };
  delete next[key];
  return next;
};

function VideoTile({ person, me, featured, onFeature }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = person.stream || null;
  }, [person.stream]);

  const label = `${person.name}${me ? " (you)" : ""}${person.mic ? "" : ", muted"}`;
  return (
    <div className={`tile ${featured ? "featured" : ""}`}>
      {!person.cam && <span className="initials" aria-hidden="true">{initials(person.name)}</span>}
      <video ref={ref} className={person.cam ? "" : "hidden"} autoPlay playsInline muted={me} />
      {person.hand && <span className="hand"><HandIcon /></span>}
      <span className="label">{label}</span>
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
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState("");
  const [chatNote, setChatNote] = useState("");

  const socketRef = useRef(null);
  const localRef = useRef(null); // camera + mic stream
  const screenRef = useRef(null); // screen share stream
  const pcsRef = useRef({}); // socketId -> RTCPeerConnection
  const pendingRef = useRef({}); // socketId -> ICE candidates that arrived early
  const statusRef = useRef({ mic: true, cam: true, hand: false });
  const chatEndRef = useRef(null);

  useEffect(() => {
    let closed = false;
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
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      } catch {
        if (!closed) setError("Could not use your camera or microphone. Allow access in the browser, then reload this page.");
        return;
      }
      if (closed) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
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
      socket.on("connect_error", (e) => setError(`Connection failed: ${e.message}`));
      socket.on("disconnect", (reason) => {
        // "server" and "client" disconnects are on purpose and do not reconnect
        if (!closed && !/^io (server|client) disconnect$/.test(reason)) setError("Connection lost. Reconnecting...");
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
  // Large picture: whoever was clicked, else the teacher, else the first other person, else us
  const featured =
    people.find((p) => p.id === pinned) ||
    others.find((p) => p.role === "teacher") ||
    (user.role === "teacher" ? me : others[0] || me);

  const handNames = others.filter((p) => p.hand).map((p) => p.name);
  const t = info && timing(info, now);
  const when =
    t &&
    (t.state === "live"
      ? `Live for ${minutesText(t.minutesIn)}`
      : t.state === "upcoming"
        ? `Starts at ${clock(t.start)}`
        : `Ended at ${clock(t.end)}`);

  return (
    <div className="room">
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
        </div>
      </header>

      <main className="room-in room-main">
        <section className="stage" aria-label="Video">
          {error && <p className="error" role="alert">{error}</p>}
          {people.length === 0 ? (
            <p className="stage-empty">{error ? "No video to show" : "Waiting for your camera and microphone..."}</p>
          ) : (
            <div className="tiles">
              {people.map((p) => (
                <VideoTile
                  key={p.id}
                  person={p}
                  me={p.id === "me"}
                  featured={p.id === featured.id}
                  onFeature={() => setPinned(p.id)}
                />
              ))}
            </div>
          )}
        </section>

        <aside className="side" aria-label="Class panel">
          <div className="tabs">
            {[["chat", "Chat"], ["people", "People"], ["notes", "My notes"]].map(([id, name]) => (
              <button key={id} type="button" className="tab" aria-pressed={tab === id} onClick={() => setTab(id)}>
                {name}
              </button>
            ))}
          </div>

          {handNames.length > 0 && <p className="notice" role="status">Hand raised: {handNames.join(", ")}</p>}
          {myHand && <p className="notice" role="status">Your hand is raised. Everyone in the class can see it.</p>}

          {tab === "chat" && (
            <>
              <ul className="list" aria-live="polite">
                {messages.length === 0 && <li className="muted">No messages yet.</li>}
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
                  <span>
                    <strong>{p.name}{p.id === "me" ? " (you)" : ""}</strong>
                    {p.role !== "student" && <span className="muted small"> {p.role === "teacher" ? "Teacher" : "Admin"}</span>}
                  </span>
                  <span className="muted small">
                    {[p.hand && "Hand raised", p.mic ? "Mic on" : "Muted"].filter(Boolean).join(", ")}
                  </span>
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
        <div className="room-in">
          <button className="control" disabled={!localStream} aria-pressed={micOn} onClick={toggleMic}>
            <MicIcon />{micOn ? "Mic on" : "Mic off"}
          </button>
          <button className="control" disabled={!localStream} aria-pressed={camOn} onClick={toggleCam}>
            <VideoIcon />{camOn ? "Camera on" : "Camera off"}
          </button>
          <button className="control" disabled={!localStream} aria-pressed={sharing} onClick={toggleShare}>
            <ScreenIcon />{sharing ? "Stop sharing" : "Share screen"}
          </button>
          <button className={`control ${myHand ? "hand-up" : ""}`} disabled={!info} onClick={() => setMyHand(!myHand)}>
            <HandIcon />{myHand ? "Lower hand" : "Raise hand"}
          </button>
          <button className="control leave" onClick={() => nav("/")}><LeaveIcon />Leave class</button>
        </div>
      </footer>
    </div>
  );
}
