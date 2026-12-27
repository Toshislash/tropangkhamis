
const Category = require('./category-model');

let cached = null;
let version = Date.now();

async function getCategories() {
  if (!cached) {
    cached = await Category.find({}).lean();
  }
  return cached;
}

function invalidate() {
  cached = null;
  version = Date.now();
}

function getVersion() {
  return version;
}

module.exports = { getCategories, invalidate, getVersion };
