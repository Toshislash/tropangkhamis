const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const config = require('../config');
const Admin = require('./admin-model');

async function run() {
  const uri = config.MONGODB_URI;
  const username = (config.ADMIN_USERNAME || 'admin').toLowerCase().trim();
  const password = config.ADMIN_PASSWORD;

  if (!uri) {
    console.error('MONGODB_URI not set in config.js');
    process.exit(1);
  }
  if (!password || password.length < 8) {
    console.error('Set ADMIN_PASSWORD in config.js to at least 8 characters before running this.');
    process.exit(1);
  }

  await mongoose.connect(uri);
  console.log('Connected to MongoDB:', mongoose.connection.name);

  const passwordHash = await bcrypt.hash(password, 12);
  const admin = await Admin.findOneAndUpdate(
    { username },
    { username, passwordHash },
    { upsert: true, new: true }
  );

  console.log(`Admin account ready: username="${admin.username}"`);
  console.log('You can now log in at /admin.');
  console.log('For security, blank out ADMIN_PASSWORD in config.js now.');

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('Failed to create admin:', err);
  process.exit(1);
});
