const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const config = require('../config');
const Category = require('./category-model');

async function run() {
  if (!config.MONGODB_URI) throw new Error('MONGODB_URI is missing. Set it in the hosting environment.');
  await mongoose.connect(config.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
  console.log(`[seed] Connected to database: ${mongoose.connection.name}`);

  const seedPath = path.join(__dirname, 'menu-seed.json');
  const seed = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
  if (!Array.isArray(seed) || !seed.length) throw new Error('menu-seed.json is empty or invalid.');

  if (process.argv.includes('--force')) {
    console.warn('[seed] --force selected: replacing all menu categories and dishes.');
    await Category.deleteMany({});
    await Category.insertMany(seed);
    console.log(`[seed] Replaced menu with ${seed.length} categories and ${seed.reduce((n,c)=>n+c.items.length,0)} dishes.`);
    return;
  }

  // Safe default: fill missing categories and missing dishes without overwriting
  // edits already made by the restaurant admin.
  let addedCategories = 0;
  let addedItems = 0;
  for (const source of seed) {
    let category = await Category.findOne({ id: source.id });
    if (!category) {
      await Category.create(source);
      addedCategories++;
      addedItems += source.items.length;
      continue;
    }

    const known = new Set(category.items.map(item => item.name.trim().toLowerCase()));
    for (const item of source.items) {
      if (!known.has(item.name.trim().toLowerCase())) {
        category.items.push(item);
        addedItems++;
      }
    }
    await category.save();
  }

  const totalCategories = await Category.countDocuments();
  const totals = await Category.aggregate([
    { $unwind: '$items' }, { $count: 'count' }
  ]);
  console.log(`[seed] Complete. Added ${addedCategories} categories and ${addedItems} missing dishes.`);
  console.log(`[seed] Database now contains ${totalCategories} categories and ${(totals[0] && totals[0].count) || 0} dishes.`);
  console.log('[seed] Existing category titles, prices, descriptions, and visibility were preserved.');
}

run()
  .catch(err => { console.error('[seed] Failed:', err.message); process.exitCode = 1; })
  .finally(async () => { if (mongoose.connection.readyState) await mongoose.disconnect(); });
