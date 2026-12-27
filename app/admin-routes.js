const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const Category = require('./category-model');
const Admin = require('./admin-model');
const Sale = require('./sale-model');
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
const generalLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
});
router.use(generalLimiter);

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
    await Category.deleteMany({});
    await Category.insertMany(normalized);
    cache.invalidate();
    res.json({ ok: true, categories: normalized.length, dishes: totalItems });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not import this menu file.' });
  }
});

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


router.get('/sales/today', async (req, res) => {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const sales = await Sale.find({ soldAt: { $gte: start, $lt: end } }).sort({ soldAt: -1 }).lean();
  const dishTotals = {};
  let total = 0;
  let units = 0;
  for (const sale of sales) {
    total += sale.total;
    for (const item of sale.items) {
      units += item.quantity;
      dishTotals[item.name] = (dishTotals[item.name] || 0) + item.quantity;
    }
  }
  const topDishes = Object.entries(dishTotals).sort((a, b) => b[1] - a[1]).map(([name, quantity]) => ({ name, quantity }));
  res.json({ total, orders: sales.length, units, topDishes, sales });
});


router.get('/sales/analytics', async (req, res) => {
  try {
    const valid = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '');
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
    const week = new Date(now); week.setDate(week.getDate()-6);
    const defaultFrom = `${week.getFullYear()}-${String(week.getMonth()+1).padStart(2,'0')}-${String(week.getDate()).padStart(2,'0')}`;
    const fromValue = req.query.from || defaultFrom, toValue = req.query.to || today;
    if (!valid(fromValue) || !valid(toValue)) return res.status(400).json({ error: 'Choose valid dates.' });
    const [fy,fm,fd] = fromValue.split('-').map(Number), [ty,tm,td] = toValue.split('-').map(Number);
    const start = new Date(fy,fm-1,fd), end = new Date(ty,tm-1,td+1);
    if (start >= end || (end-start)/86400000 > 366) return res.status(400).json({ error: 'Choose a valid range of up to 366 days.' });
    const sales = await Sale.find({ soldAt: { $gte: start, $lt: end } }).sort({ soldAt: 1 }).lean();
    const dishes = new Map(), days = new Map(), hourly = Array.from({length:24},(_,hour)=>({hour,orders:0,revenue:0}));
    let revenue=0, units=0;
    for (const sale of sales) {
      const date = new Date(sale.soldAt), key = `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
      const day = days.get(key) || {date:key,orders:0,revenue:0,units:0};
      day.orders++; day.revenue += Number(sale.total||0);
      const hour=hourly[date.getHours()]; hour.orders++; hour.revenue += Number(sale.total||0);
      revenue += Number(sale.total||0);
      for (const item of sale.items || []) {
        const qty=Number(item.quantity||0), amount=Number(item.lineTotal||0); units+=qty; day.units+=qty;
        const dish=dishes.get(item.name)||{name:item.name,quantity:0,revenue:0}; dish.quantity+=qty; dish.revenue+=amount; dishes.set(item.name,dish);
      }
      days.set(key,day);
    }
    const topDishes=[...dishes.values()].sort((a,b)=>b.quantity-a.quantity), daily=[...days.values()].sort((a,b)=>a.date.localeCompare(b.date));
    const busiestHour=[...hourly].sort((a,b)=>b.orders-a.orders)[0];
    res.json({from:fromValue,to:toValue,revenue,orders:sales.length,units,averageOrder:sales.length?revenue/sales.length:0,topDishes,daily,hourly,busiestHour:busiestHour.orders?busiestHour:null});
  } catch (err) { res.status(500).json({ error: 'Could not load sales analytics.' }); }
});

router.post('/sales', async (req, res) => {
  try {
    const { categoryId, itemId, quantity } = req.body || {};
    const qty = Number(quantity);
    if (!categoryId || !itemId || !Number.isInteger(qty) || qty < 1 || qty > 500) {
      return res.status(400).json({ error: 'Choose a dish and enter a quantity from 1 to 500.' });
    }
    const category = await Category.findById(categoryId);
    if (!category || category.active === false) return res.status(404).json({ error: 'Category not found or unavailable.' });
    const item = category.items.id(itemId);
    if (!item || item.active === false) return res.status(404).json({ error: 'Dish not found or hidden.' });
    const unitPrice = Number(String(item.price).replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(unitPrice) || unitPrice < 0) return res.status(400).json({ error: 'This dish price is not a valid number. Update its menu price first.' });
    const sale = await Sale.create({
      items: [{ name: item.name, quantity: qty, unitPrice, lineTotal: unitPrice * qty }],
      total: unitPrice * qty,
      recordedBy: req.session.username || ''
    });
    res.status(201).json({ ok: true, sale });
  } catch (err) {
    res.status(400).json({ error: 'Could not record this sale.' });
  }
});

module.exports = router;
