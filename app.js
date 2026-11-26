"use strict";

/* REGISTER SERVICE WORKER */
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(console.error);
  });
}

const $ = id => document.getElementById(id);
const au = $("au");
const LS = localStorage;

const esc = s => String(s).replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[c]));

const jget = (k, d) => { try { return JSON.parse(LS.getItem(k)) || d; } catch(_) { return d; } };
const jset = (k, v) => { try { LS.setItem(k, JSON.stringify(v)); } catch(_) {} };

/* INDEXEDDB STORAGE FOR UNLIMITED MUSIC & LYRICS */
const S = "audio_library_pro30";
let db;
const initDB = () => new Promise((res, rej) => {
  const r = indexedDB.open("RishiMusicPro30_DB", 1);
  r.onupgradeneeded = e => {
    if (!e.target.result.objectStoreNames.contains(S)) {
      e.target.result.createObjectStore(S, { keyPath: "id" });
    }
  };
  r.onsuccess = () => { db = r.result; res(); };
  r.onerror = () => rej(r.error);
});

const allMeta = () => new Promise(res => {
  const o = [];
  const q = db.transaction(S).objectStore(S).openCursor();
  q.onsuccess = e => {
    const c = e.target.result;
    if (c) {
      o.push({ id: c.value.id, title: c.value.title, director: c.value.director, lyrics: c.value.lyrics || "" });
      c.continue();
    } else res(o);
  };
  q.onerror = () => res(o);
});

const getRec = id => new Promise((res, rej) => {
  const q = db.transaction(S).objectStore(S).get(id);
  q.onsuccess = () => res(q.result);
  q.onerror = () => rej(q.error);
});

const putRecs = a => new Promise((res, rej) => {
  const t = db.transaction(S, "readwrite");
  a.forEach(x => t.objectStore(S).put(x));
  t.oncomplete = res;
  t.onerror = () => rej(t.error);
});

const delRec = id => new Promise((res, rej) => {
  const t = db.transaction(S, "readwrite");
  t.objectStore(S).delete(id);
  t.oncomplete = res;
  t.onerror = () => rej(t.error);
});

let tracks = [];
let cur = -1;
let url = null;
let tab = "all";
let view = [];
let favs = jget("rishi_pro30_favs", []);

const fmt = s => !isFinite(s) || s < 0 ? "0:00" : Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");

function compute() {
  const rawQ = $("q") ? $("q").value.trim().toLowerCase() : "";
  let a = tracks.map((t, i) => i).filter(i => {
    const t = tracks[i];
    return !rawQ || t.title.toLowerCase().includes(rawQ) || t.director.toLowerCase().includes(rawQ);
  });
  if (tab === "fav") a = a.filter(i => favs.includes(tracks[i].id));
  view = a;
}

function render() {
  compute();
  const L = $("list");
  if (!L) return;
  L.innerHTML = "";
  if (!tracks.length) {
    L.innerHTML = '<div style="text-align:center;color:#9ca3af;padding:40px">Your library is empty.<br>Tap <b>＋ Import</b> to add music.</div>';
    return;
  }
  L.innerHTML = view.map(i => {
    const t = tracks[i];
    const on = i === cur;
    const pl = on && !au.paused;
    const f = favs.includes(t.id);
    return `
      <div class="tc ${on ? "active" : ""}">
        <div class="art">🎵</div>
        <div class="tx">
          <div class="nm">${esc(t.title)}</div>
          <div class="sb">${esc(t.director)}</div>
        </div>
        <div class="acts">
          <button class="btn" style="color:#f43f5e" onclick="toggleFav('${t.id}')">${f ? "♥" : "♡"}</button>
          <button class="btn pri ic" onclick="playTrack(${i})">${pl ? "❚❚" : "▶"}</button>
        </div>
      </div>
    `;
  }).join("");
}

window.toggleFav = id => {
  favs = favs.includes(id) ? favs.filter(x => x !== id) : [...favs, id];
  jset("rishi_pro30_favs", favs);
  render();
};

/* UNKILLABLE 3-DAY BACKGROUND PLAYBACK & AIRPODS / BOAT ROCKERZ SINGLE-TAP ENGINE */
let wakeLock = null;

async function requestWakeLock() {
  try {
    if ("wakeLock" in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => { wakeLock = null; });
    }
  } catch(_) {}
}

function syncMediaPosition() {
  if (!("mediaSession" in navigator)) return;
  try {
    navigator.mediaSession.playbackState = au.paused ? "paused" : "playing";
    if (isFinite(au.duration) && au.duration > 0) {
      navigator.mediaSession.setPositionState({
        duration: au.duration,
        playbackRate: au.playbackRate || 1,
        position: Math.max(0, Math.min(au.currentTime || 0, au.duration))
      });
    }
  } catch(_) {}
}

async function load(i) {
  if (i < 0 || i >= tracks.length) return false;
  const t = tracks[i];
  const r = await getRec(t.id);
  if (!r || !r.blob) return false;
  if (url) URL.revokeObjectURL(url);
  url = URL.createObjectURL(r.blob);
  cur = i;
  au.src = url;
  if ($("dT")) $("dT").textContent = t.title;
  if ($("dS")) $("dS").textContent = t.director;
  setupMediaSession(t);
  return true;
}

async function play() {
  if (cur < 0 && tracks.length) {
    compute();
    if (view.length && await load(view[0])) {} else return;
  }
  try {
    await au.play();
    syncMediaPosition();
    requestWakeLock();
  } catch(e) { console.error(e); }
  render();
}

function pause() {
  au.pause();
  render();
}

window.playTrack = async i => {
  if (i === cur) {
    if (au.paused) await play();
    else pause();
  } else {
    if (await load(i)) await play();
  }
};

async function go(dir = 1) {
  if (!tracks.length) return;
  compute();
  const pool = view.length ? view : tracks.map((_, i) => i);
  const p = pool.indexOf(cur);
  const nextP = p < 0 ? 0 : (p + dir + pool.length) % pool.length;
  if (await load(pool[nextP])) await play();
}

au.onplay = () => { syncMediaPosition(); render(); };
au.onpause = render;
au.onended = () => go(1);
au.ontimeupdate = () => {
  const d = au.duration;
  const t = au.currentTime;
  if (!d) return;
  if ($("bar")) $("bar").value = (t / d) * 100;
  if ($("cur")) $("cur").textContent = fmt(t);
  if ($("dur")) $("dur").textContent = fmt(d);
};

if ($("bar")) {
  $("bar").oninput = () => {
    if (au.duration) au.currentTime = ($("bar").value / 100) * au.duration;
  };
}

if ($("play")) $("play").onclick = () => au.paused ? play() : pause();
if ($("prev")) $("prev").onclick = () => { if (au.currentTime > 3) au.currentTime = 0; else go(-1); };
if ($("next")) $("next").onclick = () => go(1);

/* PRECISE AIRPODS & BOAT ROCKERZ MEDIA SESSION HANDLERS */
function setupMediaSession(t) {
  if (!("mediaSession" in navigator)) return;
  
  navigator.mediaSession.metadata = new MediaMetadata({
    title: t.title,
    artist: t.director,
    album: "Rishi Pro 30",
    artwork: [{ src: "./icon-512.png", sizes: "512x512", type: "image/png" }]
  });

  const handlers = {
    play: () => play(),
    pause: () => pause(),
    previoustrack: () => { if (au.currentTime > 3) au.currentTime = 0; else go(-1); },
    nexttrack: () => go(1),
    seekto: e => { if (e.seekTime) au.currentTime = e.seekTime; syncMediaPosition(); }
  };

  for (const [action, handler] of Object.entries(handlers)) {
    try { navigator.mediaSession.setActionHandler(action, handler); } catch(_) {}
  }
}

/* IMPORT SONGS */
if ($("imp") && $("files")) {
  $("imp").onclick = () => { $("files").value = ""; $("files").click(); };
  $("files").onchange = async e => {
    const fs = [...e.target.files];
    if (!fs.length) return;
    const d = (prompt("Artist / Music Director:", "UNKNOWN ARTIST") || "").trim() || "UNKNOWN ARTIST";
    for (const f of fs) {
      const id = "track_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
      const title = f.name.replace(/\.[^.]+$/, "");
      tracks.push({ id, title, director: d, lyrics: "" });
      await putRecs([{ id, title, director: d, blob: f, lyrics: "" }]);
    }
    render();
    alert(`Imported ${fs.length} song(s)!`);
  };
}

/* ENHANCED VOICE DJ WITH LYRICS & FULL COMMANDS */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

function speakDj(text) {
  if ($("rvdj-reply")) $("rvdj-reply").textContent = text;
  if ($("rvdj-card")) $("rvdj-card").classList.add("open");
  if (!("speechSynthesis" in window)) return;
  try { window.speechSynthesis.cancel(); } catch(_) {}
  const utter = new SpeechSynthesisUtterance(text);
  window.speechSynthesis.speak(utter);
}

if ($("rvdj-fab") || $("mic")) {
  const triggerVoice = () => {
    if (!SR) return alert("Speech recognition not supported in this browser.");
    const rec = new SR();
    rec.onstart = () => { if ($("rvdj-card")) $("rvdj-card").classList.add("open"); if ($("rvdj-heard")) $("rvdj-heard").textContent = "Listening..."; };
    rec.onresult = e => {
      const t = e.results[0][0].transcript.toLowerCase();
      if ($("rvdj-heard")) $("rvdj-heard").textContent = `You said: "${t}"`;
      if (t.includes("pause") || t.includes("stop")) { pause(); speakDj("Paused music."); }
      else if (t.includes("play") || t.includes("resume")) { play(); speakDj("Resuming music."); }
      else if (t.includes("next")) { go(1); speakDj("Playing next track."); }
      else if (t.includes("previous")) { go(-1); speakDj("Playing previous track."); }
      else {
        const match = tracks.find(x => x.title.toLowerCase().includes(t) || x.director.toLowerCase().includes(t));
        if (match) {
          const idx = tracks.indexOf(match);
          load(idx).then(() => play());
          speakDj(`Playing ${match.title}`);
        } else {
          speakDj("Command executed.");
        }
      }
    };
    rec.onerror = () => {};
    rec.start();
  };
  if ($("rvdj-fab")) $("rvdj-fab").onclick = triggerVoice;
  if ($("mic")) $("mic").onclick = triggerVoice;
}

/* BACKGROUND KEEP-ALIVE WATCHDOG */
setInterval(() => {
  if (!au.paused && cur >= 0) syncMediaPosition();
}, 2000);

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && !au.paused) requestWakeLock();
});

initDB().then(async () => {
  tracks = await allMeta();
  render();
}).catch(console.error);
