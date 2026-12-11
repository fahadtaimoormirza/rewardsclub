/* =========================================================
   RewardsClub — frontend API client (talks to backend)
   Base URL is same origin when served by the backend.
   ========================================================= */
window.API = (function () {
  const BASE = (window.RC_API_BASE || "") + "/api";
  const TOKEN_KEY = "rc_token";

  function token() { return localStorage.getItem(TOKEN_KEY); }
  function setToken(t) { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); }

  async function req(method, path, body, isForm) {
    const headers = {};
    const t = token();
    if (t) headers["Authorization"] = "Bearer " + t;
    let opts = { method, headers };
    if (isForm) {
      opts.body = body; // FormData
    } else if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(BASE + path, opts);
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
    if (!res.ok) throw new Error((data && data.error) || res.statusText || "request failed");
    return data;
  }

  return {
    // auth
    signup: (d) => req("POST", "/auth/signup", d),
    login: (d) => req("POST", "/auth/login", d),

    // user
    me: () => req("GET", "/me"),
    myDashboard: () => req("GET", "/dashboard"),
    myPayments: () => req("GET", "/payments/mine"),
    myReferral: () => req("GET", "/referral"),

    // payments (multipart)
    createPayment: (planIndex, method, file) => {
      const fd = new FormData();
      fd.append("planIndex", planIndex);
      fd.append("method", method);
      if (file) fd.append("slip", file);
      return req("POST", "/payments", fd, true);
    },

    // plans
    plans: () => req("GET", "/plans"),

    // admin
    adminUsers: () => req("GET", "/admin/users"),
    adminUser: (id) => req("GET", "/admin/users/" + id),
    adminUpdateDash: (id, patch) => req("PUT", "/admin/users/" + id + "/dashboard", patch),
    adminPayments: (status) => req("GET", "/admin/payments" + (status ? "?status=" + status : "")),
    adminVerify: (id) => req("POST", "/admin/payments/" + id + "/verify"),
    adminReject: (id) => req("POST", "/admin/payments/" + id + "/reject"),

    token, setToken,
  };
})();
