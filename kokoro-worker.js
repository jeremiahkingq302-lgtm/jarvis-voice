// Runs the Kokoro voice model in the background so the dashboard never freezes.
// Free, runs 100% in the browser. The model (~90 MB) downloads once, then the browser caches it.
import { KokoroTTS } from "https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js";

var MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
var tts = null, loading = null;

function load(device) {
  if (tts) return Promise.resolve(tts);
  if (loading) return loading;
  var useGpu = device === "webgpu";
  loading = KokoroTTS.from_pretrained(MODEL, {
    dtype: useGpu ? "fp32" : "q8",
    device: useGpu ? "webgpu" : "wasm",
    progress_callback: function (p) {
      if (p && p.status === "progress" && p.file && /\.onnx$/.test(p.file)) postMessage({ type: "progress", pct: Math.round(p.progress || 0) });
    }
  }).then(function (t) {
    // One silent warm-up line so Jarvis's first real answer isn't slow.
    return t.generate("Ready.", { voice: "bm_george" }).catch(function () {}).then(function () { return t; });
  }).then(function (t) {
    tts = t;
    postMessage({ type: "ready", device: useGpu ? "webgpu" : "wasm" });
    return t;
  }).catch(function (err) {
    loading = null;
    if (useGpu) return load("wasm"); // WebGPU failed: fall back to CPU
    throw err;
  });
  return loading;
}

onmessage = async function (e) {
  var m = e.data || {};
  try {
    if (m.type === "load") { await load(m.device); return; }
    if (m.type === "speak") {
      var t = await load(m.device);
      var a = await t.generate(m.text, { voice: m.voice || "bm_george", speed: m.speed || 1 });
      var pcm = a.audio;
      postMessage({ type: "audio", id: m.id, audio: pcm, rate: a.sampling_rate }, [pcm.buffer]);
    }
  } catch (err) {
    postMessage({ type: "error", id: m.id, message: String((err && err.message) || err) });
  }
};
