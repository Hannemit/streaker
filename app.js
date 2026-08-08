/* ============================================================
   Streaker — cosmic streak tracker (cloud-synced)

   Auth + storage are handled by Supabase. Each user only ever
   sees their own rows (enforced by Row Level Security, see
   schema.sql). Fill in config.js to connect.
   ============================================================ */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

const LEGACY_KEY = "streaker.v1"; // pre-sync local data, offered for import

const EMOJIS = ["🚀","🎹","📵","🏃","📚","🧘","💧","🥗","💪","😴","✍️","🎨",
                "🧹","💰","🌱","☀️","🦷","🧠","🎸","📷","🐶","🌍","⭐","🔥"];

const COLORS = ["#7c5cff","#37e0ff","#4ef0a3","#ffd76a","#ff8a5c","#ff5d94","#a17bff","#5cff9d"];

/* Cosmic ranks unlocked as a streak grows. */
const RANKS = [
  { at: 0,   name: "Stardust",       icon: "✨" },
  { at: 3,   name: "Ignition",       icon: "🔥" },
  { at: 7,   name: "Liftoff",        icon: "🚀" },
  { at: 14,  name: "Low Orbit",      icon: "🛰️" },
  { at: 30,  name: "Lunar",          icon: "🌙" },
  { at: 60,  name: "Interplanetary", icon: "🪐" },
  { at: 100, name: "Deep Space",     icon: "🌌" },
  { at: 200, name: "Star Voyager",   icon: "⭐" },
  { at: 365, name: "Galactic Legend",icon: "🌠" },
];

/* ---------------- Date helpers (local day keys) ---------------- */
const dayKey = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
const todayKey = () => dayKey(new Date());
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const isWeekend = (d) => { const g = new Date(d).getDay(); return g === 0 || g === 6; };

/* ---------------- App state ---------------- */
let state = { streaks: [] };
let supabase = null;
let user = null;
let loadedForUser = null;

const el = (id) => document.getElementById(id);
const configured = () =>
  SUPABASE_URL && SUPABASE_ANON_KEY &&
  !SUPABASE_URL.includes("YOUR-") && !SUPABASE_ANON_KEY.includes("YOUR-");

/* ---------------- Streak math ---------------- */
function isRequiredDay(cadence, date) {
  if (cadence === "weekdays") return !isWeekend(date);
  return true;
}

// Current streak: walk backwards from today over required days. Today not yet
// done does NOT break it (the day isn't over).
function currentStreak(streak) {
  const done = new Set(streak.history);
  let count = 0;
  let cursor = new Date();
  if (isRequiredDay(streak.cadence, cursor) && !done.has(dayKey(cursor))) {
    cursor = addDays(cursor, -1);
  }
  for (let i = 0; i < 2000; i++) {
    const key = dayKey(cursor);
    if (!isRequiredDay(streak.cadence, cursor)) {
      if (done.has(key)) count++;
      cursor = addDays(cursor, -1);
      continue;
    }
    if (done.has(key)) { count++; cursor = addDays(cursor, -1); }
    else break;
  }
  return count;
}

function longestStreak(streak) {
  if (!streak.history.length) return 0;
  const done = new Set(streak.history);
  const sorted = [...streak.history].sort();
  let best = 0, run = 0;
  let cursor = new Date(sorted[0]);
  const end = new Date(sorted[sorted.length - 1]);
  while (cursor <= end) {
    const key = dayKey(cursor);
    if (!isRequiredDay(streak.cadence, cursor)) {
      if (done.has(key)) run++;
      cursor = addDays(cursor, 1);
      continue;
    }
    if (done.has(key)) { run++; best = Math.max(best, run); }
    else run = 0;
    cursor = addDays(cursor, 1);
  }
  return Math.max(best, run);
}

function rankFor(days) { let r = RANKS[0]; for (const x of RANKS) if (days >= x.at) r = x; return r; }
function nextRank(days) { for (const x of RANKS) if (x.at > days) return x; return null; }

/* ============================================================
   Boot + auth
   ============================================================ */
init();

async function init() {
  if (!configured()) {
    el("configNotice").hidden = false;
    return;
  }
  supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });

  wireEvents();

  supabase.auth.onAuthStateChange((_event, session) => {
    // Clean the magic-link tokens out of the URL bar after sign-in.
    if (session && location.hash.includes("access_token")) {
      history.replaceState(null, "", location.pathname + location.search);
    }
    applySession(session);
  });

  const { data } = await supabase.auth.getSession();
  applySession(data.session);
}

async function applySession(session) {
  user = session?.user ?? null;

  if (!user) {
    loadedForUser = null;
    state.streaks = [];
    showLoggedOut();
    return;
  }

  showLoggedIn();
  if (loadedForUser !== user.id) {
    loadedForUser = user.id;
    await loadStreaks();
    await maybeMigrateLegacy();
  }
}

function showLoggedOut() {
  el("authScreen").hidden = false;
  el("appMain").hidden = true;
  el("appActions").hidden = true;
}
function showLoggedIn() {
  el("authScreen").hidden = true;
  el("appMain").hidden = false;
  el("appActions").hidden = false;
  el("userChip").textContent = user.email || "signed in";
}

/* ---------------- Auth actions (email + password) ---------------- */
function showAuthMsg(kind, text) {
  const msg = el("authMsg");
  msg.hidden = false;
  msg.className = "auth-msg " + kind;
  msg.textContent = text;
}
function setAuthBusy(busy) {
  el("loginBtn").disabled = busy;
  el("signupBtn").disabled = busy;
}

async function handleAuth(mode) {
  const email = el("emailInput").value.trim();
  const password = el("passwordInput").value;
  if (!email || !password) return;
  if (password.length < 6) { showAuthMsg("err", "⚠️ Password must be at least 6 characters."); return; }

  setAuthBusy(true);
  el(mode === "signup" ? "signupBtn" : "loginBtn").textContent =
    mode === "signup" ? "Creating…" : "Logging in…";

  let error;
  if (mode === "signup") {
    const { data, error: e } = await supabase.auth.signUp({ email, password });
    error = e;
    // If the project still requires email confirmation, no session is returned.
    if (!error && !data.session) {
      showAuthMsg("ok", "Account created — check your email to confirm, then log in. (Tip: disable 'Confirm email' in Supabase to skip this.)");
      setAuthBusy(false);
      el("signupBtn").textContent = "Create account";
      return;
    }
  } else {
    const { error: e } = await supabase.auth.signInWithPassword({ email, password });
    error = e;
  }

  setAuthBusy(false);
  el("loginBtn").textContent = "Log in";
  el("signupBtn").textContent = "Create account";
  if (error) showAuthMsg("err", "⚠️ " + error.message);
  // On success, onAuthStateChange swaps in the app.
}

function loginSubmit(e) { e.preventDefault(); handleAuth("login"); }

async function logout() {
  if (!confirm("Sign out of Streaker?\n\nYour streaks are safely saved to your account — they'll be right here when you sign back in with your email.")) return;
  await supabase.auth.signOut();
  toast("Signed out 👋");
}

/* ============================================================
   Data layer (Supabase)
   ============================================================ */
async function loadStreaks() {
  const { data, error } = await supabase
    .from("streaks")
    .select("*")
    .order("sort", { ascending: true });
  if (error) { toast("⚠️ Couldn't load your streaks"); return; }
  state.streaks = (data || []).map((r) => ({ ...r, history: r.history || [] }));
  render();
}

// Optimistically apply a local change, render, then persist. On failure,
// reload from the server so the UI reflects the true state.
async function persist(promise, failMsg) {
  const { error } = await promise;
  if (error) {
    console.error(error);
    toast("⚠️ " + (failMsg || "Sync failed") + " — reloading");
    await loadStreaks();
  }
}

/* ---------------- Actions ---------------- */
async function toggleCheckin(id) {
  const k = state.streaks.find((s) => s.id === id);
  if (!k) return;
  const key = todayKey();
  const idx = k.history.indexOf(key);
  const wasDone = idx !== -1;

  if (wasDone) k.history.splice(idx, 1);
  else k.history.push(key);

  k.longest = Math.max(k.longest || 0, longestStreak(k));
  render();

  if (!wasDone) {
    const cur = currentStreak(k);
    const justRanked = RANKS.some((r) => r.at === cur && r.at > 0);
    if (justRanked) {
      const r = rankFor(cur);
      celebrate(`${r.icon} ${r.name} unlocked — ${cur} day streak!`, k.color);
    } else if (cur > 0 && cur === k.longest && cur >= 3) {
      celebrate(`🏆 New personal best: ${cur} days!`, k.color);
    } else {
      toast(`✨ ${cur} day streak on “${k.name}”`);
    }
  } else {
    toast("Removed today's check-in");
  }

  await persist(
    supabase.from("streaks")
      .update({ history: k.history, longest: k.longest, updated_at: new Date().toISOString() })
      .eq("id", id),
    "Couldn't save check-in"
  );
}

async function createStreak(fields) {
  const row = {
    id: crypto.randomUUID(),
    user_id: user.id,
    name: fields.name,
    cadence: fields.cadence,
    emoji: fields.emoji,
    color: fields.color,
    history: [],
    longest: 0,
    created: todayKey(),
    sort: Date.now(),
  };
  state.streaks.push(row);
  render();
  await persist(supabase.from("streaks").insert(row), "Couldn't create streak");
}

async function updateStreak(id, fields) {
  const k = state.streaks.find((s) => s.id === id);
  if (!k) return;
  Object.assign(k, fields);
  render();
  await persist(
    supabase.from("streaks").update({
      name: fields.name, cadence: fields.cadence, emoji: fields.emoji, color: fields.color,
      updated_at: new Date().toISOString(),
    }).eq("id", id),
    "Couldn't save changes"
  );
}

async function removeStreak(id) {
  state.streaks = state.streaks.filter((s) => s.id !== id);
  render();
  await persist(supabase.from("streaks").delete().eq("id", id), "Couldn't delete streak");
}

/* ---------------- Legacy import (one-time) ---------------- */
async function maybeMigrateLegacy() {
  if (state.streaks.length) return; // only when the cloud account is empty
  let legacy;
  try { legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) || "null"); } catch { legacy = null; }
  if (!legacy || !Array.isArray(legacy.streaks) || !legacy.streaks.length) return;

  if (!confirm(`Found ${legacy.streaks.length} streak(s) saved on this device from before sync. Upload them to your account?`)) return;

  const rows = legacy.streaks.map((k, i) => ({
    id: crypto.randomUUID(),
    user_id: user.id,
    name: k.name || "Untitled",
    cadence: k.cadence === "weekdays" ? "weekdays" : "daily",
    emoji: k.emoji || "⭐",
    color: k.color || COLORS[0],
    history: Array.isArray(k.history) ? k.history : [],
    longest: k.longest || 0,
    created: k.created || todayKey(),
    sort: Date.now() + i,
  }));
  const { error } = await supabase.from("streaks").insert(rows);
  if (error) { toast("⚠️ Import failed"); return; }
  localStorage.removeItem(LEGACY_KEY);
  toast("🛸 Streaks imported to your account");
  await loadStreaks();
}

/* ============================================================
   Rendering
   ============================================================ */
function render() {
  renderOverview();
  renderStreaks();
}

function renderOverview() {
  const wrap = el("overview");
  const streaks = state.streaks;
  if (!streaks.length) { wrap.innerHTML = ""; return; }

  const totalCheckins = streaks.reduce((s, k) => s + k.history.length, 0);
  const activeToday = streaks.filter((k) => k.history.includes(todayKey())).length;
  const bestCurrent = Math.max(0, ...streaks.map(currentStreak));
  const bestEver = Math.max(0, ...streaks.map((k) => k.longest || 0));

  const stats = [
    { ico: "🛰️", val: streaks.length, label: "Active streaks" },
    { ico: "✅", val: `${activeToday}/${streaks.length}`, label: "Done today" },
    { ico: "🔥", val: bestCurrent, label: "Longest live streak" },
    { ico: "🏆", val: bestEver, label: "All-time best" },
    { ico: "⭐", val: totalCheckins, label: "Total check-ins" },
  ];

  wrap.innerHTML = stats.map((s) => `
    <div class="stat">
      <span class="stat-ico">${s.ico}</span>
      <div class="stat-val">${s.val}</div>
      <div class="stat-label">${s.label}</div>
    </div>`).join("");
}

function heatmapHTML(streak, days = 91) {
  const done = new Set(streak.history);
  const cells = [];
  const start = addDays(new Date(), -(days - 1));
  const pad = new Date(start).getDay();
  for (let i = 0; i < pad; i++) cells.push('<div class="hm-cell" style="visibility:hidden"></div>');
  for (let i = 0; i < days; i++) {
    const d = addDays(start, i);
    const key = dayKey(d);
    const cls = ["hm-cell"];
    if (done.has(key)) cls.push("on");
    if (key === todayKey()) cls.push("today");
    cells.push(`<div class="${cls.join(" ")}" title="${key}"></div>`);
  }
  return cells.join("");
}

function renderStreaks() {
  const grid = el("streakGrid");
  const empty = el("emptyState");
  if (!state.streaks.length) { grid.innerHTML = ""; empty.hidden = false; return; }
  empty.hidden = true;

  grid.innerHTML = state.streaks.map((k) => {
    const cur = currentStreak(k);
    const best = k.longest || 0;
    const rank = rankFor(cur);
    const next = nextRank(cur);
    const doneToday = k.history.includes(todayKey());

    let progHTML;
    if (next) {
      const prev = rank.at;
      const pct = Math.max(4, Math.round(((cur - prev) / (next.at - prev)) * 100));
      progHTML = `
        <div class="progress"><span style="width:${pct}%"></span></div>
        <div class="progress-label">
          <span>${rank.icon} ${rank.name}</span>
          <span>${next.at - cur} days → ${next.icon} ${next.name}</span>
        </div>`;
    } else {
      progHTML = `
        <div class="progress"><span style="width:100%"></span></div>
        <div class="progress-label"><span>${rank.icon} ${rank.name}</span><span>Max rank reached 🌠</span></div>`;
    }

    return `
    <article class="card" style="--c:${k.color}" data-id="${k.id}">
      <div class="card-top">
        <div class="card-emoji">${k.emoji}</div>
        <div class="card-head">
          <div class="card-name" title="${escapeHtml(k.name)}">${escapeHtml(k.name)}</div>
          <div class="card-rank">${rank.icon} ${rank.name}${k.cadence === "weekdays" ? " · weekdays" : ""}</div>
        </div>
        <button class="icon-btn card-menu" data-edit="${k.id}" aria-label="Edit">⚙️</button>
      </div>

      <div class="card-flame">
        <div class="card-count">${cur}<small>day${cur === 1 ? "" : "s"}</small></div>
        <div class="card-best">best<b>${best} 🏆</b></div>
      </div>

      ${progHTML}

      <div class="heatmap">${heatmapHTML(k)}</div>

      <button class="checkin ${doneToday ? "done" : ""}" data-check="${k.id}">
        ${doneToday ? "✓ Logged today — nice orbit" : "＋ Check in for today"}
      </button>
    </article>`;
  }).join("");
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ============================================================
   Modal (add/edit)
   ============================================================ */
let editingId = null;
let pick = { emoji: EMOJIS[0], color: COLORS[0] };

function openModal(streak) {
  editingId = streak ? streak.id : null;
  el("modalTitle").textContent = streak ? "Edit Streak" : "New Streak";
  el("nameInput").value = streak ? streak.name : "";
  el("cadenceInput").value = streak ? streak.cadence : "daily";
  pick.emoji = streak ? streak.emoji : EMOJIS[0];
  pick.color = streak ? streak.color : COLORS[Math.floor(Math.random() * COLORS.length)];
  el("deleteBtn").hidden = !streak;

  el("emojiPicker").innerHTML = EMOJIS.map((e) =>
    `<button type="button" class="${e === pick.emoji ? "sel" : ""}" data-emoji="${e}">${e}</button>`).join("");
  el("colorPicker").innerHTML = COLORS.map((c) =>
    `<button type="button" class="${c === pick.color ? "sel" : ""}" data-color="${c}" style="background:${c}"></button>`).join("");

  el("modal").hidden = false;
  setTimeout(() => el("nameInput").focus(), 50);
}
function closeModal() { el("modal").hidden = true; editingId = null; }

function submitStreak(e) {
  e.preventDefault();
  const name = el("nameInput").value.trim();
  if (!name) return;
  const fields = { name, cadence: el("cadenceInput").value, emoji: pick.emoji, color: pick.color };
  if (editingId) updateStreak(editingId, fields);
  else createStreak(fields);
  closeModal();
}

function deleteStreak() {
  if (!editingId) return;
  const k = state.streaks.find((s) => s.id === editingId);
  if (!confirm(`Delete “${k.name}”? This can't be undone.`)) return;
  removeStreak(editingId);
  closeModal();
}

/* ---------------- Data import/export ---------------- */
function openData() {
  el("exportArea").value = JSON.stringify({ streaks: state.streaks });
  el("dataModal").hidden = false;
}
async function importData() {
  const text = prompt("Paste exported Streaker data to add those streaks to your account:");
  if (!text) return;
  try {
    const parsed = JSON.parse(text);
    if (!parsed || !Array.isArray(parsed.streaks)) throw new Error("bad");
    const rows = parsed.streaks.map((k, i) => ({
      id: crypto.randomUUID(), user_id: user.id,
      name: k.name || "Untitled",
      cadence: k.cadence === "weekdays" ? "weekdays" : "daily",
      emoji: k.emoji || "⭐", color: k.color || COLORS[0],
      history: Array.isArray(k.history) ? k.history : [],
      longest: k.longest || 0, created: k.created || todayKey(), sort: Date.now() + i,
    }));
    const { error } = await supabase.from("streaks").insert(rows);
    if (error) throw error;
    el("dataModal").hidden = true;
    toast("🛸 Streaks imported");
    await loadStreaks();
  } catch (e) {
    toast("⚠️ Couldn't read that data");
  }
}

/* ---------------- Toast + celebration ---------------- */
let toastTimer;
function toast(msg) {
  const t = el("toast");
  t.textContent = msg;
  t.hidden = false;
  requestAnimationFrame(() => t.classList.add("show"));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.classList.remove("show");
    setTimeout(() => (t.hidden = true), 300);
  }, 2600);
}

function celebrate(msg, color) {
  toast(msg);
  const layer = el("celebrate");
  layer.hidden = false;
  layer.innerHTML = "";
  const rocket = document.createElement("div");
  rocket.className = "rocket-launch";
  rocket.textContent = "🚀";
  layer.appendChild(rocket);
  const colors = [color, "#ffd76a", "#37e0ff", "#4ef0a3", "#ff5d94", "white"];
  for (let i = 0; i < 80; i++) {
    const c = document.createElement("div");
    c.className = "confetti";
    c.style.left = Math.random() * 100 + "vw";
    c.style.background = colors[i % colors.length];
    c.style.animationDuration = 1.6 + Math.random() * 1.6 + "s";
    c.style.animationDelay = Math.random() * 0.4 + "s";
    c.style.borderRadius = Math.random() > 0.5 ? "50%" : "2px";
    layer.appendChild(c);
  }
  setTimeout(() => { layer.hidden = true; layer.innerHTML = ""; }, 3400);
}

/* ============================================================
   Event wiring
   ============================================================ */
function wireEvents() {
  el("authForm").addEventListener("submit", loginSubmit);
  el("signupBtn").addEventListener("click", () => handleAuth("signup"));
  el("logoutBtn").addEventListener("click", logout);

  el("addBtn").addEventListener("click", () => openModal(null));
  el("closeModal").addEventListener("click", closeModal);
  el("cancelBtn").addEventListener("click", closeModal);
  el("deleteBtn").addEventListener("click", deleteStreak);
  el("streakForm").addEventListener("submit", submitStreak);
  el("dataBtn").addEventListener("click", openData);
  el("closeData").addEventListener("click", () => (el("dataModal").hidden = true));
  el("importBtn").addEventListener("click", importData);
  el("copyExport").addEventListener("click", () => {
    el("exportArea").select();
    navigator.clipboard?.writeText(el("exportArea").value);
    toast("Copied to clipboard");
  });

  el("emojiPicker").addEventListener("click", (e) => {
    const b = e.target.closest("[data-emoji]"); if (!b) return;
    pick.emoji = b.dataset.emoji;
    [...el("emojiPicker").children].forEach((c) => c.classList.toggle("sel", c === b));
  });
  el("colorPicker").addEventListener("click", (e) => {
    const b = e.target.closest("[data-color]"); if (!b) return;
    pick.color = b.dataset.color;
    [...el("colorPicker").children].forEach((c) => c.classList.toggle("sel", c === b));
  });

  el("streakGrid").addEventListener("click", (e) => {
    const check = e.target.closest("[data-check]");
    const edit = e.target.closest("[data-edit]");
    if (check) toggleCheckin(check.dataset.check);
    if (edit) openModal(state.streaks.find((s) => s.id === edit.dataset.edit));
  });

  [el("modal"), el("dataModal")].forEach((m) => {
    m.addEventListener("click", (e) => { if (e.target === m) m.hidden = true; });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { el("modal").hidden = true; el("dataModal").hidden = true; }
  });
}

/* ---------------- Starfield canvas ---------------- */
(function starfield() {
  const canvas = el("starfield");
  const ctx = canvas.getContext("2d");
  let stars = [], shootTimer = 0, shooting = null, w, h, dpr;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.width = innerWidth * dpr;
    h = canvas.height = innerHeight * dpr;
    canvas.style.width = innerWidth + "px";
    canvas.style.height = innerHeight + "px";
    const count = Math.round((innerWidth * innerHeight) / 6000);
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      r: (Math.random() * 1.3 + 0.3) * dpr,
      base: Math.random() * 0.5 + 0.3,
      tw: Math.random() * Math.PI * 2,
      sp: Math.random() * 0.02 + 0.004,
    }));
  }
  function frame() {
    ctx.clearRect(0, 0, w, h);
    for (const s of stars) {
      s.tw += s.sp;
      const a = s.base + Math.sin(s.tw) * 0.35;
      ctx.globalAlpha = Math.max(0, a);
      ctx.fillStyle = "#dfe6ff";
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (!shooting && --shootTimer <= 0) {
      shootTimer = 260 + Math.random() * 500;
      shooting = { x: Math.random() * w * 0.6, y: Math.random() * h * 0.4, life: 0 };
    }
    if (shooting) {
      shooting.life++;
      shooting.x += 9 * dpr; shooting.y += 4 * dpr;
      const g = ctx.createLinearGradient(shooting.x, shooting.y, shooting.x - 120 * dpr, shooting.y - 55 * dpr);
      g.addColorStop(0, "rgba(255,255,255,0.9)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.strokeStyle = g; ctx.lineWidth = 2 * dpr;
      ctx.beginPath();
      ctx.moveTo(shooting.x, shooting.y);
      ctx.lineTo(shooting.x - 120 * dpr, shooting.y - 55 * dpr);
      ctx.stroke();
      if (shooting.life > 40) shooting = null;
    }
    requestAnimationFrame(frame);
  }
  addEventListener("resize", resize);
  resize();
  frame();
})();

/* ---------------- Refresh at midnight ---------------- */
(function midnightWatch() {
  let last = todayKey();
  setInterval(() => {
    if (todayKey() !== last) { last = todayKey(); if (user) render(); }
  }, 30000);
})();
