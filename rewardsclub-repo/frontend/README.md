# RewardsClub

A clean, multi-page referral-commission website built with plain HTML, CSS and JavaScript. No build step, no dependencies — open `index.html` in a browser to run it.

## Pages

| File | Purpose |
| --- | --- |
| `index.html` | Landing page: hero, features, plans, explainers, FAQs, support CTA |
| `signup.html` | Create-account form (separate page). Also registers the user in the dashboard store. |
| `signin.html` | Sign-in form (separate page). Lands you directly on your dashboard. Includes a link to the admin console. |
| `dashboard.html` | Per-user dashboard: KPIs, spendings + commission-rate graph, plans section (shown only when the user has no plan). Guarded — redirects to sign-in when no account exists. All data is per-user and admin-edited. |
| `pay.html` | Checkout that opens when you click **Buy now**: plan picker, payment number, JazzCash / Easypaisa options, payment-slip upload, explainers, FAQs, WhatsApp support |
| `admin.html` | **Admin console** (password-gated, default `admin123`): list of all registered users; edit each user's KPIs, plan, and monthly graph data. Saves persist to that user's dashboard. |

## Flow

1. **No account:** the plans section on the landing page is locked ("Plans unlock after you create an account"). The dashboard shows a sign-in guard instead of data.
2. **Create account** (`signup.html`) → the user is registered in the dashboard store with default (zero) values.
3. **Sign in** (`signin.html`) → you are taken straight to `dashboard.html`, showing *your* data only.
4. **Admin** (`admin.html`, link on the sign-in page) → unlocks with the admin password; every user appears in the list; the admin edits a user's KPIs, plan, and graph values; changes show up on that user's dashboard immediately.

## Theme

Beige, light white, and seagreen. Palette and spacing live in `css/style.css` under `:root`.

## Payment details

- Account number: `03164649200`
- Methods: JazzCash and Easypaisa (shown as two separate options on `pay.html`)
- Payment slip: optional file upload on `pay.html`

## Support

Every page links "Contact support" to WhatsApp: `https://wa.me/923164649200`.

## Notes

- The dashboard graph is drawn on a `<canvas>` with vanilla JavaScript in `js/app.js` — no chart library.
- `js/app.js` has a `HAS_PLAN` flag. Set it to `true` to hide the "no active plan" section and show the user's plan badge instead.
- The signup form stores a lightweight user object in `localStorage` (`rc_user`) so the dashboard can greet the user by name. This is front-end only; wire it to a real backend for production.
