const mongoose = require('mongoose');
const config = require('../config');

async function connectDB() {
  const uri = config.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI is not set. Add it to config.js.');
    process.exit(1);
  }

  mongoose.set('strictQuery', true);

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10000,
    });
    console.log(`[db] Connected to MongoDB: ${mongoose.connection.name}`);
  } catch (err) {
    console.error('[db] MongoDB connection failed:', err.message);
    process.exit(1);
  }

  mongoose.connection.on('disconnected', () => {
    console.warn('[db] MongoDB disconnected. Mongoose will attempt to reconnect automatically.');
  });
}

module.exports = connectDB;
