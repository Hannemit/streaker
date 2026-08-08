/* ============================================================
   Streaker — cosmic streak tracker
   All state persists to localStorage. No backend, no accounts.
   ============================================================ */

const STORE_KEY = "streaker.v1";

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

/* ---------------- State ---------------- */
let state = load();

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* ignore */ }
  return { streaks: [] };
}
function save() {
  localStorage.setItem(STORE_KEY, JSON.stringify(state));
}
function uid() { return Math.random().toString(36).slice(2, 9); }

/* ---------------- Streak math ---------------- */

// A "required" day depends on cadence. For weekdays cadence, weekends don't
// break the streak and aren't required.
function isRequiredDay(cadence, date) {
  if (cadence === "weekdays") return !isWeekend(date);
  return true;
}

// Current streak: walk backwards from today, counting consecutive required
// days that are checked. Today not being done yet does NOT break the streak
// (you still have the rest of the day). Skipped non-required days are hops.
function currentStreak(streak) {
  const done = new Set(streak.history);
  let count = 0;
  let cursor = new Date();

  // If today is required but not done, start counting from yesterday so the
  // streak stays alive until the day actually ends.
  if (isRequiredDay(streak.cadence, cursor) && !done.has(dayKey(cursor))) {
    cursor = addDays(cursor, -1);
  }

  // Safety bound: don't loop more than ~5 years.
  for (let i = 0; i < 2000; i++) {
    const key = dayKey(cursor);
    if (!isRequiredDay(streak.cadence, cursor)) {
      // Non-required day: hop over it (count it if done, ignore if not).
      if (done.has(key)) count++;
      cursor = addDays(cursor, -1);
      continue;
    }
    if (done.has(key)) {
      count++;
      cursor = addDays(cursor, -1);
    } else {
      break;
    }
  }
  return count;
}

// Longest streak ever, scanning all history chronologically.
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
      if (done.has(key)) run++;      // bonus day keeps run alive
      cursor = addDays(cursor, 1);
      continue;
    }
    if (done.has(key)) { run++; best = Math.max(best, run); }
    else { run = 0; }
    cursor = addDays(cursor, 1);
  }
  return Math.max(best, run);
}

function rankFor(days) {
  let r = RANKS[0];
  for (const rank of RANKS) if (days >= rank.at) r = rank;
  return r;
}
function nextRank(days) {
  for (const rank of RANKS) if (rank.at > days) return rank;
  return null;
}

/* ---------------- Rendering ---------------- */
const el = (id) => document.getElementById(id);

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
  // Show a trailing window of days, oldest -> newest, so grid columns read
  // left (past) to right (now), rows = weekday.
  const done = new Set(streak.history);
  const cells = [];
  const start = addDays(new Date(), -(days - 1));
  // pad to start on a Sunday for tidy columns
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

  if (!state.streaks.length) {
    grid.innerHTML = "";
    empty.hidden = false;
    return;
  }
  empty.hidden = true;

  grid.innerHTML = state.streaks.map((k) => {
    const cur = currentStreak(k);
    const best = k.longest || 0;
    const rank = rankFor(cur);
    const next = nextRank(cur);
    const doneToday = k.history.includes(todayKey());

    let progHTML = "";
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
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ---------------- Actions ---------------- */

function toggleCheckin(id) {
  const k = state.streaks.find((s) => s.id === id);
  if (!k) return;
  const key = todayKey();
  const idx = k.history.indexOf(key);
  const wasDone = idx !== -1;

  if (wasDone) {
    k.history.splice(idx, 1);
  } else {
    k.history.push(key);
  }

  // Recompute longest whenever history changes.
  const prevLongest = k.longest || 0;
  k.longest = Math.max(prevLongest, longestStreak(k));
  save();
  render();

  if (!wasDone) {
    const cur = currentStreak(k);
    // Celebrate on new rank thresholds or personal bests.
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
}

/* ---------------- Modal (add/edit) ---------------- */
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
  const cadence = el("cadenceInput").value;

  if (editingId) {
    const k = state.streaks.find((s) => s.id === editingId);
    Object.assign(k, { name, cadence, emoji: pick.emoji, color: pick.color });
    k.longest = Math.max(k.longest || 0, longestStreak(k));
  } else {
    state.streaks.push({
      id: uid(), name, cadence,
      emoji: pick.emoji, color: pick.color,
      history: [], longest: 0,
      created: todayKey(),
    });
  }
  save();
  render();
  closeModal();
}

function deleteStreak() {
  if (!editingId) return;
  const k = state.streaks.find((s) => s.id === editingId);
  if (!confirm(`Delete “${k.name}”? This can't be undone.`)) return;
  state.streaks = state.streaks.filter((s) => s.id !== editingId);
  save();
  render();
  closeModal();
}

/* ---------------- Data import/export ---------------- */
function openData() {
  el("exportArea").value = JSON.stringify(state);
  el("dataModal").hidden = false;
}
async function importData() {
  const text = prompt("Paste your exported Streaker data:");
  if (!text) return;
  try {
    const parsed = JSON.parse(text);
    if (!parsed || !Array.isArray(parsed.streaks)) throw new Error("bad");
    state = parsed;
    save();
    render();
    el("dataModal").hidden = true;
    toast("🛸 Galaxy restored");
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

  // Rocket
  const rocket = document.createElement("div");
  rocket.className = "rocket-launch";
  rocket.textContent = "🚀";
  layer.appendChild(rocket);

  // Confetti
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

/* ---------------- Event wiring ---------------- */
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

// Emoji / color pickers (delegated)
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

// Card actions (delegated)
el("streakGrid").addEventListener("click", (e) => {
  const check = e.target.closest("[data-check]");
  const edit = e.target.closest("[data-edit]");
  if (check) toggleCheckin(check.dataset.check);
  if (edit) openModal(state.streaks.find((s) => s.id === edit.dataset.edit));
});

// Close modals on backdrop click / escape
[el("modal"), el("dataModal")].forEach((m) => {
  m.addEventListener("click", (e) => { if (e.target === m) m.hidden = true; });
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { el("modal").hidden = true; el("dataModal").hidden = true; }
});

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

    // occasional shooting star
    if (!shooting && --shootTimer <= 0) {
      shootTimer = 260 + Math.random() * 500;
      shooting = { x: Math.random() * w * 0.6, y: Math.random() * h * 0.4, len: 0, life: 0 };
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

/* ---------------- Rollover: refresh at midnight ---------------- */
(function midnightWatch() {
  let last = todayKey();
  setInterval(() => {
    if (todayKey() !== last) { last = todayKey(); render(); }
  }, 30000);
})();

render();
