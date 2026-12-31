// Sign Language Recognition — MediaPipe hand tracking + rule-based gestures
import { HandLandmarker, FilesetResolver } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs";

const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const MODEL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

const $ = (id) => document.getElementById(id);
const el = {
  loader: $("loader"), loadMsg: $("loadMsg"), loadSub: $("loadSub"), loadErr: $("loadErr"),
  camBadge: $("camBadge"), fps: $("fps"),
  settingsBtn: $("settingsBtn"), settings: $("settings"),
  holdRange: $("holdRange"), holdVal: $("holdVal"), rateRange: $("rateRange"), rateVal: $("rateVal"),
  video: $("video"), overlay: $("overlay"), statusPill: $("statusPill"),
  empty: $("empty"), emptyTitle: $("emptyTitle"), emptyText: $("emptyText"), emptyStart: $("emptyStart"),
  gName: $("gName"), gType: $("gType"), holdPct: $("holdPct"), holdBar: $("holdBar"),
  startBtn: $("startBtn"), pauseBtn: $("pauseBtn"), restartBtn: $("restartBtn"),
  sentence: $("sentence"), undoBtn: $("undoBtn"), clearBtn: $("clearBtn"),
  speechBtn: $("speechBtn"), replayBtn: $("replayBtn"),
  glist: $("glist"), hist: $("hist"), statusText: $("statusText"),
};

// ---------- gestures you can edit ----------
const GESTURES = [
  { word: "Hello",     hint: "Open palm" },
  { word: "Yes",       hint: "Thumbs up" },
  { word: "No",        hint: "Thumbs down" },
  { word: "Peace",     hint: "Index + middle" },
  { word: "Water",     hint: "Three fingers" },
  { word: "You",       hint: "Point with index" },
  { word: "I love you", hint: "Thumb, index, pinky" },
  { word: "Call me",   hint: "Thumb + pinky" },
  { word: "OK",        hint: "Thumb touches index" },
  { word: "Help",      hint: "Closed fist" },
];

// ---------- state ----------
let landmarker = null, stream = null, running = false, paused = false, rafId = 0;
let lastVideoTime = -1, frames = 0, fpsStart = performance.now();
let words = [], speechOn = true;
let current = null, since = 0, locked = false; // locked: already confirmed this sign
let holdMs = 600, rate = 1;

// ---------- helpers ----------
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function classify(lm) {
  const hs = dist(lm[0], lm[9]) || 0.001; // hand size
  const ext = (tip, pip) => dist(lm[tip], lm[0]) > dist(lm[pip], lm[0]);
  const idx = ext(8, 6), mid = ext(12, 10), ring = ext(16, 14), pinky = ext(20, 18);
  const thumb = dist(lm[4], lm[5]) > 0.55 * hs && dist(lm[4], lm[17]) > dist(lm[3], lm[17]);

  if (dist(lm[4], lm[8]) < 0.3 * hs && mid && ring && pinky) return "OK";

  if (!idx && !mid && !ring && !pinky && thumb) {
    const dx = lm[4].x - lm[2].x, dy = lm[4].y - lm[2].y;
    if (Math.abs(dy) > Math.abs(dx)) return dy < 0 ? "Yes" : "No";
  }
  if (idx && mid && ring && pinky) return "Hello";
  if (idx && mid && ring && !pinky) return "Water";
  if (idx && mid && !ring && !pinky) return "Peace";
  if (thumb && idx && !mid && !ring && pinky) return "I love you";
  if (thumb && !idx && !mid && !ring && pinky) return "Call me";
  if (idx && !mid && !ring && !pinky) return "You";
  if (!idx && !mid && !ring && !pinky && !thumb) return "Help";
  return null;
}

function setStatus(text) { el.statusPill.textContent = text; el.statusText.textContent = text; }

function setBadge(on, text) {
  el.camBadge.classList.toggle("live", on);
  el.camBadge.querySelector("span").textContent = text;
}

function renderSentence() {
  el.sentence.innerHTML = "";
  if (!words.length) {
    const ph = document.createElement("span");
    ph.className = "ph";
    ph.textContent = "Confirmed words appear here";
    el.sentence.appendChild(ph);
  } else {
    el.sentence.textContent = words.join(" ");
  }
}

function addHistory(word) {
  const row = document.createElement("div");
  const t = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const a = document.createElement("strong"); a.textContent = word;
  const b = document.createElement("span"); b.textContent = t; b.style.color = "var(--mute)";
  row.append(a, b);
  el.hist.prepend(row);
  while (el.hist.children.length > 8) el.hist.lastChild.remove();
}

function speak(text) {
  if (!speechOn || !text || !("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = rate;
  speechSynthesis.speak(u);
}

function highlight(word) {
  [...el.glist.children].forEach((c) => c.classList.toggle("active", c.dataset.word === word));
}

function resetHold() {
  current = null; since = 0;
  el.holdBar.style.width = "0%";
  el.holdPct.textContent = "0%";
}

function confirm(word) {
  words.push(word);
  renderSentence();
  addHistory(word);
  speak(word);
  locked = true;
  resetHold();
}

// ---------- drawing ----------
const ctx = el.overlay.getContext("2d");

function draw(hands) {
  const w = el.overlay.width, h = el.overlay.height;
  ctx.clearRect(0, 0, w, h);
  hands.forEach((lm) => {
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(127,227,189,.9)";
    HandLandmarker.HAND_CONNECTIONS.forEach(({ start, end }) => {
      ctx.beginPath();
      ctx.moveTo(lm[start].x * w, lm[start].y * h);
      ctx.lineTo(lm[end].x * w, lm[end].y * h);
      ctx.stroke();
    });
    lm.forEach((p, i) => {
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, i % 4 === 0 ? 6 : 4, 0, Math.PI * 2);
      ctx.fillStyle = i % 4 === 0 ? "#ff8a3d" : "#ffffff";
      ctx.fill();
    });
  });
}

// ---------- detection loop ----------
function loop() {
  if (!running) return;
  rafId = requestAnimationFrame(loop);
  const v = el.video;
  if (paused || v.readyState < 2 || v.currentTime === lastVideoTime) return;
  lastVideoTime = v.currentTime;

  const res = landmarker.detectForVideo(v, performance.now());
  const hands = res.landmarks || [];
  draw(hands);

  // fps
  frames++;
  const now = performance.now();
  if (now - fpsStart >= 1000) {
    el.fps.textContent = Math.round((frames * 1000) / (now - fpsStart)) + " fps";
    frames = 0; fpsStart = now;
  }

  if (!hands.length) {
    el.gName.textContent = "No hand";
    el.gName.style.color = "var(--mute)";
    el.gType.textContent = "";
    setStatus("Show one hand to the camera");
    highlight(null);
    locked = false;
    resetHold();
    return;
  }

  const word = classify(hands[0]);
  highlight(word);

  if (!word) {
    el.gName.textContent = "Unknown";
    el.gName.style.color = "var(--mute)";
    el.gType.textContent = "Try one of the supported signs";
    setStatus("Sign not recognised");
    locked = false;
    resetHold();
    return;
  }

  const g = GESTURES.find((x) => x.word === word);
  el.gName.textContent = word;
  el.gName.style.color = "var(--orange)";
  el.gType.textContent = g ? g.hint : "";

  if (word !== current) {
    current = word; since = now;
    locked = false;
  }
  if (locked) { setStatus("Confirmed. Change sign or lower your hand"); return; }

  const pct = Math.min(1, (now - since) / holdMs);
  el.holdBar.style.width = Math.round(pct * 100) + "%";
  el.holdPct.textContent = Math.round(pct * 100) + "%";
  setStatus("Hold steady…");
  if (pct >= 1) confirm(word);
}

// ---------- camera ----------
async function startCamera() {
  if (running) return;
  try {
    el.emptyText.textContent = "Starting camera…";
    stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 960 }, height: { ideal: 720 }, facingMode: "user" },
      audio: false,
    });
  } catch (err) {
    el.emptyTitle.textContent = "Camera blocked";
    el.emptyText.textContent = "Allow camera access in your browser, and open this page at localhost or HTTPS.";
    setStatus("Camera unavailable");
    return;
  }
  el.video.srcObject = stream;
  await el.video.play();
  el.overlay.width = el.video.videoWidth;
  el.overlay.height = el.video.videoHeight;
  el.video.style.transform = el.overlay.style.transform = "scaleX(-1)"; // mirror view

  el.empty.classList.add("hide");
  running = true; paused = false; lastVideoTime = -1;
  el.startBtn.disabled = true;
  el.pauseBtn.disabled = false;
  el.restartBtn.disabled = false;
  el.pauseBtn.querySelector("span").textContent = "Pause detection";
  setBadge(true, "Camera live");
  setStatus("Show one hand to the camera");
  loop();
}

function stopCamera() {
  running = false;
  cancelAnimationFrame(rafId);
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = null;
  el.video.srcObject = null;
  ctx.clearRect(0, 0, el.overlay.width, el.overlay.height);
  resetHold();
  highlight(null);
  el.gName.textContent = "No hand";
  el.gName.style.color = "var(--mute)";
  el.gType.textContent = "";
  el.fps.textContent = "-- fps";
}

// ---------- UI wiring ----------
el.startBtn.onclick = startCamera;
el.emptyStart.onclick = startCamera;

el.pauseBtn.onclick = () => {
  paused = !paused;
  el.pauseBtn.querySelector("span").textContent = paused ? "Resume detection" : "Pause detection";
  setBadge(true, paused ? "Paused" : "Camera live");
  setStatus(paused ? "Detection paused" : "Show one hand to the camera");
  if (paused) { resetHold(); ctx.clearRect(0, 0, el.overlay.width, el.overlay.height); }
};

el.restartBtn.onclick = async () => {
  stopCamera();
  await startCamera();
};

el.undoBtn.onclick = () => { words.pop(); renderSentence(); };
el.clearBtn.onclick = () => { words = []; renderSentence(); };
el.replayBtn.onclick = () => {
  if (!words.length) return;
  const prev = speechOn; speechOn = true;
  speak(words.join(" "));
  speechOn = prev;
};
el.speechBtn.onclick = () => {
  speechOn = !speechOn;
  el.speechBtn.classList.toggle("on", speechOn);
  el.speechBtn.querySelector("span").textContent = speechOn ? "Speech on" : "Speech off";
  if (!speechOn && "speechSynthesis" in window) speechSynthesis.cancel();
};

el.settingsBtn.onclick = (e) => { e.stopPropagation(); el.settings.classList.toggle("open"); };
document.addEventListener("click", (e) => {
  if (!el.settings.contains(e.target) && e.target !== el.settingsBtn) el.settings.classList.remove("open");
});
el.holdRange.oninput = () => { holdMs = +el.holdRange.value; el.holdVal.textContent = holdMs + " ms"; };
el.rateRange.oninput = () => { rate = +el.rateRange.value; el.rateVal.textContent = rate.toFixed(1) + "x"; };

// gesture list
GESTURES.forEach((g) => {
  const c = document.createElement("div");
  c.dataset.word = g.word;
  const a = document.createElement("strong"); a.textContent = g.word;
  const b = document.createElement("div"); b.textContent = g.hint; b.style.opacity = ".7"; b.style.fontSize = ".75rem";
  c.append(a, b);
  el.glist.appendChild(c);
});

window.addEventListener("pagehide", stopCamera);

// ---------- boot: load the model, then hide the loader ----------
async function init() {
  try {
    el.loadMsg.textContent = "Loading hand tracking model…";
    const fileset = await FilesetResolver.forVisionTasks(WASM);
    const make = (delegate) => HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL, delegate },
      runningMode: "VIDEO",
      numHands: 1,
    });
    try { landmarker = await make("GPU"); }
    catch { landmarker = await make("CPU"); }

    el.loader.classList.add("hide");
    el.empty.classList.remove("hide");
    setStatus("Press Start camera, then hold a sign steady to confirm it");
  } catch (err) {
    console.error(err);
    el.loadMsg.textContent = "Could not start the AI engine";
    el.loadSub.textContent = "CHECK YOUR INTERNET CONNECTION";
    el.loadErr.textContent = String(err && err.message ? err.message : err);
  }
}

renderSentence();
init();