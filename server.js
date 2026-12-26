const path = require('path');
const express = require('express');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const mongoSanitize = require('express-mongo-sanitize');

const config = require('./config');
const connectDB = require('./app/database');
const seedAdmin = require('./app/seed-admin');
const cache = require('./app/menu-cache');
const { router: apiRouter, toUiShape } = require('./app/api-routes');
const adminRouter = require('./app/admin-routes');

const PORT = config.PORT;

async function main() {
  if (!config.SESSION_SECRET || config.SESSION_SECRET.length < 32) {
    throw new Error('SESSION_SECRET must be set to a random string of at least 32 characters.');
  }
  await connectDB();
  // Create/reset the configured admin account automatically on every deployment/start.
  // The password is stored only as a bcrypt hash in MongoDB.
  await seedAdmin();

  const app = express();
  app.disable('x-powered-by');
  // Correct client IPs behind a reverse proxy/load balancer - needed for
  // the rate limiters and secure cookies to behave correctly in production.
  app.set('trust proxy', 1);

  app.use(
    helmet({
      // The kiosk bundle relies on an inline module script + inline styles,
      // so we relax the default CSP just enough for that to keep working,
      // without opening the door to arbitrary third-party scripts.
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:', 'https://api.qrserver.com'],
          fontSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
        },
      },
    })
  );
  app.use(compression());
  app.use(morgan(config.NODE_ENV === 'production' ? 'combined' : 'dev'));
  app.use(express.json({ limit: '8mb' }));
  app.use(express.urlencoded({ extended: true }));
  // Strips any $ / . operators an attacker might slip into JSON bodies,
  // so request data can never be (mis)interpreted as a MongoDB query.
  app.use(mongoSanitize());

  app.use(
    session({
      name: 'khamis.sid',
      secret: config.SESSION_SECRET,
      resave: false,
      saveUninitialized: false,
      store: MongoStore.create({ mongoUrl: config.MONGODB_URI }),
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: config.NODE_ENV === 'production',
        maxAge: 1000 * 60 * 60 * 8, // 8 hours
      },
    })
  );

  // ---- Branded QR image source (same-origin for reliable canvas export) ----
  app.get('/qr-image.png', async (req, res) => {
    try {
      const target = `${req.protocol}://${req.get('host')}/`;
      const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=900x900&format=png&ecc=H&margin=18&data=${encodeURIComponent(target)}`;
      const response = await fetch(qrUrl);
      if (!response.ok) return res.status(502).send('QR image could not be generated');
      res.set('Content-Type', 'image/png');
      res.set('Cache-Control', 'no-store');
      res.send(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      console.error('QR image generation failed:', error.message);
      res.status(502).send('QR image could not be generated');
    }
  });

  // ---- Public QR sharing page ----
  app.get('/share', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.sendFile(path.join(__dirname, 'public', 'share.html'));
  });

  // ---- Public restaurant website ----
  app.get('/', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.sendFile(path.join(__dirname, 'public', 'kiosk.html'));
  });

  app.use(express.static(path.join(__dirname, 'public'), {
    index: false,
    maxAge: config.NODE_ENV === 'production' ? '1h' : 0,
  }));

  // ---- Public read-only API (also used by the kiosk page itself) ----
  app.use('/api', apiRouter);

  // ---- Admin panel (static assets) + its protected API ----
  app.use('/admin', express.static(path.join(__dirname, 'public', 'admin')));
  app.use('/admin/api', adminRouter);

  app.use((req, res) => {
    res.status(404).send('Not found.');
  });

  const server = app.listen(PORT, () => {
    console.log(`Khamis kiosk running: http://localhost:${PORT}`);
    console.log(`Admin panel:          http://localhost:${PORT}/admin`);
  });

  // Close cleanly on a `pm2 restart` / `pm2 stop` / Ctrl-C instead of
  // dropping in-flight requests and DB connections abruptly.
  const mongoose = require('mongoose');
  function shutdown(signal) {
    console.log(`\n[server] ${signal} received, shutting down gracefully...`);
    server.close(() => {
      mongoose.connection.close(false).then(() => {
        console.log('[server] Closed out remaining connections.');
        process.exit(0);
      });
    });
    setTimeout(() => {
      console.error('[server] Forcing shutdown after timeout.');
      process.exit(1);
    }, 10000).unref();
  }
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
