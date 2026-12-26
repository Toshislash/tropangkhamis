const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const Category = require('./category-model');
const Admin = require('./admin-model');
const cache = require('./menu-cache');
const { requireAdmin } = require('./auth');

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: { error: 'Too many login attempts. Try again in 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// A broader limiter across the whole admin API guards against a stolen
// session or a buggy script hammering the database.
const generalLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
});
router.use(generalLimiter);

// ---------- Auth ----------

router.post('/login', loginLimiter, async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required.' });
  }

  const admin = await Admin.findOne({ username: String(username).toLowerCase().trim() });
  if (!admin) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }

  const ok = await bcrypt.compare(password, admin.passwordHash);
  if (!ok) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }

  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ error: 'Login failed, please retry.' });
    req.session.adminId = admin._id.toString();
    req.session.username = admin.username;
    res.json({ ok: true, username: admin.username });
  });
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('khamis.sid');
    res.json({ ok: true });
  });
});

router.get('/me', (req, res) => {
  if (req.session && req.session.adminId) {
    return res.json({ loggedIn: true, username: req.session.username });
  }
  res.json({ loggedIn: false });
});

// Everything below requires a valid admin session
router.use(requireAdmin);

router.post('/change-password', async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword || newPassword.length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters.' });
  }
  const admin = await Admin.findById(req.session.adminId);
  if (!admin) return res.status(401).json({ error: 'Session invalid.' });

  const ok = await bcrypt.compare(currentPassword, admin.passwordHash);
  if (!ok) return res.status(401).json({ error: 'Current password is incorrect.' });

  admin.passwordHash = await bcrypt.hash(newPassword, 12);
  await admin.save();
  res.json({ ok: true });
});

// ---------- Import an existing menu backup ----------
router.post('/import-menu', async (req, res) => {
  try {
    const incoming = Array.isArray(req.body) ? req.body : req.body && (req.body.categories || (req.body.menu && req.body.menu.categories) || req.body.data);
    if (!Array.isArray(incoming) || incoming.length === 0) {
      return res.status(400).json({ error: 'Invalid menu file. Expected a JSON array or an exported backup with a categories array.' });
    }
    if (incoming.length > 100) {
      return res.status(400).json({ error: 'Menu file contains too many categories (maximum 100).' });
    }

    const seen = new Set();
    const normalized = incoming.map((raw, index) => {
      const title = String(raw.title || raw.name || '').trim();
      const id = String(raw.id || title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')).trim().toLowerCase();
      if (!title || !id || !/^[a-z0-9-]+$/.test(id)) {
        throw new Error(`Category ${index + 1} needs a valid title and ID.`);
      }
      if (seen.has(id)) throw new Error(`Duplicate category ID: ${id}`);
      seen.add(id);
      const rawItems = Array.isArray(raw.items) ? raw.items : (Array.isArray(raw.dishes) ? raw.dishes : []);
      if (rawItems.length > 1000) throw new Error(`Category "${title}" has too many dishes.`);
      const items = rawItems.map((item, itemIndex) => {
        const name = String(item.name || item.title || '').trim();
        const price = String(item.price ?? item.amount ?? '').trim();
        if (!name || !price) throw new Error(`Dish ${itemIndex + 1} in "${title}" needs a name and price.`);
        return {
          name, price,
          desc: String(item.desc || item.description || '').trim(),
          order: Number.isFinite(Number(item.order)) ? Number(item.order) : itemIndex,
          active: item.active !== false,
        };
      });
      return {
        id, title,
        hasFreeRice: !!raw.hasFreeRice,
        order: Number.isFinite(Number(raw.order)) ? Number(raw.order) : index,
        active: raw.active !== false,
        items,
      };
    });

    const totalItems = normalized.reduce((sum, category) => sum + category.items.length, 0);
    if (totalItems > 5000) return res.status(400).json({ error: 'Menu file exceeds 5,000 dishes.' });

    // Explicit import replaces the current menu. All validation happens first,
    // so malformed uploads never erase the existing menu.
    await Category.deleteMany({});
    await Category.insertMany(normalized);
    cache.invalidate();
    res.json({ ok: true, categories: normalized.length, dishes: totalItems });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not import this menu file.' });
  }
});

// ---------- Categories ----------

router.get('/categories', async (req, res) => {
  const categories = await Category.find({}).sort({ order: 1 }).lean();
  res.json(categories);
});

router.post('/categories', async (req, res) => {
  try {
    const { id, title, hasFreeRice, order } = req.body || {};
    if (!id || !title) return res.status(400).json({ error: 'id and title are required.' });

    const maxOrder = await Category.countDocuments();
    const category = await Category.create({
      id: String(id).trim().toLowerCase(),
      title: String(title).trim(),
      hasFreeRice: !!hasFreeRice,
      order: Number.isFinite(order) ? order : maxOrder,
      items: [],
    });
    cache.invalidate();
    res.status(201).json(category);
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: 'A category with that id already exists.' });
    console.error(err);
    res.status(500).json({ error: 'Failed to create category.' });
  }
});

router.patch('/categories/:catId', async (req, res) => {
  const { title, hasFreeRice, order, active } = req.body || {};
  const update = {};
  if (title !== undefined) update.title = String(title).trim();
  if (hasFreeRice !== undefined) update.hasFreeRice = !!hasFreeRice;
  if (order !== undefined) update.order = order;
  if (active !== undefined) update.active = !!active;

  const category = await Category.findByIdAndUpdate(req.params.catId, update, { new: true });
  if (!category) return res.status(404).json({ error: 'Category not found.' });
  cache.invalidate();
  res.json(category);
});

router.delete('/categories/:catId', async (req, res) => {
  const category = await Category.findByIdAndDelete(req.params.catId);
  if (!category) return res.status(404).json({ error: 'Category not found.' });
  cache.invalidate();
  res.json({ ok: true });
});

// ---------- Items (nested inside a category) ----------

router.post('/categories/:catId/items', async (req, res) => {
  const { name, price, desc } = req.body || {};
  if (!name || !price) return res.status(400).json({ error: 'name and price are required.' });

  const category = await Category.findById(req.params.catId);
  if (!category) return res.status(404).json({ error: 'Category not found.' });

  category.items.push({
    name: String(name).trim(),
    price: String(price).trim(),
    desc: desc ? String(desc).trim() : '',
    order: category.items.length,
  });
  await category.save();
  cache.invalidate();
  res.status(201).json(category);
});

router.patch('/categories/:catId/items/:itemId', async (req, res) => {
  const { name, price, desc, order, active } = req.body || {};
  const category = await Category.findById(req.params.catId);
  if (!category) return res.status(404).json({ error: 'Category not found.' });

  const item = category.items.id(req.params.itemId);
  if (!item) return res.status(404).json({ error: 'Item not found.' });

  if (name !== undefined) item.name = String(name).trim();
  if (price !== undefined) item.price = String(price).trim();
  if (desc !== undefined) item.desc = String(desc).trim();
  if (order !== undefined) item.order = order;
  if (active !== undefined) item.active = !!active;

  await category.save();
  cache.invalidate();
  res.json(category);
});

router.delete('/categories/:catId/items/:itemId', async (req, res) => {
  const category = await Category.findById(req.params.catId);
  if (!category) return res.status(404).json({ error: 'Category not found.' });

  const item = category.items.id(req.params.itemId);
  if (!item) return res.status(404).json({ error: 'Item not found.' });

  item.deleteOne();
  await category.save();
  cache.invalidate();
  res.json(category);
});

module.exports = router;
