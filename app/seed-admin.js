const bcrypt = require('bcryptjs');
const config = require('../config');
const Admin = require('./admin-model');

async function seedAdmin() {
  const username = String(config.ADMIN_USERNAME || '').toLowerCase().trim();
  const password = String(config.ADMIN_PASSWORD || '');

  if (!username) throw new Error('ADMIN_USERNAME must not be empty.');
  if (password.length < 8) throw new Error('ADMIN_PASSWORD must be at least 8 characters.');

  const existing = await Admin.findOne({ username });
  if (existing) {
    console.log(`[admin] Existing admin account "${username}" retained.`);
    return existing;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const admin = await Admin.create({ username, passwordHash });
  console.log(`[admin] Initial admin account created for "${admin.username}".`);
  return admin;
}

module.exports = seedAdmin;
