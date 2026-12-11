// =========================================================
// RewardsClub backend — data layer
// Uses Node's built-in SQLite when available (Node 22.5+),
// otherwise falls back to a JSON file store (db-file.js)
// with the exact same interface. Data stays on this machine.
// =========================================================
const path = require("node:path");
const fs = require("node:fs");

const DB_PATH = process.env.DB_PATH || path.join(__dirname, "rewardsclub.db");
const UPLOADS = process.env.UPLOADS_DIR || path.join(__dirname, "uploads");
if (!fs.existsSync(UPLOADS)) fs.mkdirSync(UPLOADS, { recursive: true });

// ---------- reference data ----------
const PLANS = [
  { index: 0, name: "None",        deposit: 0,     rate: 0  },
  { index: 1, name: "Starter",     deposit: 100,   rate: 10 },
  { index: 2, name: "Growth",      deposit: 500,   rate: 20 },
  { index: 3, name: "Pro",         deposit: 1000,  rate: 25 },
  { index: 4, name: "Premium",     deposit: 2000,  rate: 30 },
];
const MONTHS = ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parseSeries(text, fallback) {
  let vals = String(text).split(",").map((x) => parseFloat(x.trim())).filter((x) => !isNaN(x));
  vals = vals.slice(0, 7);
  while (vals.length < 7) vals.push(0);
  return vals;
}

function defaultDash() {
  return {
    plan_index: 0,
    spend_total: 0,
    comm_total: 0,
    referrals: 0,
    spendings: [0, 0, 0, 0, 0, 0, 0],
    commission: [0, 0, 0, 0, 0, 0, 0],
  };
}

// =========================================================
// Engine 1: built-in SQLite (Node 22.5+)
// =========================================================
function sqliteStore() {
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");

  db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  phone         TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  is_admin      INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS dashboards (
  user_id       INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  plan_index    INTEGER NOT NULL DEFAULT 0,
  spend_total   REAL    NOT NULL DEFAULT 0,
  comm_total    REAL    NOT NULL DEFAULT 0,
  referrals     INTEGER NOT NULL DEFAULT 0,
  spendings     TEXT    NOT NULL DEFAULT '[0,0,0,0,0,0,0]',
  commission    TEXT    NOT NULL DEFAULT '[0,0,0,0,0,0,0]',
  updated_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payments (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_index    INTEGER NOT NULL,
  amount        REAL    NOT NULL,
  method        TEXT    NOT NULL,
  slip_path     TEXT,
  status        TEXT    NOT NULL DEFAULT 'pending',
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  verified_at   TEXT
);

CREATE TABLE IF NOT EXISTS referrals (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  referral_code TEXT    NOT NULL UNIQUE,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);
`);

  function createUser({ name, email, phone, passwordHash }) {
    const res = db.prepare(
      "INSERT INTO users (name, email, phone, password_hash) VALUES (?,?,?,?)"
    ).run(name, email.toLowerCase(), phone, passwordHash);
    const userId = Number(res.lastInsertRowid);
    const d = defaultDash();
    db.prepare(
      "INSERT INTO dashboards (user_id, plan_index, spend_total, comm_total, referrals, spendings, commission) VALUES (?,?,?,?,?,?,?)"
    ).run(userId, d.plan_index, d.spend_total, d.comm_total, d.referrals,
         JSON.stringify(d.spendings), JSON.stringify(d.commission));
    const code = "RC-" + userId.toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2, 7).toUpperCase();
    db.prepare("INSERT INTO referrals (user_id, referral_code) VALUES (?,?)").run(userId, code);
    return getUserById(userId);
  }

  function getUserById(id) {
    const u = db.prepare("SELECT id, name, email, phone, is_admin, created_at FROM users WHERE id = ?").get(id);
    if (!u) return null;
    return { ...u, isAdmin: !!u.is_admin, dashboard: getDashboardByUserId(u.id) };
  }

  function getUserByEmail(email) {
    const u = db.prepare("SELECT id, name, email, phone, password_hash, is_admin, created_at FROM users WHERE email = ?").get(String(email).toLowerCase());
    if (!u) return null;
    return { ...u, isAdmin: !!u.is_admin, dashboard: getDashboardByUserId(u.id) };
  }

  function getDashboardByUserId(userId) {
    const r = db.prepare("SELECT * FROM dashboards WHERE user_id = ?").get(userId);
    if (!r) return null;
    return {
      planIndex: r.plan_index,
      spendTotal: r.spend_total,
      commTotal: r.comm_total,
      referrals: r.referrals,
      spendings: JSON.parse(r.spendings),
      commission: JSON.parse(r.commission),
      updatedAt: r.updated_at,
    };
  }

  function updateDashboard(userId, patch) {
    const cur = getDashboardByUserId(userId);
    if (!cur) return null;
    const next = {
      planIndex: patch.planIndex !== undefined ? patch.planIndex : cur.planIndex,
      spendTotal: patch.spendTotal !== undefined ? patch.spendTotal : cur.spendTotal,
      commTotal: patch.commTotal !== undefined ? patch.commTotal : cur.commTotal,
      referrals: patch.referrals !== undefined ? patch.referrals : cur.referrals,
      spendings: patch.spendings !== undefined ? patch.spendings : cur.spendings,
      commission: patch.commission !== undefined ? patch.commission : cur.commission,
    };
    db.prepare(
      "UPDATE dashboards SET plan_index=?, spend_total=?, comm_total=?, referrals=?, spendings=?, commission=?, updated_at=datetime('now') WHERE user_id=?"
    ).run(next.planIndex, next.spendTotal, next.commTotal, next.referrals,
         JSON.stringify(next.spendings), JSON.stringify(next.commission), userId);
    return getDashboardByUserId(userId);
  }

  function listUsers() {
    const rows = db.prepare(
      "SELECT u.id, u.name, u.email, u.phone, u.is_admin, u.created_at, d.plan_index, d.spend_total, d.comm_total, d.referrals FROM users u LEFT JOIN dashboards d ON d.user_id = u.id ORDER BY u.id DESC"
    ).all();
    return rows.map((r) => ({ ...r, is_admin: !!r.is_admin }));
  }

  function createPayment({ userId, planIndex, amount, method, slipPath }) {
    const res = db.prepare(
      "INSERT INTO payments (user_id, plan_index, amount, method, slip_path) VALUES (?,?,?,?,?)"
    ).run(userId, planIndex, amount, method, slipPath || null);
    return getPaymentById(Number(res.lastInsertRowid));
  }

  function getPaymentById(id) {
    return db.prepare(
      "SELECT p.*, u.name, u.email FROM payments p JOIN users u ON u.id = p.user_id WHERE p.id = ?"
    ).get(id);
  }

  function listPayments(status) {
    const sql = status
      ? "SELECT p.*, u.name, u.email FROM payments p JOIN users u ON u.id = p.user_id WHERE p.status = ? ORDER BY p.id DESC"
      : "SELECT p.*, u.name, u.email FROM payments p JOIN users u ON u.id = p.user_id ORDER BY p.id DESC";
    return status ? db.prepare(sql).all(status) : db.prepare(sql).all();
  }

  function verifyPayment(id) {
    const p = getPaymentById(id);
    if (!p) return null;
    db.prepare("UPDATE payments SET status='verified', verified_at=datetime('now') WHERE id=?").run(id);
    updateDashboard(p.user_id, { planIndex: p.plan_index });
    return getPaymentById(id);
  }

  function rejectPayment(id) {
    db.prepare("UPDATE payments SET status='rejected', verified_at=datetime('now') WHERE id=?").run(id);
    return getPaymentById(id);
  }

  function referralCodeFor(userId) {
    return db.prepare("SELECT referral_code FROM referrals WHERE user_id = ?").get(userId);
  }

  function ensureAdmin(email, pass) {
    const auth = require("./auth");
    email = String(email).toLowerCase();
    let u = getUserByEmail(email);
    if (!u) {
      u = createUser({ name: "Admin", email, phone: "0000", passwordHash: auth.hashPassword(pass) });
    }
    if (!u.isAdmin) {
      db.prepare("UPDATE users SET is_admin = 1 WHERE id = ?").run(u.id);
      u = getUserById(u.id);
    }
    return u;
  }

  return {
    db, PLANS, MONTHS, UPLOADS, DB_PATH,
    parseSeries, defaultDash,
    createUser, getUserById, getUserByEmail, listUsers,
    getDashboardByUserId, updateDashboard,
    createPayment, getPaymentById, listPayments, verifyPayment, rejectPayment,
    referralCodeFor, ensureAdmin,
  };
}

// =========================================================
// Pick the engine
// =========================================================
let store;
try {
  const { DatabaseSync } = require("node:sqlite");
  if (typeof DatabaseSync !== "function") throw new Error("node:sqlite not available");
  store = sqliteStore();
  console.log("[rewardsclub] storage engine: SQLite  ->  " + DB_PATH);
} catch (e) {
  store = require("./db-file");
  store.PLANS = PLANS;
  store.MONTHS = MONTHS;
  store.UPLOADS = UPLOADS;
  store.parseSeries = parseSeries;
  store.defaultDash = defaultDash;
  console.log("[rewardsclub] storage engine: JSON file (built-in SQLite needs Node 22.5+)  ->  " + (store.DATA_FILE || "rewardsclub-data.json"));
}

module.exports = store;
