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

// ---------- helpers ----------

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

// ---------- boot ----------

(async function init() {
  try {
    const me = await fetch(API + '/me', { credentials: 'same-origin' }).then((r) => r.json());
    if (me.loggedIn) {
      showDashboard(me.username);
      await loadCategories();
    } else {
      showLogin();
    }
  } catch {
    showLogin();
  }
})();

// ---------- login ----------

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginError.textContent = '';
  const username = document.getElementById('loginUsername').value.trim();
  const password = document.getElementById('loginPassword').value;
  try {
    const data = await api('/login', { method: 'POST', body: JSON.stringify({ username, password }) });
    showDashboard(data.username);
    await loadCategories();
  } catch (err) {
    loginError.textContent = err.message;
  }
});

document.getElementById('logoutBtn').addEventListener('click', async () => {
  await api('/logout', { method: 'POST' });
  showLogin();
});

// ---------- change password ----------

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


// ---------- add dish workflow ----------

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

// ---------- add category ----------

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

// ---------- search / filter ----------

searchBox.addEventListener('input', () => {
  searchTerm = searchBox.value.trim().toLowerCase();
  applySearchFilter();
});
categoryFilter.addEventListener('change', applySearchFilter);
visibilityFilter.addEventListener('change', applySearchFilter);

const importButton = document.getElementById('importBackupBtn');
const importFile = document.getElementById('importBackupFile');

importButton.addEventListener('click', () => {
  importFile.value = '';
  importFile.click();
});

importFile.addEventListener('change', async () => {
  const file = importFile.files && importFile.files[0];
  if (!file) return;
  if (file.size > 8 * 1024 * 1024) {
    flash('File is too large. Maximum upload size is 8 MB.', true);
    return;
  }
  if (!file.name.toLowerCase().endsWith('.json')) {
    flash('Please choose a JSON menu backup file.', true);
    return;
  }
  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    flash('This file is not valid JSON.', true);
    return;
  }
  const categories = Array.isArray(parsed) ? parsed : parsed && parsed.categories;
  if (!Array.isArray(categories) || !categories.length) {
    flash('No menu categories found. Expected a JSON array or an object containing categories. Choose a Khamis menu backup JSON.', true);
    return;
  }
  if (categories.some((c) => !c || typeof c !== 'object' || !String(c.title || '').trim() || !Array.isArray(c.items))) {
    flash('Invalid menu structure. Every category needs a title and an items array.', true);
    return;
  }
  const dishes = categories.reduce((n, c) => n + c.items.length, 0);
  const confirmed = confirm(
    `Import ${categories.length} categories and ${dishes} dishes from "${file.name}"?\\n\\nThis REPLACES the current website menu. Export a backup first if you need to keep the current menu.`
  );
  if (!confirmed) return;

  importButton.disabled = true;
  const originalText = importButton.textContent;
  importButton.textContent = 'Uploading…';
  try {
    const result = await api('/import-menu', {
      method: 'POST',
      body: JSON.stringify({ categories }),
    });
    await loadCategories();
    flash(`Menu imported: ${result.categories} categories, ${result.dishes} dishes.`);
  } catch (err) {
    flash(err.message, true);
  } finally {
    importButton.disabled = false;
    importButton.textContent = originalText;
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

// ---------- render ----------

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

// ---------- mutations ----------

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
