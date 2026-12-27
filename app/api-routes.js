const express = require('express');
const cache = require('./menu-cache');

const router = express.Router();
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
router.get('/version', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ version: String(cache.getVersion()) });
});

router.get('/health', (req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

module.exports = { router, toUiShape };
