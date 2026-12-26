// A kiosk reloads/polls far more often than an admin edits the menu, so we
// keep the current category list in memory and only hit MongoDB again once
// something actually changes. `version` is bumped on every change so the
// kiosk's auto-refresh poller (see kioskTemplate.js) and HTTP caching can
// cheaply detect "did anything change?" without re-fetching the whole menu.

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
