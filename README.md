# Tropang Khamis Restaurant Website — Admin Menu Edition

Responsive black-and-gold restaurant website with MongoDB-backed menu and protected admin panel.

## What changed
- Automatically seeds the configured admin account during server startup/deployment.
- Added **Upload old menu** to the admin toolbar.
- Upload accepts the previous admin's JSON export backup (`{ "categories": [...] }`) or a plain JSON array of categories.
- Import validates the whole file before replacing the current menu.
- The public menu now treats records as visible unless `active` is explicitly `false`. This fixes older MongoDB menu records that did not have an `active` field and were incorrectly hidden.
- Admin menu changes invalidate the public menu cache.
- Export backup remains available; export before importing to preserve the current menu.

## Requirements
- Node.js 18+
- MongoDB

## Configure environment
Set these variables on your host:

```bash
MONGODB_URI="your-mongodb-connection-string"
SESSION_SECRET="a-random-secret-at-least-32-characters-long"
ADMIN_USERNAME="khamis123"
ADMIN_PASSWORD="khamis1234"
NODE_ENV="production"
PORT="3000"
```

Do not put live credentials into source files or commit them. Rotate the database password and session secret if they were ever exposed.

## Install / deploy

```bash
npm install
npm start
```

On every server start/deployment, the app automatically creates or resets the admin account using `ADMIN_USERNAME` and `ADMIN_PASSWORD`. Defaults are username `khamis123` and password `khamis1234`. You can still run `npm run admin:reset` manually to reset it. Use a password of at least 8 characters.

Then open:
- Customer website: `https://YOUR-DOMAIN/`
- Admin panel: `https://YOUR-DOMAIN/admin`

**Login troubleshooting:** If login fails, check the server startup logs for `[admin] Deployment seed ready`. Confirm the deployed service has a valid `MONGODB_URI` and `SESSION_SECRET` (at least 32 characters). The default login is `khamis123` / `khamis1234`; host environment variables override these defaults. The startup seed resets the configured account password each time the server starts. Change the password after first login if this is an internet-facing deployment.

## Upload your old menu
1. Open `/admin` and sign in.
2. Tap **Upload old menu**.
3. Select the old Khamis admin backup JSON file.
4. Confirm the replacement after checking the category and dish count.
5. Open the customer website and refresh; the menu is now served from MongoDB.

The import accepts either:
- The app's exported backup: `{ "app": "...", "categories": [ ... ] }`
- A plain array: `[ { "id": "...", "title": "...", "items": [ ... ] } ]`

Each dish needs `name` and `price`. Optional fields include `desc`, `active`, and `order`. Each category needs `title`; `id` can be generated from its title if omitted.

**Important:** Import replaces the existing menu. Export a backup first. Malformed files are rejected before existing data is deleted.

## If you don't have a JSON backup
Export the menu from the old admin panel if you can still access it. If not, upload the menu file you have (JSON, spreadsheet, PDF, or images) here and it can be converted into the supported import format.
