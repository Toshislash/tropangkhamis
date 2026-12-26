const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const config = require('../config');
const Category = require('./category-model');

async function run() {
  const uri = config.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI not set in config.js');
    process.exit(1);
  }

  await mongoose.connect(uri);
  console.log('Connected to MongoDB:', mongoose.connection.name);

  const existing = await Category.countDocuments();
  if (existing > 0) {
    console.log(`Database already has ${existing} categories.`);
    console.log('Run with --force to wipe and reseed: node seed/seed.js --force');
    if (!process.argv.includes('--force')) {
      await mongoose.disconnect();
      return;
    }
    await Category.deleteMany({});
    console.log('Existing categories deleted.');
  }

  const raw = fs.readFileSync(path.join(__dirname, 'menu-seed.json'), 'utf8');
  const data = JSON.parse(raw);

  await Category.insertMany(data);
  console.log(`Seeded ${data.length} categories.`);

  await mongoose.disconnect();
  console.log('Done.');
}

run().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
