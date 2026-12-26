# Khamis Kiosk — Node.js + MongoDB + Admin Panel

This turns your original kiosk page into a full Node.js/Express app:

- **The UI is 100% unchanged** — `public/kiosk.html` is your original file,
  untouched. The server only swaps the one hardcoded menu-data array inside
  it for live data pulled from MongoDB on every request. No EJS, no template
  engine — just plain string injection at one precise, located spot.
- **MongoDB-backed**: all 10 categories / 81 menu items from your original
  file were extracted and are provided as seed data in `app/menu-seed.json`.
- **Admin panel** at `/admin`: log in, edit prices/names/descriptions, add or
  delete items/categories, reorder them, and hide things without deleting
  them — all saved straight to your database, live on the kiosk instantly.
- **Kiosk-ready**: the public `/` route is read-only and has no editing
  controls in it at all, so it's safe to run full-screen on a kiosk display.

## What makes this the "best" version

- **Dishes appear automatically** — the kiosk screen quietly checks a tiny
  `/api/version` endpoint every 15 seconds and reloads itself the moment you
  add, edit, hide, or delete anything in `/admin`. No manual refresh needed.
- **Fixed a real security hole**: dish names/descriptions are admin-editable
  text that gets embedded inside the page's `<script>` tag. A name containing
  `</script>` would previously have been able to break out and run arbitrary
  code in front of anyone looking at the kiosk. It's now safely escaped.
- **In-memory caching**: the menu is read from MongoDB once and cached in the
  server's memory; it's only re-fetched the instant an admin edit happens.
  The kiosk can reload constantly with almost no database load.
- **NoSQL-injection guard** (`express-mongo-sanitize`) strips any `$`/`.`
  operators from incoming request bodies.
- **General rate limiting** on the whole admin API (not just login), graceful
  shutdown on restart/stop, and a ready-to-use `ecosystem.config.js` for pm2.
- **Admin search box** to instantly find one dish among 80+ without scrolling.
- **Category filter** to jump directly to one category instead of scrolling through the whole menu.
- **Visibility filter** to quickly find dishes that are live or hidden.
- **Collapsible categories** to keep the admin screen short and tidy.
- **One-click JSON backup export** so you can keep a copy of every category and dish.
- **Safe archive/hide actions** in the admin UI: category and dish buttons no longer permanently delete data. Use the existing Visible checkbox to restore hidden entries.

## ⚠️ Important security note first

The original uploaded archive contained a MongoDB connection string with
credentials. Those credentials have been removed from this updated archive.
Treat the original credentials as compromised and rotate the database password:

1. Go to MongoDB Atlas → Database Access → edit the `toshidev0` user → **reset
   its password**.
2. Put the new connection string in `config.js` (it's git-ignored, so it never gets committed).
3. Keep `config.js` private and never upload/share it publicly.
4. In Atlas → Network Access, restrict allowed IPs to your server instead of
   `0.0.0.0/0` if that's currently open.

All configuration lives in a plain `config.js` file (no `.env`, no `dotenv`).

## Setup

```bash
npm install
```

Edit `config.js` and add your MongoDB connection string and a strong session secret:

```js
module.exports = {
  MONGODB_URI: 'your-new-connection-string',
  PORT: 3000,
  NODE_ENV: 'production',
  SESSION_SECRET: 'some-long-random-string',
  ADMIN_USERNAME: 'admin',
  ADMIN_PASSWORD: 'pick-a-strong-temporary-password',
};
```

`config.js` is in `.gitignore` so it never gets committed to version control.
`config.example.js` is a safe, secret-free template you can commit instead —
copy it to `config.js` on any new machine and fill in the real values there.

Load your menu into MongoDB (one-time; safe to re-run, it won't duplicate):

```bash
npm run seed
```

Create your admin login (reads `ADMIN_USERNAME` / `ADMIN_PASSWORD` from
`config.js`, hashes the password, stores it in the DB):

```bash
npm run create-admin
```

Now blank out `ADMIN_PASSWORD` in `config.js` — it's no longer needed, the
hash lives in MongoDB. You change your password later from inside `/admin`.

Start the server:

```bash
npm start          # production
npm run dev        # auto-restart on file changes (requires devDependency nodemon)
```

- Kiosk display: `http://localhost:3000/`
- Admin panel:   `http://localhost:3000/admin`

## Project layout

```
server.js               Express app entry point
config/db.js             MongoDB connection
config/kioskTemplate.js   Locates & swaps the menu-data array in the original HTML
models/Category.js        Category + embedded items schema
models/Admin.js           Admin login schema
routes/api.js             Public read-only GET /api/menu
routes/admin.js           Protected CRUD + login/logout for the admin panel
middleware/auth.js         Session-based route protection
templates/kiosk.html       Your original file, byte-for-byte, used as the UI source
public/admin/              Admin panel (HTML/CSS/vanilla JS, static files)
data/menu-seed.json        Your original menu, extracted, for first-time seeding
seed/seed.js               Loads menu-seed.json into MongoDB
seed/create-admin.js       Creates/resets the admin login
```

## Notes on "best" / production readiness

- `helmet` for secure headers, `compression` for faster responses, `morgan`
  for request logging.
- Sessions are stored in MongoDB itself (`connect-mongo`), so logins survive
  a server restart and work correctly even if you run more than one instance
  behind a load balancer.
- Passwords are hashed with bcrypt (12 rounds) — the plaintext is never
  stored.
- Login attempts are rate-limited (10 per 15 minutes) to blunt brute-forcing.
- The kiosk route sends `Cache-Control: no-store` so displays always show
  the latest prices with no stale caching.
- The original file referenced a local font at `/fonts/OptimisticAI_VF_Optimized.woff2`
  which isn't included — the page will fall back to its next font in the
  stack. Drop that file into a `public/fonts/` folder and add
  `app.use('/fonts', express.static(...))` in `server.js` if you have it and
  want it back.

## Deploying for a real kiosk display

Run the server on a small machine (or a VPS) and point the kiosk screen's
browser at it in full-screen/kiosk mode, e.g. on a Raspberry Pi:

```bash
chromium-browser --kiosk --incognito http://localhost:3000/
```

Use a process manager like `pm2` so it restarts automatically:

```bash
npm install -g pm2
pm2 start ecosystem.config.js
pm2 save
pm2 startup
```


## Simple project layout

The project has been organized into just two main folders:

- `app/` — all server-side code, database models, routes, login protection, cache, and menu seed data.
- `public/` — the kiosk page and admin panel files.

Important files stay in the project root: `server.js`, `config.js`, `config.example.js`, and `package.json`.

You do not need to open the `app/` folder for normal use. Start the app with `npm start`, import the starter menu with `npm run seed`, and create an admin account with `npm run create-admin`.
