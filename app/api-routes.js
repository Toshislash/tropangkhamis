const express = require('express');
const cache = require('./menu-cache');

const router = express.Router();

// Shape categories/items exactly like the original hardcoded UI data,
// filtering out anything an admin has marked inactive/hidden, and
// dropping internal fields (_id, timestamps) the UI never expected.
function toUiShape(categories) {
  return categories
    .filter((c) => c.active !== false)
    .sort((a, b) => a.order - b.order)
    .map((c) => {
      const shaped = {
        id: c.id,
        title: c.title,
        hasFreeRice: !!c.hasFreeRice,
        items: c.items
          .filter((it) => it.active !== false)
          .sort((a, b) => a.order - b.order)
          .map((it) => ({ name: it.name, price: it.price, desc: it.desc })),
      };
      return shaped;
    });
}

// GET /api/menu - public, read-only, used to drive both the kiosk page
// and any other client (e.g. a future app) that wants the live menu.
router.get('/menu', async (req, res) => {
  try {
    const categories = await cache.getCategories();
    const version = String(cache.getVersion());
    res.set('Cache-Control', 'no-cache'); // always revalidate, but ETag makes that cheap
    res.set('ETag', `"${version}"`);
    if (req.headers['if-none-match'] === `"${version}"`) {
      return res.status(304).end();
    }
    res.json(toUiShape(categories));
  } catch (err) {
    console.error('[api] Failed to load menu:', err);
    res.status(500).json({ error: 'Failed to load menu.' });
  }
});

// GET /api/version - tiny, cheap endpoint the kiosk page polls every few
// seconds to know whether it should reload and pick up menu changes.
router.get('/version', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ version: String(cache.getVersion()) });
});

router.get('/health', (req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

module.exports = { router, toUiShape };
