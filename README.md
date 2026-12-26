# Tropang Khamis Restaurant Website — Admin Menu Edition

Responsive black-and-gold restaurant website with MongoDB-backed menu and protected admin panel.

## What changed
- Removed the automatic/CLI seed system and starter seed files.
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
ADMIN_USERNAME="admin"
ADMIN_PASSWORD="your-new-strong-password"
NODE_ENV="production"
PORT="3000"
```

Do not put live credentials into source files or commit them. Rotate the database password and session secret if they were ever exposed.

## Install / deploy

```bash
npm install
npm run admin:reset
npm start
```

`npm run admin:reset` creates or updates the admin account using the exact `ADMIN_USERNAME` and `ADMIN_PASSWORD` environment variables. It is safe to run again if the login needs to be recovered. Use a password of at least 8 characters.

Then open:
- Customer website: `https://YOUR-DOMAIN/`
- Admin panel: `https://YOUR-DOMAIN/admin`

**Login troubleshooting:** If the login says "Invalid username or password", the account in the connected MongoDB database does not match the configured environment values. Set `ADMIN_USERNAME` and `ADMIN_PASSWORD` on the same server that runs this app, run `npm run admin:reset` there, and restart the app. If you want the username shown in your screenshot, set `ADMIN_USERNAME=khamis1234` before running the command. Otherwise use the username you configured (default: `admin`). Never add a public login bypass or hard-code a default password.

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
