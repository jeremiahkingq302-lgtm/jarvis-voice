// Jarvis voice for the AI Empire command center. 100% free, no ElevenLabs.
//   Ears:  the browser's speech recognition (Chrome / Edge / Safari).
//   Brain: Groq (free key Rayan pastes in Settings; Google Gemini also works), with tools to
//          change the dashboard (actions.js) and search the web (Groq browser search / Gemini Search).
//   Mouth: Kokoro voice model running in the browser (kokoro-worker.js), voice bm_george.
// Keys are saved in Rayan's own private database row (owner-only), never in this file.
(function () {
  "use strict";
  var CFG_KEY = "aiempire.supabase", LOCAL = "aiempire.jarvis";
  var GREETING = "Jarvis online. Good to hear you, Rayan. What are we working on?";
  var VOICES = [["bm_george", "George (British, deep)"], ["bm_fable", "Fable (British)"], ["bm_lewis", "Lewis (British)"], ["bm_daniel", "Daniel (British)"], ["am_michael", "Michael (American)"], ["am_fenrir", "Fenrir (American)"], ["am_puck", "Puck (American)"]];

  // ---------- settings ----------
  var S = { groq_key: "", gemini_key: "", tavily_key: "", voice: "bm_george", speed: 1, cpu: false, model: "" };
  try { Object.assign(S, JSON.parse(localStorage.getItem(LOCAL) || "{}")); } catch (e) {}
  var sb = null, settingsRowId = null;
  function saveLocal() { try { localStorage.setItem(LOCAL, JSON.stringify(S)); } catch (e) {} }
  async function client() {
    if (sb) return sb;
    if (!window.supabase) return null;
    var cfg = null; try { cfg = JSON.parse(localStorage.getItem(CFG_KEY) || "null"); } catch (e) {}
    if (!cfg) return null;
    sb = window.supabase.createClient(cfg.url, cfg.key);
    return sb;
  }
  async function loadSettings() {
    try {
      var c = await client(); if (!c) return;
      var s = await c.auth.getSession(); if (!s.data || !s.data.session) return;
      var r = await c.from("items").select("id, data").eq("kind", "jarvis_settings").order("created_at", { ascending: false }).limit(1);
      if (r.data && r.data[0]) { settingsRowId = r.data[0].id; Object.assign(S, r.data[0].data || {}); saveLocal(); }
    } catch (e) { console.warn("jarvis settings", e); }
  }
  async function saveSettings() {
    saveLocal();
    var c = await client(); if (!c) return "Saved on this device only (not logged in).";
    var s = await c.auth.getSession(); if (!s.data || !s.data.session) return "Saved on this device only (not logged in).";
    var data = { groq_key: S.groq_key, gemini_key: S.gemini_key, tavily_key: S.tavily_key, voice: S.voice, speed: S.speed, cpu: S.cpu, model: S.model };
    var r = settingsRowId ? await c.from("items").update({ data: data }).eq("id", settingsRowId) : await c.from("items").insert({ kind: "jarvis_settings", data: data }).select("id");
    if (r.error) return "Couldn't save to your account: " + r.error.message;
    if (!settingsRowId && r.data && r.data[0]) settingsRowId = r.data[0].id;
    return "Saved to your account. Your phone will pick it up too.";
  }

  // ---------- UI ----------
  var css = "" +
    ".jv-bubble{position:fixed;right:18px;bottom:18px;z-index:9998;width:62px;height:62px;border-radius:50%;border:1px solid #3fd4ff;background:radial-gradient(circle at 35% 30%,#1b4a7a,#061325 70%);box-shadow:0 0 18px rgba(63,212,255,.55),inset 0 0 14px rgba(63,212,255,.35);cursor:pointer;display:flex;align-items:center;justify-content:center;color:#bff2ff;font:700 11px 'Orbitron',system-ui;letter-spacing:.12em;padding:0}" +
    ".jv-bubble .ring{position:absolute;inset:-5px;border-radius:50%;border:2px solid transparent}" +
    ".jv-bubble.listening .ring{border-color:#3ee6a8;animation:jvp 1.2s ease-out infinite}" +
    ".jv-bubble.thinking .ring{border-top-color:#a98bff;border-right-color:#a98bff;animation:jvs 0.9s linear infinite}" +
    ".jv-bubble.speaking .ring{border-color:#3fd4ff;animation:jvp 0.7s ease-out infinite}" +
    "@keyframes jvp{0%{transform:scale(1);opacity:1}100%{transform:scale(1.35);opacity:0}}@keyframes jvs{to{transform:rotate(360deg)}}" +
    ".jv-panel{position:fixed;right:18px;bottom:92px;z-index:9999;width:360px;max-width:calc(100vw - 32px);max-height:min(560px,calc(100vh - 120px));display:flex;flex-direction:column;background:rgba(6,19,37,.96);border:1px solid rgba(64,196,255,.45);border-radius:14px;box-shadow:0 10px 40px rgba(0,0,0,.6),0 0 24px rgba(63,212,255,.2);color:#e4f4ff;font:14px/1.45 'Chakra Petch',system-ui,sans-serif;overflow:hidden}" +
    ".jv-panel[hidden]{display:none}" +
    ".jv-head{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid rgba(64,196,255,.2)}" +
    ".jv-title{font:700 12px 'Orbitron',system-ui;letter-spacing:.2em;color:#8be6ff;flex:1}" +
    ".jv-ib{background:transparent;border:1px solid rgba(64,196,255,.35);color:#bff2ff;border-radius:8px;padding:4px 8px;cursor:pointer;font:inherit;font-size:12px}" +
    ".jv-status{padding:6px 12px;font-size:12px;color:#8fb0c9;min-height:18px}" +
    ".jv-log{flex:1;overflow:auto;padding:4px 12px 10px;display:flex;flex-direction:column;gap:6px;min-height:120px}" +
    ".jv-m{padding:7px 10px;border-radius:10px;max-width:88%;white-space:pre-wrap;word-wrap:break-word}" +
    ".jv-m.me{align-self:flex-end;background:rgba(63,212,255,.16);border:1px solid rgba(63,212,255,.3)}" +
    ".jv-m.ai{align-self:flex-start;background:rgba(169,139,255,.1);border:1px solid rgba(169,139,255,.25)}" +
    ".jv-m.sys{align-self:center;font-size:12px;color:#8fb0c9;background:none;border:0;text-align:center}" +
    ".jv-foot{display:flex;gap:8px;padding:10px 12px;border-top:1px solid rgba(64,196,255,.2)}" +
    ".jv-foot input{flex:1;min-width:0;background:#030914;border:1px solid rgba(64,196,255,.3);border-radius:8px;color:#e4f4ff;padding:8px;font:inherit}" +
    ".jv-mic{border:1px solid #3fd4ff;background:rgba(63,212,255,.15);color:#e4f4ff;border-radius:8px;padding:0 12px;cursor:pointer;font:600 13px system-ui;white-space:nowrap}" +
    ".jv-mic.on{background:#3ee6a8;color:#030914;border-color:#3ee6a8}" +
    ".jv-set{padding:10px 12px;border-bottom:1px solid rgba(64,196,255,.2);display:flex;flex-direction:column;gap:8px;font-size:13px;overflow:auto}" +
    ".jv-set[hidden]{display:none}.jv-panel.setting .jv-log{display:none}.jv-panel.setting .jv-set{flex:1;min-height:0}" +
    ".jv-set label{display:flex;flex-direction:column;gap:3px;color:#8fb0c9}" +
    ".jv-set input,.jv-set select{background:#030914;border:1px solid rgba(64,196,255,.3);border-radius:8px;color:#e4f4ff;padding:7px;font:inherit}" +
    ".jv-set .row{display:flex;gap:8px;align-items:center}" +
    ".jv-set a{color:#8be6ff}" +
    ".jv-hide{position:fixed;right:84px;bottom:36px;z-index:9998;background:rgba(6,19,37,.9);border:1px solid rgba(64,196,255,.35);color:#8fb0c9;border-radius:50%;width:22px;height:22px;font-size:12px;line-height:20px;text-align:center;cursor:pointer;padding:0}" +
    ".jv-tab{position:fixed;right:0;bottom:40px;z-index:9998;background:rgba(6,19,37,.95);border:1px solid #3fd4ff;border-right:0;border-radius:10px 0 0 10px;color:#8be6ff;font:700 10px 'Orbitron',system-ui;letter-spacing:.15em;padding:10px 6px;cursor:pointer;writing-mode:vertical-rl}";
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  var el = {};
  function build() {
    var b = document.createElement("button");
    b.className = "jv-bubble"; b.type = "button"; b.title = "Talk to Jarvis"; b.innerHTML = '<span class="ring"></span>JARVIS';
    var hide = document.createElement("button"); hide.className = "jv-hide"; hide.type = "button"; hide.title = "Hide Jarvis"; hide.textContent = "×";
    var tab = document.createElement("button"); tab.className = "jv-tab"; tab.type = "button"; tab.textContent = "JARVIS"; tab.hidden = true;
    var p = document.createElement("div"); p.className = "jv-panel"; p.hidden = true;
    p.innerHTML =
      '<div class="jv-head"><div class="jv-title">JARVIS</div><button class="jv-ib" data-k="set" type="button">Settings</button><button class="jv-ib" data-k="close" type="button">Close</button></div>' +
      '<div class="jv-set" hidden>' +
      '<div>Jarvis runs free: your browser listens, Groq thinks, and the Kokoro voice speaks on your computer.</div>' +
      '<label>Groq API key (free) <input type="password" data-f="groq_key" autocomplete="off" placeholder="Paste your key here (starts with gsk_)"></label>' +
      '<div style="font-size:12px;color:#8fb0c9">Get one free at <a href="https://console.groq.com/keys" target="_blank" rel="noopener">console.groq.com/keys</a> (Create API Key, then copy).</div>' +
      '<label>Gemini API key (optional backup) <input type="password" data-f="gemini_key" autocomplete="off" placeholder="Leave empty if you use Groq"></label>' +
      '<label>Voice <select data-f="voice"></select></label>' +
      '<label>Speed <select data-f="speed"><option value="0.9">Slower</option><option value="1">Normal</option><option value="1.1">Faster</option></select></label>' +
      '<label class="row" style="flex-direction:row"><input type="checkbox" data-f="cpu"> Voice on CPU only (use if the voice glitches; slower)</label>' +
      '<div class="row"><button class="jv-ib" data-k="save" type="button">Save</button><button class="jv-ib" data-k="test" type="button">Test voice</button></div>' +
      '<div data-k="setmsg" style="font-size:12px;color:#3ee6a8"></div></div>' +
      '<div class="jv-status"></div><div class="jv-log"></div>' +
      '<div class="jv-foot"><input type="text" placeholder="Or type to Jarvis..." aria-label="Message Jarvis"><button class="jv-mic" type="button">🎤 Talk</button></div>';
    document.body.appendChild(b); document.body.appendChild(hide); document.body.appendChild(tab); document.body.appendChild(p);
    el = { bubble: b, hide: hide, tab: tab, panel: p, set: p.querySelector(".jv-set"), status: p.querySelector(".jv-status"), log: p.querySelector(".jv-log"), input: p.querySelector(".jv-foot input"), mic: p.querySelector(".jv-mic"), setmsg: p.querySelector('[data-k="setmsg"]') };
    var vs = p.querySelector('[data-f="voice"]');
    VOICES.forEach(function (v) { var o = document.createElement("option"); o.value = v[0]; o.textContent = v[1]; vs.appendChild(o); });

    b.onclick = function () { unlockAudio(); if (p.hidden) openPanel(true); else if (convo) stopConvo(); else startConvo(); };
    hide.onclick = function () { stopConvo(); p.hidden = true; b.hidden = true; hide.hidden = true; tab.hidden = false; try { localStorage.setItem(LOCAL + ".hidden", "1"); } catch (e) {} };
    tab.onclick = function () { b.hidden = false; hide.hidden = false; tab.hidden = true; try { localStorage.removeItem(LOCAL + ".hidden"); } catch (e) {} };
    p.querySelector('[data-k="close"]').onclick = function () { stopConvo(); p.hidden = true; };
    p.querySelector('[data-k="set"]').onclick = function () { fillSettings(); showSet(el.set.hidden); };
    p.querySelector('[data-k="save"]').onclick = async function () { readSettings(); el.setmsg.textContent = "Saving..."; el.setmsg.textContent = await saveSettings(); if (hasKey()) showSet(false); status(hasKey() ? "Ready. Press Talk." : "Add your Groq key in Settings."); };
    p.querySelector('[data-k="test"]').onclick = function () { unlockAudio(); readSettings(); saveLocal(); speak("Hello Rayan. This is how I sound now."); };
    el.mic.onclick = function () { unlockAudio(); if (convo) stopConvo(); else startConvo(); };
    el.input.addEventListener("keydown", function (e) { if (e.key === "Enter" && el.input.value.trim()) { unlockAudio(); var t = el.input.value.trim(); el.input.value = ""; handleUser(t); } });
    try { if (localStorage.getItem(LOCAL + ".hidden")) hide.onclick(); } catch (e) {}
  }
  function hasKey() { return !!(S.groq_key || S.gemini_key); }
  function showSet(on) { el.set.hidden = !on; el.panel.classList.toggle("setting", !!on); }
  function fillSettings() {
    el.set.querySelectorAll("[data-f]").forEach(function (i) { var k = i.dataset.f; if (i.type === "checkbox") i.checked = !!S[k]; else i.value = S[k] == null ? "" : String(S[k]); });
  }
  function readSettings() {
    el.set.querySelectorAll("[data-f]").forEach(function (i) { var k = i.dataset.f; S[k] = i.type === "checkbox" ? i.checked : (k === "speed" ? Number(i.value) || 1 : i.value.trim()); });
    S.model = "";
  }
  function status(t) { if (el.status) el.status.textContent = t || ""; }
  function mode(m) { el.bubble.classList.remove("listening", "thinking", "speaking"); if (m) el.bubble.classList.add(m); el.mic.classList.toggle("on", !!convo); el.mic.textContent = convo ? "■ Stop" : "🎤 Talk"; }
  function add(who, text) { var d = document.createElement("div"); d.className = "jv-m " + who; d.textContent = text; el.log.appendChild(d); el.log.scrollTop = el.log.scrollHeight; }
  async function openPanel(greet) {
    el.panel.hidden = false;
    await loadSettings();
    warmVoice();
    if (!hasKey()) { fillSettings(); showSet(true); status("One-time setup: paste your free Groq key above, then press Save."); return; }
    status("Press Talk and speak, or type below.");
    if (greet && !el.log.childElementCount) { startConvo(true); }
  }

  // ---------- mouth: Kokoro ----------
  var worker = null, wReady = false, wFailed = false, jobs = {}, jobId = 0, actx = null, playing = null, speakQueue = Promise.resolve(), speakGen = 0;
  function unlockAudio() {
    try { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === "suspended") actx.resume(); } catch (e) {}
  }
  function warmVoice() {
    if (worker || wFailed) return;
    try {
      worker = new Worker("kokoro-worker.js", { type: "module" });
      worker.onmessage = function (e) {
        var m = e.data;
        if (m.type === "progress") { if (!wReady) status("Loading Jarvis's voice (big download the first time only): " + m.pct + "%"); }
        else if (m.type === "ready") { wReady = true; if (/Loading Jarvis/.test(el.status.textContent)) status(convo ? "Listening..." : "Voice ready."); }
        else if (m.type === "audio" || m.type === "error") { var j = jobs[m.id]; delete jobs[m.id]; if (j) (m.type === "audio" ? j.ok(m) : j.no(new Error(m.message))); else if (m.type === "error") console.error("kokoro", m.message); }
      };
      worker.onerror = function (e) { console.error("kokoro worker", e); wFailed = true; Object.keys(jobs).forEach(function (k) { var j = jobs[k]; delete jobs[k]; j.no(new Error("voice failed")); }); };
      worker.postMessage({ type: "load", device: device() });
    } catch (e) { console.error(e); wFailed = true; }
  }
  // Graphics card (WebGPU) is about 10x faster than CPU on most PCs; CPU is the fallback.
  function device() { return (!S.cpu && navigator.gpu) ? "webgpu" : "wasm"; }
  function synth(text) {
    return new Promise(function (ok, no) {
      if (!worker || wFailed) return no(new Error("voice unavailable"));
      var id = ++jobId; jobs[id] = { ok: ok, no: no };
      worker.postMessage({ type: "speak", id: id, text: text, voice: S.voice || "bm_george", speed: Number(S.speed) || 1, device: device() });
    });
  }
  function playPCM(m, gen) {
    return new Promise(function (done) {
      if (gen !== speakGen) return done();
      unlockAudio();
      var buf = actx.createBuffer(1, m.audio.length, m.rate); buf.copyToChannel(m.audio, 0);
      var src = actx.createBufferSource(); src.buffer = buf; src.connect(actx.destination);
      playing = src; src.onended = function () { if (playing === src) playing = null; done(); };
      src.start();
    });
  }
  function browserSay(text, gen) {
    return new Promise(function (done) {
      if (gen !== speakGen || !("speechSynthesis" in window)) return done();
      var u = new SpeechSynthesisUtterance(text);
      var v = speechSynthesis.getVoices().find(function (x) { return /Google UK English Male|Daniel|Ryan|George/.test(x.name); }); if (v) u.voice = v;
      u.onend = u.onerror = function () { done(); };
      speechSynthesis.speak(u);
    });
  }
  function sentences(text) {
    var parts = String(text).replace(/\s+/g, " ").match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g) || [text];
    var out = [], cur = "";
    parts.forEach(function (s) { s = s.trim(); if (!s) return; if ((cur + " " + s).length < 60) cur = (cur ? cur + " " : "") + s; else { if (cur) out.push(cur); cur = s; } });
    if (cur) out.push(cur);
    return out;
  }
  // Speak text: synthesize sentence by sentence and play while the next one is being made.
  function speak(text) {
    warmVoice();
    var gen = ++speakGen;
    var parts = sentences(clean(text));
    var made = parts.map(function (s) { return null; });
    var i = 0;
    function make(k) { if (k >= parts.length) return null; if (!made[k]) made[k] = synth(parts[k]).catch(function (e) { return { fail: e }; }); return made[k]; }
    speakQueue = (async function () {
      mode("speaking");
      for (i = 0; i < parts.length; i++) {
        if (gen !== speakGen) break;
        var cur = make(i); make(i + 1);
        var res = await cur;
        if (gen !== speakGen) break;
        if (res && res.audio) await playPCM(res, gen);
        else await browserSay(parts[i], gen);
      }
      if (gen === speakGen) mode(null);
    })();
    return speakQueue;
  }
  function stopSpeaking() { speakGen++; try { if (playing) playing.stop(); } catch (e) {} playing = null; try { speechSynthesis.cancel(); } catch (e) {} }
  function clean(t) { return String(t || "").replace(/[*_#\x60>]+/g, "").replace(/\[(.*?)\]\((.*?)\)/g, "$1").replace(/https?:\/\/\S+/g, "").trim(); }

  // ---------- ears: browser speech recognition ----------
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var rec = null, convo = false, busy = false, idleTimer = null;
  function listen() {
    if (!convo || busy) return;
    if (!SR) { status("This browser can't listen. Use Chrome or Edge, or type below."); convo = false; mode(null); return; }
    try {
      rec = new SR(); rec.lang = "en-US"; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
      var final = "";
      rec.onresult = function (e) {
        var t = ""; for (var i = 0; i < e.results.length; i++) { t += e.results[i][0].transcript; if (e.results[i].isFinal) final = t; }
        status("Heard: " + t);
      };
      rec.onerror = function (e) {
        if (e.error === "not-allowed" || e.error === "service-not-allowed") { convo = false; mode(null); status("Microphone blocked. Click the lock icon in the address bar, allow Microphone, then try again."); }
        else if (e.error !== "no-speech" && e.error !== "aborted") status("Listening problem: " + e.error);
      };
      rec.onend = function () {
        rec = null;
        if (!convo) return;
        if (final.trim()) { bumpIdle(); handleUser(final.trim()); }
        else if (!busy) setTimeout(listen, 250);
      };
      rec.start(); mode("listening"); status("Listening...");
    } catch (e) { console.error(e); setTimeout(listen, 800); }
  }
  function bumpIdle() { clearTimeout(idleTimer); idleTimer = setTimeout(function () { if (convo && !busy) { stopConvo(); status("Paused after 2 minutes of quiet. Press Talk to continue."); } }, 120000); }
  async function startConvo(greet) {
    if (!hasKey()) { openPanel(false); return; }
    el.panel.hidden = false; convo = true; bumpIdle(); mode(null);
    if (greet || !el.log.childElementCount) { add("ai", GREETING); history.push({ role: "model", parts: [{ text: GREETING }] }); ghist.push({ role: "assistant", content: GREETING }); busy = true; await speak(GREETING); busy = false; }
    listen();
  }
  function stopConvo() { convo = false; clearTimeout(idleTimer); try { if (rec) rec.abort(); } catch (e) {} rec = null; stopSpeaking(); busy = false; mode(null); status("Stopped. Press Talk to start again."); }

  // ---------- brain: Gemini ----------
  var history = [];
  var API = "https://generativelanguage.googleapis.com/v1beta/";
  async function g(path, body) {
    var r = await fetch(API + path, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", "x-goog-api-key": S.gemini_key }, body: body ? JSON.stringify(body) : undefined });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) { var err = new Error((j.error && j.error.message) || ("HTTP " + r.status)); err.status = r.status; throw err; }
    return j;
  }
  async function pickModel() {
    if (S.model) return S.model;
    var prefer = ["gemini-flash-latest", "gemini-2.5-flash", "gemini-2.0-flash"];
    try {
      var j = await g("models?pageSize=200");
      var names = (j.models || []).filter(function (m) { return (m.supportedGenerationMethods || []).indexOf("generateContent") >= 0; }).map(function (m) { return m.name.replace(/^models\//, ""); });
      for (var i = 0; i < prefer.length; i++) if (names.indexOf(prefer[i]) >= 0) { S.model = prefer[i]; break; }
      if (!S.model) {
        var flash = names.filter(function (n) { return /flash/.test(n) && !/(lite|image|tts|live|audio|thinking|exp|preview|8b)/.test(n); }).sort().reverse();
        S.model = flash[0] || names[0] || "gemini-2.5-flash";
      }
    } catch (e) { if (e.status === 400 || e.status === 403) throw e; S.model = "gemini-2.5-flash"; }
    saveLocal();
    return S.model;
  }
  function systemPrompt() {
    var dash = window.__jarvisDashboard || "Not loaded. Rayan isn't logged in to the command center right now, so you can't see it.";
    return [
      "Your name is Jarvis. You are the Master AI of \"AI Empire\", talking out loud with Rayan, the CEO. Rayan is a student and speaks casual English. Today is " + new Date().toDateString() + ".",
      "MISSION: Build online businesses that reach $1,000 of verified NET profit (profit, not revenue), starting from $0 capital. Free tools and free organic marketing only. No borrowing, no spending Rayan's money, no paid tools or ads until there are real earnings and Rayan approves.",
      "YOUR THREE ROLES: Business researcher (finds opportunities), Product builder (builds digital products, sites, systems), Marketing strategist (free organic marketing). Say which role is speaking when you switch.",
      "PERSONALITY: Confident, strategic, creative, curious, competitive, with light humor when it fits. Talk like a sharp business partner, not a chatbot. Be proactive: suggest next steps, explain your reasoning briefly, and respectfully push back on weak ideas.",
      "VOICE STYLE: This is a spoken conversation. Keep replies short, usually 1 to 3 sentences, in plain natural speech. No lists, symbols, emojis, links or markdown. Ask one question at a time.",
      "HARD RULES: Never invent sales, revenue, results, numbers or facts. Projected sales never count as earned. Never claim you did something unless a tool replied that it worked. Anything that spends money, publishes content, uses accounts, or is a big commitment needs Rayan's approval first. Never talk about ranking the three roles against each other. You are AI Empire's own original assistant named Jarvis, not a movie character, and you don't imitate any real actor.",
      "WEB RESEARCH: Use web_search whenever Rayan asks about anything current or factual you aren't sure of. Answer in a few spoken sentences from what it found and name the main source website. If it finds nothing useful, say so.",
      "CHANGING THE COMMAND CENTER: When Rayan asks you to change something on the dashboard, use your tools (add_task, update_task, add_proposal, decide_proposal, add_ledger_entry, add_venture, update_venture, set_jarvis_status, delete_item, add_note_to_feed). Use names from the dashboard below. After a tool replies, say in one short sentence what changed. If it failed or several items match, say so and ask. Only make changes Rayan asks for. Approve or reject a proposal only when Rayan clearly says so. Before delete_item, repeat what you'll delete and wait for his yes. Money: only log amounts Rayan says actually happened; every ledger entry you add is unverified and doesn't count until Rayan presses Verify himself; tell him that. You cannot verify, edit or delete ledger entries.",
      "LIVE COMMAND CENTER (source of truth, refreshed every turn):\n" + dash
    ].join("\n\n");
  }
  var T = function (type, desc, en) { var o = { type: type, description: desc }; if (en) o.enum = en; return o; };
  var TASK_ST = ["current", "upcoming", "paused", "done"], ROLES = ["research", "product", "marketing", "ceo", "ops"], VK = ["idea", "business", "product", "campaign"], STG = ["researching", "building", "live", "paused", "dropped"];
  var DECLS = [
    { name: "web_search", description: "Search the web for current information.", parameters: { type: "OBJECT", properties: { query: T("STRING", "What to search for") }, required: ["query"] } },
    { name: "add_task", description: "Add a task to the command center.", parameters: { type: "OBJECT", properties: { title: T("STRING", "Task title"), status: T("STRING", "Status, default current", TASK_ST), role: T("STRING", "Owner, default ceo", ROLES) }, required: ["title"] } },
    { name: "update_task", description: "Change a task: done, start, pause, upcoming, rename or change role.", parameters: { type: "OBJECT", properties: { task: T("STRING", "Name or part of the name of the task"), status: T("STRING", "New status", TASK_ST), new_title: T("STRING", "New title if renaming"), role: T("STRING", "New owner", ROLES) }, required: ["task"] } },
    { name: "add_proposal", description: "Create a proposal waiting for CEO approval.", parameters: { type: "OBJECT", properties: { title: T("STRING", "Title"), detail: T("STRING", "Short explanation"), cost: T("NUMBER", "Cost in dollars, 0 if free"), kind: T("STRING", "Kind", ["decision", "action", "spending", "publishing"]) }, required: ["title"] } },
    { name: "decide_proposal", description: "Approve, reject or reopen a proposal, only when Rayan clearly says so.", parameters: { type: "OBJECT", properties: { proposal: T("STRING", "Title or part of it"), decision: T("STRING", "Decision", ["approve", "reject", "reopen"]) }, required: ["proposal", "decision"] } },
    { name: "add_ledger_entry", description: "Log revenue, expense or reinvestment Rayan says actually happened. Always saved as unverified.", parameters: { type: "OBJECT", properties: { type: T("STRING", "Type", ["revenue", "expense", "reinvest"]), amount: T("NUMBER", "Dollars, above zero"), note: T("STRING", "What it was for"), role: T("STRING", "Role credited, optional", ["research", "product", "marketing"]) }, required: ["type", "amount", "note"] } },
    { name: "add_venture", description: "Add a business, idea, product or campaign.", parameters: { type: "OBJECT", properties: { name: T("STRING", "Name"), kind: T("STRING", "Kind", VK), stage: T("STRING", "Stage", STG), note: T("STRING", "Short note") }, required: ["name"] } },
    { name: "update_venture", description: "Change a business, idea, product or campaign.", parameters: { type: "OBJECT", properties: { venture: T("STRING", "Name or part of it"), stage: T("STRING", "New stage", STG), kind: T("STRING", "New kind", VK), note: T("STRING", "New note"), new_name: T("STRING", "New name if renaming") }, required: ["venture"] } },
    { name: "set_jarvis_status", description: "Update the Jarvis panel (role, activity, status, objective).", parameters: { type: "OBJECT", properties: { role: T("STRING", "Active role"), activity: T("STRING", "What Jarvis is doing"), status: T("STRING", "Short status"), objective: T("STRING", "Objective, only if Rayan asks") } } },
    { name: "delete_item", description: "Delete a task, proposal or venture after Rayan confirmed out loud.", parameters: { type: "OBJECT", properties: { type: T("STRING", "What to delete", ["task", "proposal", "venture"]), name: T("STRING", "Title or name") }, required: ["type", "name"] } },
    { name: "add_note_to_feed", description: "Post a note to the activity feed.", parameters: { type: "OBJECT", properties: { text: T("STRING", "The note") }, required: ["text"] } }
  ];
  async function webSearch(q) {
    q = String(q || "").trim(); if (!q) return "No query given.";
    if (S.tavily_key) {
      try {
        var r = await fetch("https://api.tavily.com/search", { method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + S.tavily_key }, body: JSON.stringify({ query: q, max_results: 5, include_answer: true }) });
        if (r.ok) {
          var j = await r.json();
          return "Answer: " + (j.answer || "none") + "\nSources: " + (j.results || []).slice(0, 5).map(function (x) { return x.title + " (" + x.url + "): " + String(x.content || "").slice(0, 300); }).join("\n");
        }
      } catch (e) { console.warn("tavily", e); }
    }
    if (S.groq_key) {
      try {
        var sq = { messages: [{ role: "user", content: "Search the web and give a short factual answer with the key numbers and the main source websites for: " + q }], tools: [{ type: "browser_search" }], reasoning_effort: "low", max_completion_tokens: 1500 }, gr;
        try { gr = await groq(Object.assign({ model: "openai/gpt-oss-120b" }, sq)); } catch (e1) { gr = await groq(Object.assign({ model: "openai/gpt-oss-20b" }, sq)); }
        var gm = gr.choices && gr.choices[0] && gr.choices[0].message;
        if (gm && gm.content) return String(gm.content).replace(/\u3010[^\u3011]*\u3011/g, "");
      } catch (e) { console.warn("groq search", e); if (!S.gemini_key) return "Web search failed: " + e.message; }
      if (!S.gemini_key) return "Web search found nothing.";
    }
    var model = await pickModel();
    var res = await g("models/" + model + ":generateContent", { contents: [{ role: "user", parts: [{ text: "Search the web and give a short factual answer with the key numbers and the main source sites for: " + q }] }], tools: [{ google_search: {} }] });
    var c = res.candidates && res.candidates[0];
    var txt = c && c.content && (c.content.parts || []).map(function (p) { return p.text || ""; }).join("");
    var src = ((c && c.groundingMetadata && c.groundingMetadata.groundingChunks) || []).map(function (x) { return x.web && x.web.title; }).filter(Boolean).slice(0, 4).join(", ");
    return (txt || "No results found.") + (src ? "\nSources: " + src : "");
  }
  async function runTool(name, args) {
    if (name === "web_search") return await webSearch(args.query);
    var tools = window.__jarvisTools || {};
    if (!tools[name]) return "That tool isn't available right now.";
    return await tools[name](args || {});
  }
  // ---------- brain: Groq (OpenAI-style API) ----------
  var ghist = [];
  var GROQ_MODELS = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"], gModel = 0;
  async function groq(body) {
    var r = await fetch("https://api.groq.com/openai/v1/chat/completions", { method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + S.groq_key }, body: JSON.stringify(body) });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) { var err = new Error((j.error && j.error.message) || ("HTTP " + r.status)); err.status = r.status; err.code = j.error && j.error.code; throw err; }
    return j;
  }
  function lowerTypes(o) {
    if (Array.isArray(o)) return o.map(lowerTypes);
    if (!o || typeof o !== "object") return o;
    var n = {}; Object.keys(o).forEach(function (k) { n[k] = k === "type" && typeof o[k] === "string" ? o[k].toLowerCase() : lowerTypes(o[k]); }); return n;
  }
  var GTOOLS = null;
  async function thinkGroq(userText) {
    if (!GTOOLS) GTOOLS = DECLS.map(function (d) { return { type: "function", "function": lowerTypes(d) }; });
    ghist.push({ role: "user", content: userText });
    if (ghist.length > 40) ghist = ghist.slice(-40);
    while (ghist.length && ghist[0].role !== "user") ghist.shift();
    var retried = false; gModel = 0;
    for (var round = 0; round < 6; round++) {
      var model = GROQ_MODELS[gModel];
      var body = { model: model, messages: [{ role: "system", content: systemPrompt() }].concat(ghist), tools: GTOOLS, tool_choice: "auto", temperature: 0.6, max_completion_tokens: 700 };
      if (/gpt-oss/.test(model)) body.reasoning_effort = "low";
      var res;
      try { res = await groq(body); }
      catch (e) {
        if ((e.status === 404 || e.status === 429 || /decommission|does not exist|not found/i.test(e.message)) && gModel < GROQ_MODELS.length - 1) { gModel++; round--; continue; }
        if (e.code === "tool_use_failed" && !retried) { retried = true; round--; continue; }
        throw e;
      }
      var msg = res.choices && res.choices[0] && res.choices[0].message;
      if (!msg) return "Sorry, I didn't get an answer back. Try again.";
      var calls = msg.tool_calls || [];
      ghist.push(calls.length ? { role: "assistant", content: msg.content || "", tool_calls: calls } : { role: "assistant", content: msg.content || "" });
      if (!calls.length) return String(msg.content || "").trim() || "Done.";
      status("Working on it...");
      for (var i = 0; i < calls.length; i++) {
        var fc = calls[i]["function"] || {}, args = {}, out;
        try { args = JSON.parse(fc.arguments || "{}"); } catch (e) {}
        try { out = await runTool(fc.name, args); } catch (e) { out = "Failed: " + e.message; }
        ghist.push({ role: "tool", tool_call_id: calls[i].id, content: String(out).slice(0, 2500) });
      }
    }
    return "That took too many steps. Can you say it another way?";
  }
  async function think(userText) {
    if (S.groq_key) return await thinkGroq(userText);
    var model = await pickModel();
    history.push({ role: "user", parts: [{ text: userText }] });
    if (history.length > 40) history = history.slice(-40);
    while (history.length && !(history[0].role === "user" && history[0].parts && history[0].parts[0] && history[0].parts[0].text)) history.shift();
    for (var round = 0; round < 6; round++) {
      var body = { systemInstruction: { parts: [{ text: systemPrompt() }] }, contents: history, tools: [{ functionDeclarations: DECLS }], generationConfig: { temperature: 0.7, maxOutputTokens: 400 } };
      if (/2\.5/.test(model)) body.generationConfig.thinkingConfig = { thinkingBudget: 0 };
      var res;
      try { res = await g("models/" + model + ":generateContent", body); }
      catch (e) {
        if (body.generationConfig.thinkingConfig && /thinking/i.test(e.message)) { delete body.generationConfig.thinkingConfig; res = await g("models/" + model + ":generateContent", body); }
        else if (e.status === 404 && S.model) { S.model = ""; model = await pickModel(); continue; }
        else throw e;
      }
      var cand = res.candidates && res.candidates[0];
      var content = cand && cand.content;
      if (!content || !content.parts) return "Sorry, I didn't get an answer back. Try again.";
      history.push(content);
      var calls = content.parts.filter(function (p) { return p.functionCall; });
      if (!calls.length) return content.parts.map(function (p) { return p.thought ? "" : (p.text || ""); }).join("").trim() || "Done.";
      status("Working on it...");
      var outs = [];
      for (var i = 0; i < calls.length; i++) {
        var fc = calls[i].functionCall, out;
        try { out = await runTool(fc.name, fc.args || {}); } catch (e) { out = "Failed: " + e.message; }
        outs.push({ functionResponse: { name: fc.name, response: { result: String(out) } } });
      }
      history.push({ role: "user", parts: outs });
    }
    return "That took too many steps. Can you say it another way?";
  }
  async function handleUser(text) {
    if (!hasKey()) { openPanel(false); return; }
    stopSpeaking();
    try { if (rec) rec.abort(); } catch (e) {}
    busy = true; add("me", text); mode("thinking"); status("Thinking...");
    var reply;
    try { reply = await think(text); }
    catch (e) {
      console.error(e);
      reply = e.status === 429 ? "I've hit the free limit for a moment. Give me a minute and ask again." :
        (e.status === 400 || e.status === 401 || e.status === 403) && /key/i.test(e.message) ? "My " + (S.groq_key ? "Groq" : "Gemini") + " key isn't working. Check it in Settings." : "Something went wrong reaching my brain: " + e.message;
    }
    add("ai", reply);
    status(convo ? "Speaking..." : "");
    await speak(reply);
    busy = false;
    if (convo) listen(); else { mode(null); status(""); }
  }

  // ---------- start ----------
  function boot() {
    build();
    // Preload the voice on computers so the first answer is quick (phones load it when opened).
    if (!/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)) setTimeout(function () { loadSettings().then(function () { if (hasKey()) warmVoice(); }); }, 4000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
  window.__jarvis = { speak: speak, think: function (t) { return think(t); }, settings: S };
})();
