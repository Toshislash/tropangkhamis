# Tropang Khamis Restaurant Website

A responsive restaurant website with a MongoDB-backed menu and protected admin panel.

## What's rebuilt
- Premium black-and-gold restaurant design, responsive on mobile and desktop.
- Customer menu loads from `/api/menu`; category filters and dish search work on mobile.
- Menu refreshes automatically after admin changes.
- Admin panel remains at `/admin` for category and dish management.
- Safe HTML escaping for menu content.
- Seed script is idempotent: it adds missing categories and dishes without overwriting existing admin edits.
- `npm run seed:reset` intentionally replaces all categories and dishes with the starter menu.
- No database credentials are included in the project archive.

The starter menu contains 10 categories and 81 dishes. Prices and dish information are retained from the supplied `app/menu-seed.json`.

## Requirements
- Node.js 18+
- MongoDB database

## Configure
Set these environment variables on your server:

```bash
MONGODB_URI="your-new-mongodb-connection-string"
SESSION_SECRET="a-random-secret-at-least-32-characters-long"
ADMIN_USERNAME="admin"
ADMIN_PASSWORD="choose-a-strong-password"
NODE_ENV="production"
PORT="3000"
```

Never commit or share live database credentials. The uploaded source archive contained exposed MongoDB and session credentials. Rotate the MongoDB database user's password and replace the session secret before deploying this rebuilt version.

## Install and initialize

```bash
npm install
npm run seed
npm run create-admin
npm start
```

`npm run seed` is safe to repeat. It fills missing starter categories and dishes but preserves existing menu edits.

To intentionally reset the complete menu to the original starter data:

```bash
npm run seed:reset
```

**Warning:** `seed:reset` deletes existing menu categories and dishes before importing the starter menu.

Admin login:
- Website: `http://YOUR-HOST:3000/`
- Admin: `http://YOUR-HOST:3000/admin`
- Username/password: the values used for `ADMIN_USERNAME` and `ADMIN_PASSWORD` when you run `npm run create-admin`.

After creating the admin account, remove `ADMIN_PASSWORD` from the server environment if your hosting provider allows it. The password hash is stored in MongoDB.

## Important deployment notes
- The website requires the Express server and MongoDB to be running. Opening the HTML file directly will not load the database menu.
- Ensure your host allows the app to connect to MongoDB Atlas.
- Set `NODE_ENV=production` and use HTTPS so secure session cookies work.
- The map link currently opens a Google Maps search for Tropang Khamis in Khamis Mushait; confirm the exact pin before publishing.
