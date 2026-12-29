// Camera and microphone. Someone without one, or who blocks it, can still join.

const PATIENCE = 6000;

// What to tell someone, by the name of the browser's error
const REASONS = {
  NotAllowedError: "Your browser is blocking it. Click the icon to the left of the web address, allow it, then try again.",
  NotReadableError: "Another program or browser is using it. Close that, then try again.",
  NotFoundError: "None was found on this device.",
  Stuck: "Your browser is not answering. Close all its windows, open it again and come back to the class.",
};

async function isAllowed(name) {
  try {
    return (await navigator.permissions.query({ name })).state === "granted";
  } catch {
    return false; // this browser cannot tell
  }
}

// While the browser is asking for permission we wait as long as it takes. Once everything is
// allowed it should answer quickly, so a browser that stays silent must not hold up the class.
function ask(what, hurry) {
  const request = navigator.mediaDevices.getUserMedia(what);
  if (!hurry) return request;
  return new Promise((resolve, reject) => {
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      reject(Object.assign(new Error("No answer from the browser"), { name: "Stuck" }));
    }, PATIENCE);
    request.then(
      (stream) => (late ? stream.getTracks().forEach((t) => t.stop()) : resolve(stream)),
      reject
    ).finally(() => clearTimeout(timer));
  });
}

async function first(...tries) {
  const hurry = (await Promise.all([isAllowed("microphone"), isAllowed("camera")])).every(Boolean);
  const errors = [];
  for (const what of tries) {
    try {
      return { found: await ask(what, hurry), errors };
    } catch (err) {
      errors.push(err.name); // not available or not allowed: try the next one
    }
  }
  return { found: new MediaStream(), errors };
}

// Another microphone during the class. Throws an error with a message for the person.
export async function getMic(micId) {
  try {
    const audio = micId ? { deviceId: { exact: micId } } : true;
    return (await ask({ audio }, await isAllowed("microphone"))).getAudioTracks()[0];
  } catch (err) {
    throw new Error(REASONS[err.name] || "That microphone could not be used. Check that it is connected.");
  }
}

// Stand-ins keep the video call the same for everyone, and give screen sharing a track to replace
function blankVideo() {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 180;
  canvas.getContext("2d").fillRect(0, 0, 320, 180);
  return canvas.captureStream(1).getVideoTracks()[0];
}

function silence() {
  const audio = new AudioContext();
  const track = audio.createMediaStreamDestination().stream.getAudioTracks()[0];
  return { track, close: () => audio.close() };
}

// The chosen microphone, or any other when it is not connected
const sound = (micId) => (micId ? { deviceId: { ideal: micId } } : true);

export async function getMedia(micId) {
  const audio = sound(micId);
  const { found, errors } = await first({ video: true, audio }, { audio }, { video: true });
  const [mic] = found.getAudioTracks();
  const [cam] = found.getVideoTracks();
  const quiet = mic ? null : silence();
  return {
    stream: new MediaStream([mic || quiet.track, cam || blankVideo()]),
    hasMic: Boolean(mic),
    hasCam: Boolean(cam),
    // Without a microphone the second try, for sound only, says why. Otherwise the first one does.
    problem: REASONS[errors[mic ? 0 : 1]] || "",
    close: () => quiet?.close(),
  };
}
