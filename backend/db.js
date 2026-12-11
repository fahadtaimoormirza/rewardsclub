// =========================================================
// RewardsClub backend — data layer
// Simple JSON file storage: works on ANY Node version,
// zero dependencies, zero experimental features.
// All data lives in a single JSON file on this machine.
// =========================================================
const path = require("node:path");
const fs = require("node:fs");

const UPLOADS = process.env.UPLOADS_DIR || path.join(__dirname, "uploads");
if (!fs.existsSync(UPLOADS)) fs.mkdirSync(UPLOADS, { recursive: true });

const store = require("./db-file");

// reference data + helpers shared by the API
const PLANS = [
  { index: 0, name: "None",    deposit: 0,    rate: 0  },
  { index: 1, name: "Starter", deposit: 100,  rate: 10 },
  { index: 2, name: "Growth",  deposit: 500,  rate: 20 },
  { index: 3, name: "Pro",     deposit: 1000, rate: 25 },
  { index: 4, name: "Premium", deposit: 2000, rate: 30 },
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

console.log("[rewardsclub] storage engine: JSON file  ->  " + store.DATA_FILE);

module.exports = {
  ...store,
  PLANS,
  MONTHS,
  UPLOADS,
  parseSeries,
  defaultDash,
};
