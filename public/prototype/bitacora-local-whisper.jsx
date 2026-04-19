// Bitácora — on-device Whisper via Transformers.js.
// Model runs 100% in the browser: audio never leaves the device.
// First use downloads ~75MB (Xenova/whisper-tiny), cached by the browser
// so subsequent recordings transcribe without network.

// Tiny multilingual covers Spanish decently; bump to base (~150MB) later
// if accuracy is tight.
const LOCAL_WHISPER_MODEL = 'Xenova/whisper-tiny';

// Default recording language. The app defaults to Spanish today; when the
// EN landing wraps the prototype we will make this configurable.
const LOCAL_WHISPER_LANGUAGE = 'spanish';

let _pipelinePromise = null;

function whenHFReady() {
  if (window.__hf?.ready) return Promise.resolve(window.__hf);
  return new Promise(resolve => {
    window.addEventListener('hf-ready', () => resolve(window.__hf), { once: true });
  });
}

// Returns a ready transcriber pipeline, loading the model on first call.
// onProgress(pct, stage) is invoked while weights download (pct: 0–100).
async function getLocalTranscriber(onProgress) {
  if (_pipelinePromise) return _pipelinePromise;
  _pipelinePromise = (async () => {
    const hf = await whenHFReady();
    const transcriber = await hf.pipeline('automatic-speech-recognition', LOCAL_WHISPER_MODEL, {
      progress_callback: (p) => {
        if (!onProgress) return;
        if (p.status === 'progress' && typeof p.progress === 'number') {
          onProgress(Math.round(p.progress), p.file || 'model');
        } else if (p.status === 'ready') {
          onProgress(100, 'ready');
        }
      },
    });
    return transcriber;
  })();
  return _pipelinePromise;
}

// Decodes any browser-recordable audio blob (webm/mp4/mp3) into a 16 kHz
// mono Float32Array — the exact shape Whisper expects.
async function blobToPCM16k(blob) {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const ctx = new AudioCtx();
  const decoded = await ctx.decodeAudioData(arrayBuffer);

  // Downmix to mono
  const len = decoded.length;
  const mono = new Float32Array(len);
  const channels = decoded.numberOfChannels;
  for (let c = 0; c < channels; c++) {
    const data = decoded.getChannelData(c);
    for (let i = 0; i < len; i++) mono[i] += data[i] / channels;
  }

  // Resample to 16kHz using an OfflineAudioContext
  const targetRate = 16000;
  if (decoded.sampleRate === targetRate) {
    ctx.close();
    return mono;
  }
  const offline = new OfflineAudioContext(1, Math.ceil(decoded.duration * targetRate), targetRate);
  const src = offline.createBufferSource();
  const buf = offline.createBuffer(1, mono.length, decoded.sampleRate);
  buf.copyToChannel(mono, 0);
  src.buffer = buf;
  src.connect(offline.destination);
  src.start();
  const rendered = await offline.startRendering();
  ctx.close();
  return rendered.getChannelData(0);
}

// Transcribes an audio Blob locally. Returns { text, duration }.
async function transcribeLocally(blob, onProgress) {
  const transcriber = await getLocalTranscriber(onProgress);
  const pcm = await blobToPCM16k(blob);
  const duration = pcm.length / 16000;
  const out = await transcriber(pcm, {
    language: LOCAL_WHISPER_LANGUAGE,
    task: 'transcribe',
    chunk_length_s: 30,
    stride_length_s: 5,
  });
  return {
    text: (out && out.text ? out.text : '').trim(),
    duration,
    segments: [],
  };
}

Object.assign(window, {
  LOCAL_WHISPER_MODEL,
  getLocalTranscriber,
  transcribeLocally,
});
