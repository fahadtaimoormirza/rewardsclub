// =========================================================
// RewardsClub backend — JSON file data layer (fallback)
// Used when Node's built-in SQLite is not available
// (Node versions below 22.5). Same interface as SQLite store.
// All data is kept in a single JSON file on this machine.
// =========================================================
const fs = require("node:fs");
const path = require("node:path");

const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, "rewardsclub-data.json");
const WRITE_LOCK = DATA_FILE + ".lock";

function now() {
  return new Date().toISOString();
}

function load() {
  if (!fs.existsSync(DATA_FILE)) return { seq: 0, users: [], dashboards: [], payments: [], referrals: [] };
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch (e) {
    throw new Error("Could not read data file " + DATA_FILE + " : " + e.message);
  }
}

function save(data) {
  // write to a temp file then rename for atomicity
  const tmp = WRITE_LOCK;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, DATA_FILE);
}

function freshData() {
  return { seq: 0, users: [], dashboards: [], payments: [], referrals: [] };
}

// seed the data file if missing
if (!fs.existsSync(DATA_FILE)) save(freshData());

// ---------- user CRUD ----------
function createUser({ name, email, phone, passwordHash }) {
  const data = load();
  const exists = data.users.some((u) => u.email === String(email).toLowerCase());
  if (exists) return getUserByEmail(email);
  data.seq += 1;
  const id = data.seq;
  const u = {
    id, name, email: String(email).toLowerCase(), phone,
    password_hash: passwordHash, is_admin: 0, created_at: now(),
  };
  data.users.push(u);
  const d = module.exports.defaultDash ? module.exports.defaultDash() : {
    plan_index: 0, spend_total: 0, comm_total: 0, referrals: 0,
    spendings: [0,0,0,0,0,0,0], commission: [0,0,0,0,0,0,0],
  };
  data.dashboards.push({ user_id: id, ...d, updated_at: now() });
  const code = "RC-" + id.toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2, 7).toUpperCase();
  data.referrals.push({ user_id: id, referral_code: code, created_at: now() });
  save(data);
  return getUserById(id);
}

function getUserById(id) {
  const data = load();
  const u = data.users.find((x) => x.id === Number(id));
  if (!u) return null;
  return {
    ...pickPublic(u), isAdmin: !!u.is_admin,
    dashboard: getDashboardByUserId(u.id),
  };
}

function getUserByEmail(email) {
  const data = load();
  const u = data.users.find((x) => x.email === String(email).toLowerCase());
  if (!u) return null;
  return {
    ...pickPublic(u),
    password_hash: u.password_hash,
    isAdmin: !!u.is_admin,
    dashboard: getDashboardByUserId(u.id),
  };
}

function pickPublic(u) {
  return {
    id: u.id, name: u.name, email: u.email, phone: u.phone,
    is_admin: !!u.is_admin, created_at: u.created_at,
  };
}

function getDashboardByUserId(userId) {
  const data = load();
  const r = data.dashboards.find((x) => x.user_id === Number(userId));
  if (!r) return null;
  return {
    planIndex: r.plan_index || 0,
    spendTotal: r.spend_total || 0,
    commTotal: r.comm_total || 0,
    referrals: r.referrals || 0,
    spendings: Array.isArray(r.spendings) ? r.spendings : [0,0,0,0,0,0,0],
    commission: Array.isArray(r.commission) ? r.commission : [0,0,0,0,0,0,0],
    updatedAt: r.updated_at,
  };
}

function updateDashboard(userId, patch) {
  const data = load();
  const r = data.dashboards.find((x) => x.user_id === Number(userId));
  if (!r) return null;
  r.plan_index = patch.planIndex !== undefined ? patch.planIndex : r.plan_index;
  r.spend_total = patch.spendTotal !== undefined ? patch.spendTotal : r.spend_total;
  r.comm_total = patch.commTotal !== undefined ? patch.commTotal : r.comm_total;
  r.referrals = patch.referrals !== undefined ? patch.referrals : r.referrals;
  r.spendings = patch.spendings !== undefined ? patch.spendings : r.spendings;
  r.commission = patch.commission !== undefined ? patch.commission : r.commission;
  r.updated_at = now();
  save(data);
  return getDashboardByUserId(userId);
}

function listUsers() {
  const data = load();
  return data.users
    .map((u) => {
      const d = data.dashboards.find((x) => x.user_id === u.id) || {};
      return { ...pickPublic(u), is_admin: !!u.is_admin, plan_index: d.plan_index || 0, spend_total: d.spend_total || 0, comm_total: d.comm_total || 0, referrals: d.referrals || 0 };
    })
    .reverse();
}

// ---------- payments ----------
function createPayment({ userId, planIndex, amount, method, slipPath }) {
  const data = load();
  const p = {
    id: nextPaymentId(),
    user_id: userId, plan_index: planIndex, amount, method,
    slip_path: slipPath || null, status: "pending",
    created_at: now(), verified_at: null,
  };
  data.payments.push(p);
  save(data);
  return getPaymentById(p.id);
}

// keep payment ids unique & sequential
function nextPaymentId() {
  const data = load();
  return data.payments.reduce((m, p) => Math.max(m, p.id), 0) + 1;
}

function getPaymentById(id) {
  const data = load();
  const p = data.payments.find((x) => x.id === Number(id));
  if (!p) return null;
  const u = data.users.find((x) => x.id === p.user_id) || {};
  return { ...p, name: u.name || "", email: u.email || "" };
}

function listPayments(status) {
  const data = load();
  let rows = [...data.payments];
  if (status) rows = rows.filter((p) => p.status === status);
  rows.reverse();
  return rows.map((p) => {
    const u = data.users.find((x) => x.id === p.user_id) || {};
    return { ...p, name: u.name || "", email: u.email || "" };
  });
}

function verifyPayment(id) {
  const data = load();
  const p = data.payments.find((x) => x.id === Number(id));
  if (!p) return null;
  p.status = "verified";
  p.verified_at = now();
  save(data);
  updateDashboard(p.user_id, { planIndex: p.plan_index });
  return getPaymentById(id);
}

function rejectPayment(id) {
  const data = load();
  const p = data.payments.find((x) => x.id === Number(id));
  if (!p) return null;
  p.status = "rejected";
  p.verified_at = now();
  save(data);
  return getPaymentById(id);
}

function referralCodeFor(userId) {
  const data = load();
  return data.referrals.find((r) => r.user_id === Number(userId)) || null;
}

function ensureAdmin(email, pass) {
  const auth = require("./auth");
  email = String(email).toLowerCase();
  let u = getUserByEmail(email);
  if (!u) {
    u = createUser({ name: "Admin", email, phone: "0000", passwordHash: auth.hashPassword(pass) });
  }
  if (!u.isAdmin) {
    const data = load();
    const rec = data.users.find((x) => x.email === email);
    rec.is_admin = 1;
    save(data);
    u = getUserById(u.id);
  }
  return u;
}

module.exports = {
  DATA_FILE,
  createUser, getUserById, getUserByEmail, listUsers,
  getDashboardByUserId, updateDashboard,
  createPayment, getPaymentById, listPayments, verifyPayment, rejectPayment,
  referralCodeFor, ensureAdmin,
};
