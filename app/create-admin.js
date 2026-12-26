const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const config = require('../config');
const Admin = require('./admin-model');

async function run() {
  const uri = config.MONGODB_URI;
  const username = String(config.ADMIN_USERNAME || 'admin').toLowerCase().trim();
  const password = config.ADMIN_PASSWORD;

  if (!uri) throw new Error('MONGODB_URI is missing. Configure it on the server before resetting the admin account.');
  if (!password || password.length < 8) {
    throw new Error('ADMIN_PASSWORD must be set to a password of at least 8 characters.');
  }
  if (!username) throw new Error('ADMIN_USERNAME cannot be empty.');

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  console.log('[admin] Connected to MongoDB:', mongoose.connection.name);

  const passwordHash = await bcrypt.hash(password, 12);
  const admin = await Admin.findOneAndUpdate(
    { username },
    { $set: { username, passwordHash } },
    { upsert: true, new: true, runValidators: true }
  );

  console.log(`[admin] Admin account created/updated for username "${admin.username}".`);
  console.log('[admin] Use the configured ADMIN_USERNAME and ADMIN_PASSWORD at /admin.');
}

run()
  .catch((err) => {
    console.error('[admin] Could not reset admin account:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState) await mongoose.disconnect();
  });
