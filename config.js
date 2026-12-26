// Runtime configuration. Set these as environment variables on your host.
module.exports = {
  MONGODB_URI: process.env.MONGODB_URI || '',
  PORT: Number(process.env.PORT || 3000),
  NODE_ENV: process.env.NODE_ENV || 'development',
  SESSION_SECRET: process.env.SESSION_SECRET || '',
  ADMIN_USERNAME: process.env.ADMIN_USERNAME || 'khamis123',
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || 'khamis1234',
};
