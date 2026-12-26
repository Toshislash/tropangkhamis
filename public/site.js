(() => {
  const grid = document.getElementById('menuGrid');
  const tabs = document.getElementById('categoryTabs');
  const search = document.getElementById('menuSearch');
  const status = document.getElementById('menuStatus');
  const empty = document.getElementById('menuEmpty');
  const menuToggle = document.getElementById('menuToggle');
  const nav = document.getElementById('mainNav');
  let categories = [];
  let selected = 'all';
  let query = '';

  document.getElementById('year').textContent = new Date().getFullYear();
  menuToggle.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.textContent = open ? '×' : '☰';
  });
  nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => nav.classList.remove('open')));
  search.addEventListener('input', e => { query = e.target.value.trim().toLowerCase(); render(); });
  search.addEventListener('keydown', e => { if (e.key === 'Escape') { search.value=''; query=''; render(); } });
  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); search.focus(); }
  });

  const clean = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
  const slug = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g,'-');
  function buildTabs() {
    tabs.innerHTML = '<button class="active" data-category="all">All dishes</button>' +
      categories.map(c => `<button data-category="${clean(c.id)}">${clean(c.title.replace(/\s*MENU\s*$/i,''))}</button>`).join('');
    tabs.querySelectorAll('button').forEach(btn => btn.addEventListener('click', () => {
      selected = btn.dataset.category;
      tabs.querySelectorAll('button').forEach(b => b.classList.toggle('active', b === btn));
      render();
    }));
  }
  function render() {
    const visible = categories.map(cat => ({
      ...cat,
      items: (cat.items || []).filter(item => {
        const text = `${item.name || ''} ${item.desc || ''} ${item.price || ''}`.toLowerCase();
        return !query || text.includes(query);
      })
    })).filter(cat => (selected === 'all' || cat.id === selected) && cat.items.length);
    grid.innerHTML = visible.map(cat => `
      <section class="menu-category">
        <div class="category-title"><h3>${clean(cat.title.replace(/\s*MENU\s*$/i,''))}</h3><span>${cat.items.length} ${cat.items.length === 1 ? 'DISH' : 'DISHES'}${cat.hasFreeRice ? ' · FREE RICE' : ''}</span></div>
        ${cat.items.map(item => `<article class="dish"><div><h4>${clean(item.name)}</h4>${item.desc ? `<p>${clean(item.desc)}</p>` : ''}</div><div class="dish-price">${clean(item.price)}</div></article>`).join('')}
      </section>`).join('');
    empty.hidden = visible.length > 0;
    status.textContent = `${visible.reduce((n,c)=>n+c.items.length,0)} dishes available`;
  }
  async function loadMenu() {
    status.textContent = 'Loading our menu…';
    try {
      const response = await fetch('/api/menu', { headers: { Accept: 'application/json' }, cache: 'no-store' });
      if (!response.ok) throw new Error(`Menu request failed (${response.status})`);
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error('Menu data is not in the expected format.');
      categories = data;
      buildTabs();
      render();
    } catch (error) {
      console.error('[menu]', error);
      status.innerHTML = 'We could not load the menu. <button class="retry-button" id="retryMenu">Try again</button>';
      document.getElementById('retryMenu').addEventListener('click', loadMenu);
    }
  }
  loadMenu();
  // Reflect admin changes without requiring visitors to refresh manually.
  let menuVersion = null;
  async function checkVersion() {
    try {
      const r = await fetch('/api/version', { cache: 'no-store' });
      if (!r.ok) return;
      const d = await r.json();
      if (menuVersion === null) menuVersion = d.version;
      else if (d.version && d.version !== menuVersion) { menuVersion = d.version; await loadMenu(); }
    } catch (_) {}
  }
  setInterval(checkVersion, 15000);
})();
