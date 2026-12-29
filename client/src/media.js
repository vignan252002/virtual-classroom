// Camera and microphone. Someone without one, or who blocks it, can still join.

const ask = (what) => navigator.mediaDevices.getUserMedia(what);

async function first(...tries) {
  for (const what of tries) {
    try {
      return await ask(what);
    } catch {
      // not available or not allowed: try the next one
    }
  }
  return new MediaStream();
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

export async function getMedia() {
  const found = await first({ video: true, audio: true }, { audio: true }, { video: true });
  const [mic] = found.getAudioTracks();
  const [cam] = found.getVideoTracks();
  const quiet = mic ? null : silence();
  return {
    stream: new MediaStream([mic || quiet.track, cam || blankVideo()]),
    hasMic: Boolean(mic),
    hasCam: Boolean(cam),
    close: () => quiet?.close(),
  };
}
