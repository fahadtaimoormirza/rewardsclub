/* =========================================================
   REWARDSClub — shared scripts
   ========================================================= */

/* ---------- admin password (change me) ---------- */
const ADMIN_PASSWORD = "admin123";

/* =========================================================
   RC — data layer (localStorage-backed)
   ========================================================= */
const RC = {
  PLAN_NAMES: ["None", "Starter (PKR 100 · 10%)", "Growth (PKR 500 · 20%)", "Pro (PKR 1,000 · 25%)", "Premium (PKR 2,000+ · 30%)"],
  PLAN_RATES: [0, 10, 20, 25, 30],
  MONTHS: ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],

  defaultDash() {
    return {
      kpi: { spendTotal: 0, commTotal: 0, referrals: 0 },
      planIndex: 0,
      spendings: [0, 0, 0, 0, 0, 0, 0],
      commission: [0, 0, 0, 0, 0, 0, 0],
      email: "",
      name: "",
    };
  },

  currentUser() {
    try { return JSON.parse(localStorage.getItem("rc_user") || "null"); }
    catch (e) { return null; }
  },

  userStore() {
    try { return JSON.parse(localStorage.getItem("rc_users") || "{}"); }
    catch (e) { return {}; }
  },

  saveUserStore(db) { localStorage.setItem("rc_users", JSON.stringify(db)); },

  /* Ensure the current user has a dashboard record */
  ensureDash() {
    const u = this.currentUser();
    if (!u || !u.email) return null;
    const db = this.userStore();
    if (!db[u.email]) {
      const d = this.defaultDash();
      d.email = u.email;
      d.name = u.name;
      db[u.email] = d;
      this.saveUserStore(db);
    }
    return db[u.email];
  },

  loadDash(email) {
    const db = this.userStore();
    if (!db[email]) {
      const d = this.defaultDash();
      d.email = email;
      db[email] = d;
      this.saveUserStore(db);
    }
    return db[email];
  },

  saveDash(email, dash) {
    const db = this.userStore();
    db[email] = dash;
    this.saveUserStore(db);
  },

  allUsers() {
    return Object.values(this.userStore()).map((u) => ({
      email: u.email, name: u.name || u.email, ...u,
    }));
  },

  parseSeries(text) {
    let vals = String(text).split(",").map((x) => parseFloat(x.trim())).filter((x) => !isNaN(x));
    vals = vals.slice(0, 7);
    while (vals.length < 7) vals.push(0);
    return vals;
  },

  /* Generic canvas chart: bars = spendings (PKR), line = commission (%) */
  drawChart(canvas, spendings, commission, opts) {
    opts = opts || {};
    const ctx = canvas.getContext("2d");
    const labels = this.MONTHS;
    const dpr = window.devicePixelRatio || 1;
    const cssW = canvas.clientWidth || 700;
    const cssH = canvas.clientHeight || 340;
    canvas.width = cssW * dpr;
    canvas.height = cssH * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    const padL = 50, padR = 44, padT = 22, padB = 38;
    const w = cssW - padL - padR, h = cssH - padT - padB;
    const maxS = Math.max(...spendings, 1) * 1.15;
    const maxC = Math.max(...commission, 30);

    const X = (i) => padL + (w / labels.length) * (i + 0.5);
    const YS = (v) => padT + h - (v / maxS) * h;
    const YC = (v) => padT + h - (v / maxC) * h;

    // grid + axes
    ctx.font = "600 11px Inter, sans-serif";
    for (let i = 0; i <= 4; i++) {
      const sv = (maxS / 4) * i, cv = (maxC / 4) * i, y = YS(sv);
      ctx.strokeStyle = "rgba(231,224,207,.9)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + w, y); ctx.stroke();
      ctx.fillStyle = "#6C6B5F"; ctx.textAlign = "right";
      ctx.fillText(this.humanMoney(sv), padL - 8, y + 4);
      ctx.fillStyle = "#256E45"; ctx.textAlign = "left";
      ctx.fillText(Math.round(cv) + "%", padL + w + 8, y + 4);
    }

    // bars
    const barW = Math.min(44, (w / labels.length) * 0.5);
    labels.forEach((lb, i) => {
      const x = X(i) - barW / 2, y = YS(spendings[i]);
      const bh = Math.max(padT + h - y, 0);
      const grad = ctx.createLinearGradient(0, y, 0, y + bh);
      grad.addColorStop(0, "#3AA46E");
      grad.addColorStop(1, "#256E45");
      ctx.fillStyle = grad;
      this.roundRect(ctx, x, y, barW, bh, 7);
      ctx.fill();
      ctx.fillStyle = "#6C6B5F";
      ctx.textAlign = "center";
      ctx.fillText(lb, X(i), cssH - 14);
    });

    // line
    ctx.strokeStyle = "#C79A45";
    ctx.lineWidth = 3;
    ctx.lineJoin = "round";
    ctx.beginPath();
    commission.forEach((v, i) => {
      const px = X(i), py = YC(v);
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    });
    ctx.stroke();

    // points + labels
    commission.forEach((v, i) => {
      const px = X(i), py = YC(v);
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath(); ctx.arc(px, py, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#C79A45";
      ctx.beginPath(); ctx.arc(px, py, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#8a6a2f";
      ctx.font = "700 11px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(Math.round(v) + "%", px, py - 10);
      ctx.font = "600 11px Inter, sans-serif";
    });
  },

  humanMoney(v) {
    if (v >= 1000000) return (v / 1000000).toFixed(1) + "M";
    if (v >= 1000) return Math.round(v / 1000) + "k";
    return String(Math.round(v));
  },

  roundRect(c, x, y, wdt, hgt, r) {
    r = Math.min(r, wdt / 2, Math.max(hgt / 2, 0));
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + wdt, y, x + wdt, y + hgt, r);
    c.arcTo(x + wdt, y + hgt, x, y + hgt, 0);
    c.arcTo(x, y + hgt, x, y, 0);
    c.arcTo(x, y, x + wdt, y, r);
    c.closePath();
  },
};

/* ---------- scroll reveal ---------- */
(function () {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    });
  }, { threshold: 0.12 });
  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
})();

/* ---------- copy to clipboard ---------- */
document.addEventListener("click", (ev) => {
  const btn = ev.target.closest("[data-copy]");
  if (!btn) return;
  const text = btn.dataset.copy;
  const done = () => {
    const orig = btn.textContent;
    btn.textContent = "Copied ✓";
    setTimeout(() => (btn.textContent = orig), 1600);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(done);
  } else {
    const t = document.createElement("textarea");
    t.value = text; document.body.appendChild(t); t.select();
    document.execCommand("copy"); t.remove(); done();
  }
});

/* ---------- payment slip filename display ---------- */
document.addEventListener("change", (ev) => {
  const input = ev.target.closest("#slip-file");
  if (!input) return;
  const box = document.getElementById("slip-name");
  if (box) box.textContent = input.files && input.files[0] ? input.files[0].name : "No file chosen";
});

/* ---------- per-user dashboard rendering ---------- */
document.addEventListener("DOMContentLoaded", () => {
  const dash = RC.ensureDash();
  if (!dash) return; // not signed in / no account

  // KPIs
  const kpiText = {
    "spend-total": "PKR " + (dash.kpi.spendTotal || 0).toLocaleString("en-PK"),
    "comm-total": "PKR " + (dash.kpi.commTotal || 0).toLocaleString("en-PK"),
    "referrals": String(dash.kpi.referrals || 0),
    "rate-val": RC.PLAN_RATES[dash.planIndex] + "%",
  };
  Object.keys(kpiText).forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = kpiText[id];
  });
  const rateHint = document.getElementById("rate-hint");
  if (rateHint) rateHint.textContent = dash.planIndex === 0
    ? "Add a plan to unlock your rate"
    : RC.PLAN_NAMES[dash.planIndex].split(" (")[0] + " plan active";

  // greeting + plan badge
  const who = document.getElementById("dash-name");
  if (who && dash.name) who.textContent = dash.name;
  const badge = document.getElementById("plan-badge");
  if (badge) {
    badge.textContent = dash.planIndex === 0 ? "No active plan" : RC.PLAN_NAMES[dash.planIndex];
    badge.style.background = dash.planIndex === 0 ? "" : "var(--seagreen)";
    badge.style.color = dash.planIndex === 0 ? "" : "#fff";
  }

  // show plans section only when there is no plan yet
  const noPlan = document.getElementById("no-plan");
  if (noPlan) noPlan.style.display = dash.planIndex === 0 ? "block" : "none";

  // chart
  const canvas = document.getElementById("perf-chart");
  if (canvas) RC.drawChart(canvas, dash.spendings, dash.commission);
});
window.addEventListener("resize", () => {
  const canvas = document.getElementById("perf-chart");
  if (!canvas || !canvas.clientWidth) return;
  const dash = RC.ensureDash();
  if (dash) RC.drawChart(canvas, dash.spendings, dash.commission);
});

/* ---------- buy button (checkout) ---------- */
document.addEventListener("click", (ev) => {
  if (!ev.target.closest("#btn-buy")) return;
  const plan = (document.getElementById("selected-plan") || {}).value || "Not selected";
  const pay = document.querySelector('input[name="paymethod"]:checked') ? "selected" : "none";
  const slip = (document.getElementById("slip-file") && document.getElementById("slip-file").files.length > 0);
  alert(
    "Order placed!\n\n" +
    "Plan: " + plan + "\n" +
    "Payment method: " + (pay === "selected" ? "JazzCash / Easypaisa" : "Please select one") + "\n" +
    "Slip attached: " + (slip ? "Yes" : "No") + "\n\n" +
    "Our team will verify your payment and activate the plan shortly."
  );
});
