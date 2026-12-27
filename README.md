# Tropang Khamis Restaurant Website

Premium responsive Filipino restaurant website with a live MongoDB-backed menu, customer order builder, favorites, QR sharing page, and protected admin panel.

## Customer website features
- Premium black-and-gold responsive design.
- Live menu loaded from MongoDB through `/api/menu`.
- Category browsing and instant dish search (Ctrl/Cmd + K shortcut).
- Save favorite dishes locally on the visitor's device.
- Add dishes to a lightweight order builder, adjust quantities, and see an estimated subtotal.
- Send an order inquiry to the restaurant through WhatsApp. The message asks the restaurant to confirm availability and pricing; it does not claim an order has been accepted.
- Direct phone, WhatsApp, directions, and QR sharing links.
- Mobile navigation, scroll reveal, back-to-top control, and reduced-motion support.
- Automatically refreshes the menu after admin changes.

## Admin and backend
The existing MongoDB menu and protected admin panel are preserved. Admins can manage categories and dishes, import/export menu backups, and change the account password. The public menu remains read-only.

## Requirements
- Node.js 18+
- MongoDB database

## Configure environment
Set these variables on your hosting provider:

```env
MONGODB_URI=your-mongodb-connection-string
SESSION_SECRET=a-random-secret-at-least-32-characters-long
ADMIN_USERNAME=your-admin-username
ADMIN_PASSWORD=your-strong-password
NODE_ENV=production
PORT=3000
```

Keep credentials private. Do not commit live database credentials or session secrets. Use a unique admin password and rotate credentials that may have been exposed.

## Install and run

```bash
npm install
npm start
```

Open the customer website at `/` and the admin panel at `/admin`.

The server's configured admin seed behavior is retained. Set `ADMIN_USERNAME` and `ADMIN_PASSWORD` securely before deploying; review `app/seed-admin.js` if you prefer not to reset the configured admin password on each server start.

## Order builder notes
The order builder is an inquiry helper, not a payment or confirmed-order system. It opens WhatsApp with the selected dishes and an estimated total. Restaurant staff must confirm availability, final price, and order acceptance.

## QR sharing
Open `/share` to access the existing QR sharing page.

## Daily sales tracking

Sign in to `/admin`, then use **Record a sale** after a completed sale. Each entry records the selected visible menu dish, quantity, price, staff account, and timestamp. The dashboard summarizes the current calendar day using the server's local timezone. WhatsApp inquiries are not counted automatically; staff must record only completed sales.

Set `ADMIN_USERNAME` and `ADMIN_PASSWORD` in the hosting environment before deployment. The application intentionally has no default admin credentials. Use a unique password and a random `SESSION_SECRET` of at least 32 characters.

Changing the admin password in the panel is persistent across server restarts. To reset it from hosting environment variables, run `npm run admin:reset` after updating `ADMIN_USERNAME` and `ADMIN_PASSWORD`.
