import { useEffect, useState } from "react";

// Some browsers, mostly on phones, choose the speaker themselves
const canPickSpeaker = "setSinkId" in HTMLMediaElement.prototype;

// "default" and "communications" are doubles of devices that are also listed by name
const named = (devices, kind) =>
  devices.filter((d) => d.kind === kind && d.label && !["", "default", "communications"].includes(d.deviceId));

// The microphones and speakers of this device, kept up to date when a headset connects or leaves
export function useDevices(ready) {
  const [devices, setDevices] = useState({ mics: [], speakers: [] });
  useEffect(() => {
    const media = navigator.mediaDevices;
    if (!ready || !media?.enumerateDevices) return;
    let left = false;
    async function update() {
      const all = await media.enumerateDevices().catch(() => []);
      if (!left) setDevices({ mics: named(all, "audioinput"), speakers: named(all, "audiooutput") });
    }
    update();
    media.addEventListener?.("devicechange", update);
    return () => {
      left = true;
      media.removeEventListener?.("devicechange", update);
    };
  }, [ready]);
  return devices;
}

function Choice({ label, devices, value, onChange, disabled }) {
  return (
    <label className="device">{label}
      <select value={devices.some((d) => d.deviceId === value) ? value : ""} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        <option value="">Automatic</option>
        {devices.map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label}</option>)}
      </select>
    </label>
  );
}

// Choose a Bluetooth headset, or any other microphone and speaker
export function Devices({ devices, mic, speaker, onMic, onSpeaker, busy, note, onClose }) {
  return (
    <section className="room-in devices" aria-labelledby="devices-heading">
      <div className="devices-head">
        <h2 id="devices-heading">Microphone and speaker</h2>
        <button type="button" className="btn plain" onClick={onClose}>Close</button>
      </div>
      <div className="devices-row">
        <Choice label="Microphone" devices={devices.mics} value={mic} onChange={onMic} disabled={busy} />
        {canPickSpeaker && <Choice label="Speaker" devices={devices.speakers} value={speaker} onChange={onSpeaker} />}
      </div>
      {note && <p className="notice" role="alert">{note}</p>}
      <p className="small">
        Using Bluetooth? Connect it in the Bluetooth settings of your phone or computer first. It then shows up here.
        {!canPickSpeaker && " On this device, sound goes to whatever is connected."}
      </p>
    </section>
  );
}
