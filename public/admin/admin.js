const API = '/admin/api';

const loginScreen = document.getElementById('loginScreen');
const dashboard = document.getElementById('dashboard');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');
const whoami = document.getElementById('whoami');
const statusMsg = document.getElementById('statusMsg');
const categoryList = document.getElementById('categoryList');
const categoryTemplate = document.getElementById('categoryTemplate');
const itemTemplate = document.getElementById('itemTemplate');
const modalBackdrop = document.getElementById('modalBackdrop');
const searchBox = document.getElementById('searchBox');
const categoryFilter = document.getElementById('categoryFilter');
const visibilityFilter = document.getElementById('visibilityFilter');

let categoriesCache = [];
let searchTerm = '';

async function api(path, options = {}) {
  const res = await fetch(API + path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (res.status === 401 && path !== '/login') {
    showLogin();
    throw new Error('Your admin session has expired. Please log in again.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function flash(msg, isError = false) {
  statusMsg.textContent = msg;
  statusMsg.style.color = isError ? 'var(--danger)' : 'var(--muted)';
  clearTimeout(flash._t);
  flash._t = setTimeout(() => (statusMsg.textContent = ''), 2500);
}

function showLogin() {
  loginScreen.classList.remove('hidden');
  dashboard.classList.add('hidden');
}
function showDashboard(username) {
  loginScreen.classList.add('hidden');
  dashboard.classList.remove('hidden');
  whoami.textContent = username || '';
}
function openModal(modal) {
  document.querySelectorAll('.modal').forEach((m) => m.classList.add('hidden'));
  modal.classList.remove('hidden');
  modalBackdrop.classList.remove('hidden');
}
function closeModals() {
  modalBackdrop.classList.add('hidden');
}

(async function init() {
  try {
    const me = await fetch(API + '/me', { credentials: 'same-origin' }).then((r) => r.json());
    if (me.loggedIn) {
      showDashboard(me.username);
      await loadCategories();
      await loadSales();
      await loadAnalytics();
    } else {
      showLogin();
    }
  } catch {
    showLogin();
  }
})();

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginError.textContent = '';
  const username = document.getElementById('loginUsername').value.trim();
  const password = document.getElementById('loginPassword').value;
  try {
    const data = await api('/login', { method: 'POST', body: JSON.stringify({ username, password }) });
    showDashboard(data.username);
    await loadCategories();
    await loadSales();
    await loadAnalytics();
  } catch (err) {
    loginError.textContent = err.message;
  }
});

document.getElementById('logoutBtn').addEventListener('click', async () => {
  await api('/logout', { method: 'POST' });
  showLogin();
});

document.getElementById('changePwBtn').addEventListener('click', () => {
  document.getElementById('changePwError').textContent = '';
  document.getElementById('curPw').value = '';
  document.getElementById('newPw').value = '';
  openModal(document.getElementById('changePwModal'));
});

document.getElementById('changePwSave').addEventListener('click', async () => {
  const currentPassword = document.getElementById('curPw').value;
  const newPassword = document.getElementById('newPw').value;
  try {
    await api('/change-password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) });
    closeModals();
    flash('Password updated.');
  } catch (err) {
    document.getElementById('changePwError').textContent = err.message;
  }
});

const dishCategorySelect = document.getElementById('dishCategory');
const newDishCategoryFields = document.getElementById('newDishCategoryFields');
const dishNewCategoryTitle = document.getElementById('dishNewCategoryTitle');
const dishNewCategoryId = document.getElementById('dishNewCategoryId');

function slugify(value) {
  return value.toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function populateDishCategories() {
  dishCategorySelect.innerHTML = '';
  categoriesCache.forEach((cat) => {
    const option = document.createElement('option');
    option.value = cat._id;
    option.textContent = cat.title;
    dishCategorySelect.appendChild(option);
  });
  const createOption = document.createElement('option');
  createOption.value = '__create__';
  createOption.textContent = '+ Create a new category';
  dishCategorySelect.appendChild(createOption);
  newDishCategoryFields.classList.toggle('hidden', dishCategorySelect.value !== '__create__');
}

document.getElementById('addDishBtn').addEventListener('click', async () => {
  try {
    if (!categoriesCache.length) await loadCategories();
    document.getElementById('addDishError').textContent = '';
    document.getElementById('dishName').value = '';
    document.getElementById('dishPrice').value = '';
    document.getElementById('dishDesc').value = '';
    dishNewCategoryTitle.value = '';
    dishNewCategoryId.value = '';
    delete dishNewCategoryId.dataset.edited;
    document.getElementById('dishNewCategoryFreeRice').checked = false;
    populateDishCategories();
    openModal(document.getElementById('addDishModal'));
  } catch (err) {
    flash(err.message, true);
  }
});

dishCategorySelect.addEventListener('change', () => {
  newDishCategoryFields.classList.toggle('hidden', dishCategorySelect.value !== '__create__');
});

dishNewCategoryTitle.addEventListener('input', () => {
  if (!dishNewCategoryId.dataset.edited) {
    dishNewCategoryId.value = slugify(dishNewCategoryTitle.value);
  }
});
dishNewCategoryId.addEventListener('input', () => {
  dishNewCategoryId.dataset.edited = 'true';
});

document.getElementById('saveDishBtn').addEventListener('click', async () => {
  const error = document.getElementById('addDishError');
  error.textContent = '';
  const name = document.getElementById('dishName').value.trim();
  const price = document.getElementById('dishPrice').value.trim();
  const desc = document.getElementById('dishDesc').value.trim();
  if (!name || !price) {
    error.textContent = 'Enter the dish name and price.';
    return;
  }

  const saveButton = document.getElementById('saveDishBtn');
  saveButton.disabled = true;
  try {
    let categoryId = dishCategorySelect.value;
    if (categoryId === '__create__') {
      const title = dishNewCategoryTitle.value.trim();
      const id = slugify(dishNewCategoryId.value);
      if (!title || !id) throw new Error('Enter a name and ID for the new category.');
      const created = await api('/categories', {
        method: 'POST',
        body: JSON.stringify({
          id,
          title,
          hasFreeRice: document.getElementById('dishNewCategoryFreeRice').checked,
        }),
      });
      categoryId = created._id;
    }
    if (!categoryId) throw new Error('Select a category first.');

    await api(`/categories/${categoryId}/items`, {
      method: 'POST',
      body: JSON.stringify({ name, price, desc }),
    });
    closeModals();
    flash('Dish saved successfully.');
    await loadCategories();
  } catch (err) {
    error.textContent = err.message;
  } finally {
    saveButton.disabled = false;
  }
});

document.getElementById('addCategoryBtn').addEventListener('click', () => {
  document.getElementById('newCatError').textContent = '';
  document.getElementById('newCatId').value = '';
  document.getElementById('newCatTitle').value = '';
  document.getElementById('newCatFreeRice').checked = false;
  openModal(document.getElementById('addCategoryModal'));
});

document.getElementById('newCatSave').addEventListener('click', async () => {
  const id = document.getElementById('newCatId').value.trim();
  const title = document.getElementById('newCatTitle').value.trim();
  const hasFreeRice = document.getElementById('newCatFreeRice').checked;
  try {
    await api('/categories', { method: 'POST', body: JSON.stringify({ id, title, hasFreeRice }) });
    closeModals();
    flash('Category created.');
    await loadCategories();
  } catch (err) {
    document.getElementById('newCatError').textContent = err.message;
  }
});

modalBackdrop.addEventListener('click', (e) => {
  if (e.target === modalBackdrop || e.target.hasAttribute('data-close')) closeModals();
});

searchBox.addEventListener('input', () => {
  searchTerm = searchBox.value.trim().toLowerCase();
  applySearchFilter();
});
categoryFilter.addEventListener('change', applySearchFilter);
visibilityFilter.addEventListener('change', applySearchFilter);

const importFile = document.getElementById('importBackupFile');

importFile.addEventListener('change', async () => {
  const file = importFile.files && importFile.files[0];
  if (!file) return;

  const inputLabel = importFile.closest('.import-file-label');
  const originalLabel = inputLabel ? inputLabel.childNodes[0].textContent : '↑ Choose JSON Menu File';
  const setLabel = (value) => {
    if (inputLabel && inputLabel.childNodes[0]) inputLabel.childNodes[0].textContent = value;
  };

  if (file.size > 8 * 1024 * 1024) {
    flash('File is too large. Maximum upload size is 8 MB.', true);
    importFile.value = '';
    return;
  }
  if (!file.name.toLowerCase().endsWith('.json')) {
    flash('Choose a .json file from your phone or computer.', true);
    importFile.value = '';
    return;
  }

  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch (err) {
    flash('Cannot read this file as JSON. Please choose a valid .json file.', true);
    importFile.value = '';
    return;
  }
  const categories =
    Array.isArray(parsed) ? parsed :
    parsed && Array.isArray(parsed.categories) ? parsed.categories :
    parsed && parsed.menu && Array.isArray(parsed.menu.categories) ? parsed.menu.categories :
    parsed && Array.isArray(parsed.data) ? parsed.data : null;

  if (!Array.isArray(categories) || !categories.length) {
    flash('No menu categories found. JSON must contain categories with dishes/items.', true);
    importFile.value = '';
    return;
  }
  if (categories.some((c) => !c || typeof c !== 'object' || !String(c.title || c.name || '').trim() || !Array.isArray(c.items || c.dishes))) {
    flash('Menu format not recognized. Each category needs a title/name and an items/dishes array.', true);
    importFile.value = '';
    return;
  }

  const normalizedCategories = categories.map((c) => ({
    ...c,
    title: c.title || c.name,
    items: (c.items || c.dishes).map((item) => ({
      ...item,
      name: item.name || item.title,
      price: item.price ?? item.amount ?? '',
      desc: item.desc || item.description || '',
    })),
  }));

  const dishes = normalizedCategories.reduce((n, c) => n + c.items.length, 0);
  const confirmed = confirm(
    `Import ${normalizedCategories.length} categories and ${dishes} dishes from "${file.name}"?\\n\\nThis REPLACES the current website menu. Export a backup first if you need to keep the current menu.`
  );
  if (!confirmed) {
    importFile.value = '';
    return;
  }

  importFile.disabled = true;
  setLabel('Importing menu…');
  flash(`Reading ${file.name}…`);
  try {
    const result = await api('/import-menu', {
      method: 'POST',
      body: JSON.stringify({ categories: normalizedCategories }),
    });
    await loadCategories();
    flash(`Success! Imported ${result.categories} categories and ${result.dishes} dishes.`);
  } catch (err) {
    flash(`Import failed: ${err.message}`, true);
  } finally {
    importFile.disabled = false;
    setLabel(originalLabel);
    importFile.value = '';
  }
});

document.getElementById('exportBackupBtn').addEventListener('click', () => {
  const backup = { app: 'KhamisWeb menu backup', exportedAt: new Date().toISOString(), categories: categoriesCache };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `khamis-menu-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  flash('Menu backup exported.');
});

function applySearchFilter() {
  const selectedCategory = categoryFilter.value;
  const visibility = visibilityFilter.value;
  const cards = categoryList.querySelectorAll('.category-card');
  cards.forEach((card) => {
    const categoryMatches = !selectedCategory || card.dataset.id === selectedCategory;
    const title = card.querySelector('.category-title').value.toLowerCase();
    let matchingItems = 0;
    card.querySelectorAll('.item-row').forEach((row) => {
      const name = row.querySelector('.item-name').value.toLowerCase();
      const desc = row.querySelector('.item-desc').value.toLowerCase();
      const price = row.querySelector('.item-price').value.toLowerCase();
      const active = row.querySelector('.item-active-toggle').checked;
      const textMatches = !searchTerm || title.includes(searchTerm) || name.includes(searchTerm) ||
        desc.includes(searchTerm) || price.includes(searchTerm);
      const visibilityMatches = visibility === 'all' ||
        (visibility === 'visible' && active) || (visibility === 'hidden' && !active);
      const show = textMatches && visibilityMatches;
      row.hidden = !show;
      if (show) matchingItems += 1;
    });
    const showCategory = categoryMatches && (!searchTerm || title.includes(searchTerm) || matchingItems > 0) &&
      (visibility === 'all' || matchingItems > 0);
    card.classList.toggle('search-hidden', !showCategory);
  });
}

async function loadCategories() {
  categoriesCache = await api('/categories');
  renderCategories();
}

function renderCategories() {
  categoryList.innerHTML = '';
  const sorted = [...categoriesCache].sort((a, b) => a.order - b.order);
  const previousFilter = categoryFilter.value;
  categoryFilter.innerHTML = '<option value="">All categories</option>';
  sorted.forEach((cat) => {
    const option = document.createElement('option');
    option.value = cat._id;
    option.textContent = cat.title;
    categoryFilter.appendChild(option);
  });
  if (sorted.some((cat) => cat._id === previousFilter)) categoryFilter.value = previousFilter;
  sorted.forEach((cat, idx) => {
    const node = categoryTemplate.content.cloneNode(true);
    const card = node.querySelector('.category-card');
    card.dataset.id = cat._id;

    const titleInput = node.querySelector('.category-title');
    titleInput.value = cat.title;
    titleInput.addEventListener('change', () => saveCategory(cat._id, { title: titleInput.value }));
    const categoryCount = node.querySelector('.category-count');
    const visibleCount = cat.items.filter((item) => item.active !== false).length;
    categoryCount.textContent = `${cat.items.length} dishes · ${visibleCount} visible`;
    const collapseButton = node.querySelector('.collapse-category');
    collapseButton.addEventListener('click', () => {
      const collapsed = card.classList.toggle('is-collapsed');
      collapseButton.textContent = collapsed ? '+' : '−';
      collapseButton.setAttribute('aria-expanded', String(!collapsed));
      collapseButton.title = collapsed ? 'Expand category' : 'Collapse category';
    });

    const freeRice = node.querySelector('.free-rice-toggle');
    freeRice.checked = !!cat.hasFreeRice;
    freeRice.addEventListener('change', () => saveCategory(cat._id, { hasFreeRice: freeRice.checked }));

    const active = node.querySelector('.active-toggle');
    active.checked = cat.active !== false;
    const archiveButton = node.querySelector('.delete-category');
    archiveButton.textContent = active.checked ? 'Archive' : 'Archived';
    active.addEventListener('change', async () => {
      await saveCategory(cat._id, { active: active.checked });
      archiveButton.textContent = active.checked ? 'Archive' : 'Archived';
      flash(active.checked ? 'Category restored.' : 'Category archived. Dishes are safe.');
      applySearchFilter();
    });

    node.querySelector('.delete-category').addEventListener('click', async () => {
      if (!active.checked) return flash('This category is already archived.');
      if (!confirm(`Archive "${cat.title}"? All dishes stay saved and can be restored using Visible.`)) return;
      await saveCategory(cat._id, { active: false });
      await loadCategories();
      flash('Category archived. No dishes were deleted.');
    });

    node.querySelector('.move-up').addEventListener('click', () => moveCategory(idx, -1, sorted));
    node.querySelector('.move-down').addEventListener('click', () => moveCategory(idx, 1, sorted));

    const itemsContainer = node.querySelector('.items');
    const sortedItems = [...cat.items].sort((a, b) => a.order - b.order);
    sortedItems.forEach((item, iidx) => {
      itemsContainer.appendChild(renderItem(cat._id, item, iidx, sortedItems));
    });

    node.querySelector('.add-item').addEventListener('click', async () => {
      await api(`/categories/${cat._id}/items`, {
        method: 'POST',
        body: JSON.stringify({ name: 'NEW ITEM', price: '0 SAR ONLY', desc: '' }),
      });
      flash('Item added.');
      await loadCategories();
    });

    categoryList.appendChild(node);
  });

  applySearchFilter();
}

function renderItem(catId, item, idx, siblings) {
  const node = itemTemplate.content.cloneNode(true);
  const row = node.querySelector('.item-row');
  row.dataset.id = item._id;

  const nameInput = node.querySelector('.item-name');
  const priceInput = node.querySelector('.item-price');
  const descInput = node.querySelector('.item-desc');
  const activeToggle = node.querySelector('.item-active-toggle');

  nameInput.value = item.name;
  priceInput.value = item.price;
  descInput.value = item.desc || '';
  activeToggle.checked = item.active !== false;
  const hideButton = node.querySelector('.delete-item');
  hideButton.textContent = activeToggle.checked ? 'Hide' : 'Hidden';

  const save = () =>
    saveItem(catId, item._id, {
      name: nameInput.value,
      price: priceInput.value,
      desc: descInput.value,
      active: activeToggle.checked,
    });

  nameInput.addEventListener('change', save);
  priceInput.addEventListener('change', save);
  descInput.addEventListener('change', save);
  activeToggle.addEventListener('change', async () => {
    await save();
    hideButton.textContent = activeToggle.checked ? 'Hide' : 'Hidden';
    flash(activeToggle.checked ? 'Dish restored.' : 'Dish hidden. It is still saved.');
    applySearchFilter();
  });

  node.querySelector('.delete-item').addEventListener('click', async () => {
    if (!activeToggle.checked) return flash('This dish is already hidden. Use Visible to restore it.');
    if (!confirm(`Hide "${item.name}" from the kiosk? It will remain saved and can be restored.`)) return;
    await saveItem(catId, item._id, { active: false });
    await loadCategories();
    flash('Dish hidden, not deleted.');
  });

  node.querySelector('.move-up').addEventListener('click', () => moveItem(catId, idx, -1, siblings));
  node.querySelector('.move-down').addEventListener('click', () => moveItem(catId, idx, 1, siblings));

  return node;
}

async function saveCategory(id, patch) {
  try {
    await api(`/categories/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
    flash('Saved.');
  } catch (err) {
    flash(err.message, true);
  }
}

async function saveItem(catId, itemId, patch) {
  try {
    await api(`/categories/${catId}/items/${itemId}`, { method: 'PATCH', body: JSON.stringify(patch) });
    flash('Saved.');
  } catch (err) {
    flash(err.message, true);
  }
}

async function moveCategory(idx, dir, sorted) {
  const otherIdx = idx + dir;
  if (otherIdx < 0 || otherIdx >= sorted.length) return;
  const a = sorted[idx];
  const b = sorted[otherIdx];
  await Promise.all([
    api(`/categories/${a._id}`, { method: 'PATCH', body: JSON.stringify({ order: b.order }) }),
    api(`/categories/${b._id}`, { method: 'PATCH', body: JSON.stringify({ order: a.order }) }),
  ]);
  await loadCategories();
}

async function moveItem(catId, idx, dir, siblings) {
  const otherIdx = idx + dir;
  if (otherIdx < 0 || otherIdx >= siblings.length) return;
  const a = siblings[idx];
  const b = siblings[otherIdx];
  await Promise.all([
    api(`/categories/${catId}/items/${a._id}`, { method: 'PATCH', body: JSON.stringify({ order: b.order }) }),
    api(`/categories/${catId}/items/${b._id}`, { method: 'PATCH', body: JSON.stringify({ order: a.order }) }),
  ]);
  await loadCategories();
}

const saleDish = document.getElementById('saleDish');
const saleQuantity = document.getElementById('saleQuantity');
const salePreview = document.getElementById('salePreview');
function priceNumber(value) {
  const number = Number(String(value || '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(number) ? number : 0;
}
function populateSaleDishes() {
  saleDish.innerHTML = '';
  categoriesCache.filter(category => category.active !== false).forEach(category => {
    (category.items || []).filter(item => item.active !== false).forEach(item => {
      const option = document.createElement('option');
      option.value = JSON.stringify({ categoryId: category._id, itemId: item._id, price: priceNumber(item.price) });
      option.textContent = `${item.name} — ${item.price}`;
      saleDish.appendChild(option);
    });
  });
  updateSalePreview();
}
function updateSalePreview() {
  if (!saleDish || !saleDish.value) {
    salePreview.textContent = 'No available dishes. Add or make a dish visible first.';
    return;
  }
  const selected = JSON.parse(saleDish.value);
  const quantity = Math.max(1, Number(saleQuantity.value) || 1);
  salePreview.textContent = `Total: SAR ${(selected.price * quantity).toFixed(2)}`;
}
async function loadSales() {
  try {
    const data = await api('/sales/today');
    document.getElementById('salesTotal').textContent = `SAR ${Number(data.total || 0).toFixed(2)}`;
    document.getElementById('salesOrders').textContent = data.orders || 0;
    document.getElementById('salesUnits').textContent = data.units || 0;
    const top = document.getElementById('topDishes');
    top.replaceChildren();
    (data.topDishes || []).slice(0, 6).forEach(dish => {
      const row = document.createElement('div');
      row.className = 'sales-row';
      const name = document.createElement('span');
      const count = document.createElement('strong');
      name.textContent = dish.name;
      count.textContent = `${dish.quantity} sold`;
      row.append(name, count);
      top.appendChild(row);
    });
    if (!top.children.length) top.textContent = 'No sales recorded yet.';
    const recent = document.getElementById('recentSales');
    recent.replaceChildren();
    (data.sales || []).slice(0, 6).forEach(sale => {
      const row = document.createElement('div');
      row.className = 'sales-row';
      const label = document.createElement('span');
      const amount = document.createElement('strong');
      const first = sale.items && sale.items[0];
      label.textContent = `${first ? first.name : 'Sale'}${first && first.quantity > 1 ? ` ×${first.quantity}` : ''}`;
      amount.textContent = `SAR ${Number(sale.total || 0).toFixed(2)}`;
      row.append(label, amount);
      recent.appendChild(row);
    });
    if (!recent.children.length) recent.textContent = 'No sales recorded yet.';
  } catch (error) {
    flash(error.message, true);
  }
}
document.getElementById('recordSaleBtn').addEventListener('click', () => {
  document.getElementById('saleError').textContent = '';
  saleQuantity.value = '1';
  populateSaleDishes();
  openModal(document.getElementById('recordSaleModal'));
});
saleDish.addEventListener('change', updateSalePreview);
saleQuantity.addEventListener('input', updateSalePreview);
document.getElementById('saveSaleBtn').addEventListener('click', async () => {
  try {
    if (!saleDish.value) throw new Error('Please add and select a visible dish first.');
    const selected = JSON.parse(saleDish.value);
    const quantity = Number(saleQuantity.value);
    const button = document.getElementById('saveSaleBtn');
    button.disabled = true;
    await api('/sales', { method: 'POST', body: JSON.stringify({ ...selected, quantity }) });
    closeModals();
    flash('Sale recorded successfully.');
    await loadSales();
  } catch (error) {
    document.getElementById('saleError').textContent = error.message;
  } finally {
    document.getElementById('saveSaleBtn').disabled = false;
  }
});

const analyticsFrom = document.getElementById('analyticsFrom');
const analyticsTo = document.getElementById('analyticsTo');
const analyticsCurrency = value => `SAR ${Number(value || 0).toFixed(2)}`;
function analyticsDate(date) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`; }
function initializeAnalyticsDates() { const today=new Date(), week=new Date(today); week.setDate(week.getDate()-6); analyticsFrom.value=analyticsDate(week); analyticsTo.value=analyticsDate(today); }
function renderDailyAnalytics(rows) {
  const target=document.getElementById('dailyAnalytics'); target.replaceChildren();
  if (!rows.length) { target.textContent='No sales in this period.'; return; }
  const max=Math.max(...rows.map(row=>Number(row.revenue)),1);
  rows.forEach(row=>{ const line=document.createElement('div'); line.className='analytics-bar-row'; const label=document.createElement('span'); label.textContent=row.date.slice(5); const track=document.createElement('div'); track.className='analytics-bar-track'; const fill=document.createElement('div'); fill.className='analytics-bar-fill'; fill.style.width=`${Math.max(2,Number(row.revenue)/max*100)}%`; track.appendChild(fill); const value=document.createElement('strong'); value.textContent=analyticsCurrency(row.revenue); line.append(label,track,value); target.appendChild(line); });
}
function renderAnalyticsList(id,rows,key,format) {
  const target=document.getElementById(id); target.replaceChildren(); if (!rows.length) { target.textContent='No sales in this period.'; return; }
  rows.forEach((row,index)=>{ const line=document.createElement('div'); line.className='analytics-rank-row'; const name=document.createElement('span'); name.textContent=`${index+1}. ${row.name||row.label}`; const value=document.createElement('strong'); value.textContent=format(row[key]); line.append(name,value); target.appendChild(line); });
}
async function loadAnalytics() {
  const error=document.getElementById('analyticsError'); error.textContent='';
  if (!analyticsFrom.value || !analyticsTo.value || analyticsFrom.value>analyticsTo.value) { error.textContent='Please choose a valid date range.'; return; }
  try {
    const data=await api(`/sales/analytics?from=${encodeURIComponent(analyticsFrom.value)}&to=${encodeURIComponent(analyticsTo.value)}`);
    document.getElementById('analyticsRevenue').textContent=analyticsCurrency(data.revenue); document.getElementById('analyticsOrders').textContent=Number(data.orders||0).toLocaleString(); document.getElementById('analyticsUnits').textContent=Number(data.units||0).toLocaleString(); document.getElementById('analyticsAverage').textContent=analyticsCurrency(data.averageOrder);
    renderDailyAnalytics(data.daily||[]); renderAnalyticsList('dishAnalytics',(data.topDishes||[]).slice(0,8),'quantity',value=>`${value} sold`);
    const busyHours=(data.hourly||[]).filter(row=>row.orders).sort((a,b)=>b.orders-a.orders).slice(0,6).map(row=>({label:`${String(row.hour).padStart(2,'0')}:00`,orders:row.orders}));
    renderAnalyticsList('hourAnalytics',busyHours,'orders',value=>`${value} orders`);
    document.getElementById('busiestHour').textContent=data.busiestHour?`Busiest hour: ${String(data.busiestHour.hour).padStart(2,'0')}:00 (${data.busiestHour.orders} orders)`:'';
  } catch(err) { error.textContent=err.message; }
}
initializeAnalyticsDates(); document.getElementById('analyticsApply').addEventListener('click',loadAnalytics);

document.querySelectorAll('.admin-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.admin-tab').forEach(item => item.classList.toggle('active', item === tab));
    document.querySelectorAll('.tab-panel').forEach(panel => panel.classList.toggle('active', panel.id === `tab-${tab.dataset.tab}`));
  });
});
document.getElementById('recordSaleBtnSales').addEventListener('click', () => {
  document.getElementById('recordSaleBtn').click();
});
