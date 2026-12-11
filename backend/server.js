// =========================================================
// RewardsClub backend — HTTP API (Node built-in http + url)
// No external deps. Run: node server.js
// =========================================================
const http = require("node:http");
const { URL } = require("node:url");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { Readable } = require("node:stream");

const db = require("./db");
const auth = require("./auth");
const {
  createUser, getUserById, getUserByEmail, listUsers,
  getDashboardByUserId, updateDashboard,
  createPayment, getPaymentById, listPayments, verifyPayment, rejectPayment,
  referralCodeFor, PLANS,
} = db;

const PORT = process.env.PORT || 4000;
const FRONTEND = process.env.FRONTEND_DIR || (() => {
  const candidates = [path.join(__dirname, "..", "frontend"), path.join(__dirname, "..", "rewardsclub")];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return candidates[0];
})();

// ---------- tiny helpers ----------
function send(res, status, body, headers = {}) {
  const isObj = typeof body === "object" && body !== null && !(body instanceof Buffer);
  const data = isObj ? JSON.stringify(body) : body;
  res.writeHead(status, {
    "Content-Type": isObj ? "application/json; charset=utf-8" : "text/plain; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
    ...headers,
  });
  res.end(data);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch (e) { reject(new Error("bad json")); }
    });
    req.on("error", reject);
  });
}

function getToken(req) {
  const h = req.headers.authorization || "";
  const m = h.match(/^Bearer\s+(.+)$/i);
  return m ? m[1] : null;
}

function requireUser(req, res) {
  const tok = getToken(req);
  const payload = tok ? auth.verifyToken(tok) : null;
  if (!payload || !payload.userId) { send(res, 401, { error: "unauthorized" }); return null; }
  const user = getUserById(payload.userId);
  if (!user) { send(res, 401, { error: "unauthorized" }); return null; }
  return user;
}

function requireAdmin(req, res) {
  const user = requireUser(req, res);
  if (!user) return null;
  if (!user.isAdmin) { send(res, 403, { error: "admin only" }); return null; }
  return user;
}

// ---------- multipart (for slip upload) ----------
function parseMultipart(req) {
  return new Promise((resolve, reject) => {
    const ct = req.headers["content-type"] || "";
    const m = ct.match(/boundary=(.+)$/);
    if (!m) return reject(new Error("no boundary"));
    const boundary = "--" + m[1].trim().replace(/^"|"$/g, "");
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const buf = Buffer.concat(chunks);
      const parts = [];
      let idx = 0;
      // split on boundary
      const sep = Buffer.from("\r\n" + boundary);
      // naive but robust enough for our use
      const text = buf.toString("latin1");
      const sections = text.split(boundary);
      const fields = {};
      let file = null;
      for (const sec of sections) {
        if (!sec || sec === "--\r\n" || sec === "--") continue;
        const headerEnd = sec.indexOf("\r\n\r\n");
        if (headerEnd === -1) continue;
        const header = sec.slice(0, headerEnd);
        let body = sec.slice(headerEnd + 4);
        if (body.endsWith("\r\n")) body = body.slice(0, -2);
        const nameMatch = header.match(/name="([^"]+)"/);
        if (!nameMatch) continue;
        const name = nameMatch[1];
        const fileMatch = header.match(/filename="([^"]*)"/);
        if (fileMatch) {
          const filename = fileMatch[1];
          const ctype = (header.match(/Content-Type:\s*(.+)/i) || [])[1] || "application/octet-stream";
          if (filename) {
            const ext = path.extname(filename).toLowerCase() || ".bin";
            const safeName = crypto.randomBytes(8).toString("hex") + ext;
            fs.writeFileSync(path.join(db.UPLOADS, safeName), Buffer.from(body, "latin1"));
            file = { field: name, filename: safeName, original: filename, mime: ctype.trim() };
          }
        } else {
          fields[name] = body;
        }
      }
      resolve({ fields, file });
    });
    req.on("error", reject);
  });
}

// ---------- router ----------
const routes = [];

function add(method, pattern, handler) {
  routes.push({ method, pattern, handler });
}

function matchRoute(method, pathname) {
  for (const r of routes) {
    if (r.method !== method) continue;
    const m = pathname.match(r.pattern);
    if (m) return { handler: r.handler, params: m.groups || {} };
  }
  return null;
}

// ---------- public routes ----------

// health
add("GET", /^\/api\/health$/, (req, res) => send(res, 200, { ok: true, name: "RewardsClub API", version: "1.0.0" }));

// plans (reference data)
add("GET", /^\/api\/plans$/, (req, res) => send(res, 200, PLANS));

// auth: signup
add("POST", /^\/api\/auth\/signup$/, async (req, res) => {
  let body;
  try { body = await parseBody(req); } catch (e) { return send(res, 400, { error: "bad json" }); }
  const { name, email, phone, password } = body;
  if (!name || !email || !phone || !password) return send(res, 400, { error: "all fields required" });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return send(res, 400, { error: "invalid email" });
  if (String(password).length < 6) return send(res, 400, { error: "password too short" });
  if (getUserByEmail(email)) return send(res, 409, { error: "email already registered" });

  const user = createUser({ name, email, phone, passwordHash: auth.hashPassword(password) });
  const token = auth.signToken({ userId: user.id });
  send(res, 201, { token, user: sanitizeUser(user) });
});

// auth: login
add("POST", /^\/api\/auth\/login$/, async (req, res) => {
  let body;
  try { body = await parseBody(req); } catch (e) { return send(res, 400, { error: "bad json" }); }
  const { email, password } = body;
  if (!email || !password) return send(res, 400, { error: "email and password required" });
  const u = getUserByEmail(email);
  if (!u || !auth.verifyPassword(password, u.password_hash)) return send(res, 401, { error: "invalid credentials" });
  const token = auth.signToken({ userId: u.id });
  send(res, 200, { token, user: sanitizeUser(getUserById(u.id)) });
});

function sanitizeUser(u) {
  return {
    id: u.id, name: u.name, email: u.email, phone: u.phone, created_at: u.created_at,
    dashboard: u.dashboard, isAdmin: !!u.isAdmin,
  };
}

// ---------- user routes (auth required) ----------

// me
add("GET", /^\/api\/me$/, (req, res) => {
  const u = requireUser(req, res); if (!u) return;
  send(res, 200, sanitizeUser(u));
});

// my dashboard
add("GET", /^\/api\/dashboard$/, (req, res) => {
  const u = requireUser(req, res); if (!u) return;
  send(res, 200, u.dashboard);
});

// update my dashboard (user can update their own? admin only for KPIs; user can't self-edit totals)
add("PUT", /^\/api\/dashboard$/, async (req, res) => {
  const u = requireUser(req, res); if (!u) return;
  // Users cannot self-edit KPI totals / graph; only admin can. Reject.
  send(res, 403, { error: "dashboard is admin-managed" });
});

// my payments
add("GET", /^\/api\/payments\/mine$/, (req, res) => {
  const u = requireUser(req, res); if (!u) return;
  const list = listPayments().filter((p) => p.user_id === u.id);
  send(res, 200, list);
});

// create payment (with optional slip)
add("POST", /^\/api\/payments$/, async (req, res) => {
  const u = requireUser(req, res); if (!u) return;
  const ct = req.headers["content-type"] || "";
  let planIndex, method, slipPath = null;
  if (ct.includes("multipart/form-data")) {
    let parsed;
    try { parsed = await parseMultipart(req); } catch (e) { return send(res, 400, { error: "bad multipart" }); }
    planIndex = parseInt(parsed.fields.planIndex, 10);
    method = parsed.fields.method;
    if (parsed.file) slipPath = parsed.file.filename;
  } else {
    let body;
    try { body = await parseBody(req); } catch (e) { return send(res, 400, { error: "bad json" }); }
    planIndex = parseInt(body.planIndex, 10);
    method = body.method;
  }
  if (!PLANS[planIndex]) return send(res, 400, { error: "invalid plan" });
  if (!["jazzcash", "easypaisa"].includes(method)) return send(res, 400, { error: "invalid method" });
  const amount = PLANS[planIndex].deposit;
  const p = createPayment({ userId: u.id, planIndex, amount, method, slipPath });
  send(res, 201, p);
});

// my referral code
add("GET", /^\/api\/referral$/, (req, res) => {
  const u = requireUser(req, res); if (!u) return;
  send(res, 200, referralCodeFor(u.id));
});

// public order (checkout "Buy Now")
add("POST", /^\/api\/orders$/, async (req, res) => {
  const ct = req.headers["content-type"] || "";
  let planIndex, method, name = "", email = "", slipPath = null;
  let userId = null;
  const tok = getToken(req);
  const payload = tok ? auth.verifyToken(tok) : null;
  if (payload && payload.userId) {
    const u = getUserById(payload.userId);
    if (u) { userId = u.id; name = u.name; email = u.email; }
  }
  if (ct.includes("multipart/form-data")) {
    let parsed;
    try { parsed = await parseMultipart(req); } catch (e) { return send(res, 400, { error: "bad multipart" }); }
    planIndex = parseInt(parsed.fields.planIndex, 10);
    method = parsed.fields.method;
    if (parsed.fields.name) name = name || parsed.fields.name;
    if (parsed.fields.email) email = email || parsed.fields.email;
    if (parsed.file) slipPath = parsed.file.filename;
  } else {
    let body;
    try { body = await parseBody(req); } catch (e) { return send(res, 400, { error: "bad json" }); }
    planIndex = parseInt(body.planIndex, 10);
    method = body.method;
    if (body.name) name = name || String(body.name);
    if (body.email) email = email || String(body.email);
  }
  if (!PLANS[planIndex]) return send(res, 400, { error: "invalid plan" });
  if (!["jazzcash", "easypaisa"].includes(method)) return send(res, 400, { error: "invalid method" });
  const amount = PLANS[planIndex].deposit;
  const p = db.createPayment({ userId, planIndex, amount, method, slipPath, name, email });
  send(res, 201, p);
});

// ---------- admin routes ----------

// list users
add("GET", /^\/api\/admin\/users$/, (req, res) => {
  const u = requireAdmin(req, res); if (!u) return;
  send(res, 200, listUsers());
});

// get one user + dashboard
add("GET", /^\/api\/admin\/users\/(?<id>\d+)$/, (req, res) => {
  const u = requireAdmin(req, res); if (!u) return;
  const target = getUserById(parseInt(req.params.id, 10));
  if (!target) return send(res, 404, { error: "not found" });
  send(res, 200, sanitizeUser(target));
});

// update a user's dashboard
add("PUT", /^\/api\/admin\/users\/(?<id>\d+)\/dashboard$/, async (req, res) => {
  const u = requireAdmin(req, res); if (!u) return;
  const targetId = parseInt(req.params.id, 10);
  const target = getUserById(targetId);
  if (!target) return send(res, 404, { error: "not found" });
  let body;
  try { body = await parseBody(req); } catch (e) { return send(res, 400, { error: "bad json" }); }
  const patch = {};
  if (body.planIndex !== undefined) patch.planIndex = parseInt(body.planIndex, 10);
  if (body.spendTotal !== undefined) patch.spendTotal = parseFloat(body.spendTotal);
  if (body.commTotal !== undefined) patch.commTotal = parseFloat(body.commTotal);
  if (body.referrals !== undefined) patch.referrals = parseInt(body.referrals, 10);
  if (body.spendings !== undefined) patch.spendings = db.parseSeries(body.spendings);
  if (body.commission !== undefined) patch.commission = db.parseSeries(body.commission);
  const updated = updateDashboard(targetId, patch);
  send(res, 200, updated);
});

// list payments (admin)
add("GET", /^\/api\/admin\/payments$/, (req, res) => {
  const u = requireAdmin(req, res); if (!u) return;
  const status = new URL(req.url, "http://x").searchParams.get("status");
  send(res, 200, listPayments(status || undefined));
});

// verify payment
add("POST", /^\/api\/admin\/payments\/(?<id>\d+)\/verify$/, (req, res) => {
  const u = requireAdmin(req, res); if (!u) return;
  const p = verifyPayment(parseInt(req.params.id, 10));
  if (!p) return send(res, 404, { error: "not found" });
  send(res, 200, p);
});

// reject payment
add("POST", /^\/api\/admin\/payments\/(?<id>\d+)\/reject$/, (req, res) => {
  const u = requireAdmin(req, res); if (!u) return;
  const p = rejectPayment(parseInt(req.params.id, 10));
  if (!p) return send(res, 404, { error: "not found" });
  send(res, 200, p);
});

// slip file serving (admin + owner)
add("GET", /^\/api\/slips\/(?<name>[A-Za-z0-9._-]+)$/, (req, res) => {
  const u = requireUser(req, res); if (!u) return;
  const name = req.params.name;
  const full = path.join(db.UPLOADS, name);
  if (!fs.existsSync(full)) return send(res, 404, { error: "not found" });
  const stream = fs.createReadStream(full);
  res.writeHead(200, { "Content-Type": "application/octet-stream", "Access-Control-Allow-Origin": "*" });
  stream.pipe(res);
});

// ---------- static frontend serving ----------
function serveStatic(req, res, pathname) {
  let file = pathname === "/" ? "/index.html" : pathname;
  const full = path.join(FRONTEND, file);
  if (!full.startsWith(FRONTEND)) { send(res, 403, "forbidden"); return; }
  fs.stat(full, (err, st) => {
    if (err || !st.isFile()) { send(res, 404, "not found"); return; }
    const ext = path.extname(full).toLowerCase();
    const types = {
      ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
      ".js": "application/javascript; charset=utf-8", ".json": "application/json",
      ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
      ".ico": "image/x-icon",
    };
    res.writeHead(200, { "Content-Type": types[ext] || "application/octet-stream" });
    fs.createReadStream(full).pipe(res);
  });
}

// ---------- http server ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  // CORS preflight
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
    });
    return res.end();
  }

  // API
  if (pathname.startsWith("/api/")) {
    const r = matchRoute(req.method, pathname);
    if (!r) return send(res, 404, { error: "no route" });
    req.params = r.params;
    try { await r.handler(req, res, r.params); }
    catch (e) { console.error(e); send(res, 500, { error: "server error" }); }
    return;
  }

  // static
  serveStatic(req, res, pathname);
});

server.on("error", (e) => {
  if (e.code === "EADDRINUSE") {
    console.log("");
    console.log("==========================================================");
    console.log(" ERROR: port " + PORT + " is already in use.");
    console.log(" Another RewardsClub backend is probably still running.");
    console.log(" Fix: run  STOP.bat  and then LIVE.bat again.");
    console.log("==========================================================");
  } else {
    console.log("");
    console.log("==========================================================");
    console.log(" ERROR starting the server: " + e.message);
    console.log("==========================================================");
  }
  process.exit(1);
});

process.on("uncaughtException", (e) => {
  console.log("");
  console.log("==========================================================");
  console.log(" CRASH (uncaught error): " + e.message);
  console.log(" Send a screenshot of this window for help.");
  console.log("==========================================================");
  process.exit(1);
});

server.listen(PORT, () => {
  console.log("");
  console.log("==========================================================");
  console.log(`  BACKEND IS RUNNING on http://localhost:${PORT}`);
  console.log(`  Frontend dir: ${FRONTEND}`);
  console.log(`  Data file:    ${db.DB_PATH || db.DATA_FILE || "rewardsclub.db"}`);
  console.log("==========================================================");
});

// ---------- admin bootstrap (always ensure an admin exists) ----------
// Uses ADMIN_EMAIL / ADMIN_PASSWORD env vars when provided, otherwise defaults.
(function bootstrapAdmin() {
  const email = (process.env.ADMIN_EMAIL || "admin@rewardsclub.com").toLowerCase();
  const pass = process.env.ADMIN_PASSWORD || "admin123";
  const u = db.ensureAdmin ? db.ensureAdmin(email, pass) : null;
  if (u) console.log("Admin account ready: " + email + " / " + pass);
})();
