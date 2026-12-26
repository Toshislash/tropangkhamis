// Copy to config.js or set these values as hosting environment variables.
// Never commit real database credentials or passwords.
module.exports = {
  MONGODB_URI: process.env.MONGODB_URI || '',
  PORT: Number(process.env.PORT || 3000),
  NODE_ENV: process.env.NODE_ENV || 'production',
  SESSION_SECRET: process.env.SESSION_SECRET || '',
  ADMIN_USERNAME: process.env.ADMIN_USERNAME || 'admin',
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || '',
};
