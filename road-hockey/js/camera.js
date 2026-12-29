// The phone's camera and body tracking. Everything happens on this phone: the picture goes from
// the camera to MediaPipe and no further. Only the points it finds are handed on.
//
// vendor/mediapipe is version 0.10.35 on purpose. From 1.0 the library reports usage to Google.
import { PoseLandmarker } from '../../vendor/mediapipe/vision_bundle.mjs?v=1';

const AT = new URL('../../vendor/mediapipe/', import.meta.url).href;
const FILES = { wasm: 'vision_wasm_internal.wasm?v=1', model: 'pose_landmarker_lite.task?v=1' };
const BYTES = 11153617 + 5777746; // both files, for the progress figure

export async function openCamera(video) {
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no camera here'), { name: 'NotSupportedError' });
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
  });
  video.srcObject = stream;
  await video.play();
  return stream;
}

let files = null;
export function loadFiles(progress) {
  if (files) return files;
  let got = 0;
  const load = async (name) => {
    const res = await fetch(AT + name);
    if (!res.ok) throw new Error(`${name}: ${res.status}`);
    const parts = [], reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      got += value.length;
      progress(Math.min(99, Math.round((got / BYTES) * 100)));
    }
    return new Blob(parts, { type: 'application/wasm' });
  };
  files = Promise.all([load(FILES.wasm), load(FILES.model).then((b) => b.arrayBuffer())])
    .then(([wasm, model]) => ({ wasm: URL.createObjectURL(wasm), model: new Uint8Array(model) }));
  files.catch(() => { files = null; }); // so another tap tries again
  return files;
}

// Calls seen(landmarks or null, { aspect, took, at }) for each camera picture: `took` is the ms spent
// tracking, and `at` when the camera delivered the picture, on performance.now()'s clock.
export async function track(video, { wasm, model }, wanted, seen, failed) {
  let marker = null, using = '', stopped = false, last = 0, bad = 0, busy = false;

  async function make(delegate) {
    marker?.close();
    marker = null;
    marker = await PoseLandmarker.createFromOptions(
      { wasmLoaderPath: `${AT}vision_wasm_internal.js?v=1`, wasmBinaryPath: wasm },
      { baseOptions: { modelAssetBuffer: model.slice(), delegate }, runningMode: 'VIDEO', numPoses: 1 },
    );
    using = delegate;
    bad = 0;
  }
  // Some phones, iPhones above all, can't track on the graphics chip. The processor is slower but works.
  async function use(delegate) {
    busy = true;
    try {
      try { await make(delegate); } catch (err) {
        if (delegate !== 'GPU') throw err;
        console.warn('Tracking on the graphics chip failed:', err);
        await make('CPU');
      }
    } finally { busy = false; }
  }

  function look(now, meta) {
    if (stopped) return;
    if (!busy && marker && video.videoWidth && !document.hidden) {
      const start = performance.now();
      // Where the browser says when the camera took the picture, count from then.
      const taken = [meta?.captureTime, meta?.presentationTime].find((t) => t > start - 500 && t <= start) ?? start;
      last = Math.max(last + 1, Math.round(start));
      try {
        const marks = marker.detectForVideo(video, last).landmarks[0] || null;
        bad = 0;
        seen(marks, { aspect: video.videoWidth / video.videoHeight, took: performance.now() - start, at: taken });
      } catch (err) {
        console.warn('Tracking failed:', err);
        if (++bad >= 5) { if (using === 'GPU') use('CPU').catch(failed); else { stopped = true; failed(err); return; } }
      }
    }
    wait();
  }
  let shown = -1;
  function wait() {
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(look);
    else requestAnimationFrame((now) => { if (video.currentTime === shown) { wait(); return; } shown = video.currentTime; look(now); });
  }

  await use(wanted);
  wait();
  return {
    get using() { return using; },
    switch: () => use(using === 'GPU' ? 'CPU' : 'GPU').catch(failed),
    stop() { stopped = true; marker?.close(); marker = null; },
  };
}
