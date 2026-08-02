'use strict';

// =============================================
// CONFIG
// =============================================
const API_BASE   = 'https://jalasaptreg-awb8fhg8edgpghfe.southafricanorth-01.azurewebsites.net';
const API_TOKEN  = () => localStorage.getItem('jalsa_jwt') || '';

// =============================================
// BADGE CONFIG (same as adult dashboard)
// =============================================
const EVENT_TITLE_PT = '24ª Jalsa Salana';
const EVENT_TITLE_EN = '24th Jalsa Salana';
const EVENT_COUNTRY  = 'Portugal';

const CAT_COLORS = {
  Khuddam:    { bg: '#0059a0', dark: '#003f7a' },
  Lajna:      { bg: '#8a0080', dark: '#5c0058' },
  Ansarullah: { bg: '#004d00', dark: '#003000' },
  Children:   { bg: '#c96000', dark: '#8a4000' },
  Guest:      { bg: '#880000', dark: '#600000' },
};

const CATEGORY_COLORS = {
  Khuddam:    '#0059a0',
  Lajna:      '#8a0080',
  Children:   '#c96000',
  Ansarullah: '#004d00',
  Guest:      '#880000',
};

// =============================================
// TRANSLATIONS
// =============================================
const TRANSLATIONS = {
  pt: {
    dashboard:     'Painel de Controlo',
    members:       'Membros',
    register:      'Registar Membro',
    khuddam:       'Khuddam',
    lajna:         'Lajna',
    children:      'Crianças',
    ansarullah:    'Ansarullah',
    guest:         'Visitantes',
    settings:      'Definições',
    active:        'Ativo',
    inactive:      'Inativo',
    tableCount:    (n) => `A mostrar ${n} membro${n !== 1 ? 's' : ''}`,
    noMembers:     'Nenhum membro encontrado',
    confirmDelete: 'Tem a certeza que deseja eliminar este membro?',
    deleted:       'Membro eliminado com sucesso',
    registered:    'Membro registado com sucesso!',
    cleared:       'Dados eliminados com sucesso',
    copied:        'Exportado com sucesso',
    allCats:       'Todas as categorias',
    loading:       'A carregar...',
    crumb: {
      dashboard: 'Painel', members: 'Membros', register: 'Registar',
      khuddam: 'Khuddam', lajna: 'Lajna', children: 'Crianças',
      ansarullah: 'Ansarullah', guest: 'Visitantes', settings: 'Definições',
    },
    days:   ['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'],
    months: ['Janeiro','Fevereiro','Março','Abril','Maio','Junho',
             'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'],
    regId:  'Nº de Inscrição',
    male:   'Masculino', female: 'Feminino',
  },
  en: {
    dashboard:     'Dashboard',
    members:       'Members',
    register:      'Register Member',
    khuddam:       'Khuddam',
    lajna:         'Lajna',
    children:      'Children',
    ansarullah:    'Ansarullah',
    guest:         'Guests',
    settings:      'Settings',
    active:        'Active',
    inactive:      'Inactive',
    tableCount:    (n) => `Showing ${n} member${n !== 1 ? 's' : ''}`,
    noMembers:     'No members found',
    confirmDelete: 'Are you sure you want to delete this member?',
    deleted:       'Member deleted successfully',
    registered:    'Member registered successfully!',
    cleared:       'Data cleared successfully',
    copied:        'Exported successfully',
    allCats:       'All categories',
    loading:       'Loading...',
    crumb: {
      dashboard: 'Dashboard', members: 'Members', register: 'Register',
      khuddam: 'Khuddam', lajna: 'Lajna', children: 'Children',
      ansarullah: 'Ansarullah', guest: 'Guests', settings: 'Settings',
    },
    days:   ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'],
    months: ['January','February','March','April','May','June',
             'July','August','September','October','November','December'],
    regId:  'Registration No.',
    male:   'Male', female: 'Female',
  }
};

// =============================================
// STATE
// — members: all-members list (members page + dashboard)
// — categoryData: per-category data fetched on demand
// — apiStats: counts fetched from dedicated count endpoints
// =============================================
let currentLang    = 'pt';
let currentPage    = 'dashboard';
let members        = [];   // all members from API
let categoryData   = {};   // { khuddam: [], lajna: [], ... } cached per category
let apiStats       = null; // { Khuddam, Lajna, Children, Ansarullah, Guest, total }

// =============================================
// INIT
// =============================================
document.addEventListener('DOMContentLoaded', async () => {
  initNavigation();
  initSearch();
  initHamburger();
  setLang('pt');
  updateDate();
  // Load stats + all members in parallel, THEN render
  await Promise.all([loadStats(), loadAllMembers()]);
  renderDashboard();
  renderMembersTable();
});

// =============================================
// API HELPERS
// =============================================
function authHeaders() {
  return {
    'Content-Type':  'application/json',
    'Authorization': `Bearer ${API_TOKEN()}`,
  };
}

// Normalise a raw API user object into a consistent frontend member shape
function normaliseMember(u) {
  // Log raw API object once so we can see exact field names in console
  // Remove this line after confirming chanda field name
  if (!normaliseMember._logged) { console.log('=== RAW API member sample:', JSON.stringify(u)); normaliseMember._logged = true; }

  const body = (u.auxiliaryBody || '').trim();
  const role = (u.role || '').trim();

  // Normalise category so it always matches CAT_COLORS keys exactly
  // Priority: auxiliaryBody > role (skip 'Adult'/'Admin' role as category)
  const rawCat = (body && body !== 'null') ? body : '';
  const category = normaliseCategory(rawCat || '');

  const firstName = (u.firstName || '').trim();
  const lastName  = (u.lastName  || '').trim();
  const name = [firstName, lastName].filter(Boolean).join(' ') || '—';

  // Chanda number — check every field name the backend might use
  const chandaNumber = u.chandaNumber
    ?? u.ChandaNumber
    ?? u.chandaNo
    ?? u.ChandaNo
    ?? u.chanda
    ?? u.memberNumber
    ?? u.memberId
    ?? u.member_number
    ?? '';

  // Resolve gender — check every field name and value the backend might use
  const rawGenderField = u.gender ?? u.Gender ?? u.sex ?? u.Sex ?? '';
  let gender = '';
  const gv = String(rawGenderField).trim().toLowerCase();
  if (gv === 'm' || gv === 'male' || gv === 'masculine' || gv === 'masculino') gender = 'M';
  else if (gv === 'f' || gv === 'female' || gv === 'feminine' || gv === 'feminino') gender = 'F';

  return {
    id:           u.id,
    firstName,
    lastName,
    name,
    category,
    auxiliaryBody: body || category,
    email:        u.email        || '',
    phone:        u.phoneNumber  || u.phone || '',
    chandaNumber: String(chandaNumber || ''),
    gender,
    date:         u.createdAt    || u.date || new Date().toISOString(),
    status:       u.status       || 'active',
    address:      u.address      || '',
    city:         u.city         || '',
  };
}

// =============================================
// LOAD STATS FROM DEDICATED COUNT ENDPOINTS
// =============================================
async function loadStats() {
  const COUNT_ENDPOINTS = {
    Khuddam:    '/api/AdminControllers/khuddam-count',
    Lajna:      '/api/AdminControllers/lajna-count',
    Children:   '/api/AdminControllers/children-count',
    Ansarullah: '/api/AdminControllers/ansarullah-count',
    Guest:      '/api/AdminControllers/guest-count',
  };

  try {
    // Fetch all counts in parallel
    const entries = await Promise.all(
      Object.entries(COUNT_ENDPOINTS).map(async ([cat, endpoint]) => {
        try {
          const res = await fetch(`${API_BASE}${endpoint}`, { headers: authHeaders() });
          if (!res.ok) throw new Error('HTTP ' + res.status);
          const result = await res.json();
          // Backend may return { count: N }, { data: N }, or just N
          const count = result?.count ?? result?.data ?? result ?? 0;
          return [cat, Number(count) || 0];
        } catch (err) {
          console.error(`Count fetch failed for ${cat}:`, err);
          return [cat, 0];
        }
      })
    );

    apiStats = Object.fromEntries(entries);
    apiStats.total = Object.values(apiStats).reduce((sum, n) => sum + n, 0);
    console.log('=== Stats loaded from API:', apiStats);
  } catch (err) {
    console.error('loadStats failed:', err);
    apiStats = null;
  }
}

// =============================================
// LOAD ALL MEMBERS (dashboard + members page)
// =============================================
async function loadAllMembers() {
  try {
    const res = await fetch(`${API_BASE}/api/AdminControllers/all-registered`, {
      headers: authHeaders(),
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const result = await res.json();
    const raw = result.data ?? result ?? [];
    members = Array.isArray(raw) ? raw.map(normaliseMember) : [];
    console.log('=== All members loaded:', members.length, members);
  } catch (err) {
    console.error('loadAllMembers failed:', err);
    members = [];
  }
}

// =============================================
// LOAD CATEGORY MEMBERS (per-category pages)
// =============================================
// Map page name → API endpoint
const CATEGORY_ENDPOINTS = {
  khuddam:    '/api/AdminControllers/all-khuddam',
  lajna:      '/api/AdminControllers/all-lajna',
  children:   '/api/AdminControllers/all-children',
  ansarullah: '/api/AdminControllers/all-ansarullah',
  guest:      '/api/AdminControllers/all-guest',
};

async function loadCategoryMembers(page) {
  // Return cached if already fetched
  if (categoryData[page]) return categoryData[page];

  const endpoint = CATEGORY_ENDPOINTS[page];
  if (!endpoint) return [];

  try {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      headers: authHeaders(),
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const result = await res.json();
    const raw = result.data ?? result ?? [];
    const catMap = { khuddam: 'Khuddam', lajna: 'Lajna', children: 'Children', ansarullah: 'Ansarullah', guest: 'Guest' };
    const forcedCategory = catMap[page];
    const normalised = Array.isArray(raw)
      ? raw.map(u => ({ ...normaliseMember(u), category: forcedCategory }))
      : [];
    categoryData[page] = normalised;
    console.log(`=== ${page} loaded:`, normalised.length);
    return normalised;
  } catch (err) {
    console.error(`loadCategoryMembers(${page}) failed:`, err);
    categoryData[page] = [];
    return [];
  }
}

// =============================================
// LANGUAGE
// =============================================
function setLang(lang) {
  currentLang = lang;
  document.documentElement.lang = lang;
  document.body.dataset.lang = lang;

  document.querySelectorAll('[data-pt]').forEach(el => {
    const text = el.dataset[lang];
    if (text !== undefined) el.textContent = text;
  });

  document.querySelectorAll(`[data-${lang}-placeholder]`).forEach(el => {
    el.placeholder = el.dataset[`${lang}Placeholder`] || '';
  });

  document.querySelectorAll('option[data-pt]').forEach(opt => {
    const text = opt.dataset[lang];
    if (text) opt.textContent = text;
  });

  const titleEl = document.getElementById('pageTitle');
  if (titleEl) {
    titleEl.textContent = TRANSLATIONS[lang][currentPage] || titleEl.textContent;
  }

  const crumbEl = document.querySelector('.active-crumb');
  if (crumbEl) {
    crumbEl.textContent = TRANSLATIONS[lang].crumb[currentPage] || crumbEl.textContent;
  }

  document.querySelectorAll('.lang-btn').forEach(btn => {
    btn.classList.toggle('active', btn.textContent.trim().includes(lang.toUpperCase()));
  });

  updateTableCount();
  updateDate();

  const catFilter = document.getElementById('categoryFilter');
  if (catFilter && catFilter.options[0]) {
    catFilter.options[0].textContent = TRANSLATIONS[lang].allCats;
  }
}

// =============================================
// DATE
// =============================================
function updateDate() {
  const el = document.getElementById('currentDate');
  if (!el) return;
  const now = new Date();
  const t = TRANSLATIONS[currentLang];
  el.textContent = currentLang === 'pt'
    ? `${t.days[now.getDay()]}, ${now.getDate()} de ${t.months[now.getMonth()]} de ${now.getFullYear()}`
    : `${t.days[now.getDay()]}, ${t.months[now.getMonth()]} ${now.getDate()}, ${now.getFullYear()}`;
}

// =============================================
// NAVIGATION
// =============================================
function initNavigation() {
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', (e) => {
      e.preventDefault();
      const page = item.dataset.page;
      if (page) navigateTo(page);
    });
  });
}

async function navigateTo(page) {
  currentPage = page;

  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const target = document.getElementById(`page-${page}`);
  if (target) target.classList.add('active');

  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.toggle('active', item.dataset.page === page);
  });

  const titleEl = document.getElementById('pageTitle');
  if (titleEl) titleEl.textContent = TRANSLATIONS[currentLang][page] || TRANSLATIONS[currentLang].dashboard;

  const crumbEl = document.querySelector('.active-crumb');
  if (crumbEl) crumbEl.textContent = TRANSLATIONS[currentLang].crumb[page] || page;

  closeSidebar();

  if (page === 'dashboard') {
    renderDashboard();
  } else if (page === 'members') {
    renderMembersTable();
  } else if (['khuddam','lajna','children','ansarullah','guest'].includes(page)) {
    await renderCategoryPage(page);
  }
}

// =============================================
// HAMBURGER
// =============================================
function initHamburger() {
  const btn     = document.getElementById('hamburgerBtn');
  const overlay = document.getElementById('sidebarOverlay');
  const sidebar = document.getElementById('sidebar');
  btn.addEventListener('click', () => {
    sidebar.classList.toggle('open');
    overlay.classList.toggle('show');
  });
  overlay.addEventListener('click', closeSidebar);
}

function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebarOverlay').classList.remove('show');
}

// =============================================
// RENDER — DASHBOARD
// =============================================
function renderDashboard() {
  // Prefer API stats (accurate), fall back to counting local members array
  const counts = apiStats ?? getCountsFromMembers();

  animateNumber('statTotal',       counts.total);
  animateNumber('statKhuddam',     counts.Khuddam);
  animateNumber('statLajna',       counts.Lajna);
  animateNumber('statChildren',    counts.Children);
  animateNumber('statAnsarullah',  counts.Ansarullah);
  animateNumber('statGuest',       counts.Guest);

  renderDonut(counts);
  renderRecentMembers();
}

// Only used as fallback when stat endpoints are unavailable
function getCountsFromMembers() {
  const cats = ['Khuddam','Lajna','Children','Ansarullah','Guest'];
  const counts = { total: members.length };
  cats.forEach(c => { counts[c] = members.filter(m => m.category === c).length; });
  return counts;
}

function animateNumber(id, target) {
  const el = document.getElementById(id);
  if (!el) return;
  const duration  = 900;
  const startTime = performance.now();
  const step = (now) => {
    const progress = Math.min((now - startTime) / duration, 1);
    const ease = 1 - Math.pow(1 - progress, 3);
    el.textContent = Math.round(ease * target);
    if (progress < 1) requestAnimationFrame(step);
    else el.textContent = target;
  };
  requestAnimationFrame(step);
}

function renderDonut(counts) {
  const total = counts.total;
  document.getElementById('donutTotal').textContent = total;

  const categories    = ['Khuddam','Lajna','Children','Ansarullah','Guest'];
  const circumference = 2 * Math.PI * 70;
  let offset = 0;

  const legend = document.getElementById('donutLegend');
  if (legend) legend.innerHTML = '';

  categories.forEach((cat, i) => {
    const seg   = document.getElementById(`seg${i + 1}`);
    const count = counts[cat] || 0;
    const fraction = total > 0 ? count / total : 0;
    const dash = fraction * circumference;
    const gap  = circumference - dash;

    if (seg) {
      setTimeout(() => {
        seg.style.strokeDasharray  = `${dash} ${gap}`;
        seg.style.strokeDashoffset = -offset;
      }, 100 + i * 60);
      offset += dash;
    }

    if (legend) {
      const item = document.createElement('div');
      item.className = 'legend-item';
      item.innerHTML = `
        <span class="legend-dot" style="background:${CATEGORY_COLORS[cat]}"></span>
        <span>${cat === 'Children' ? TRANSLATIONS[currentLang].children : cat}</span>
        <span class="legend-val">${count}</span>
      `;
      legend.appendChild(item);
    }
  });
}

function renderRecentMembers() {
  const list = document.getElementById('recentList');
  if (!list) return;

  const recent = [...members]
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 6);

  if (recent.length === 0) {
    list.innerHTML = `<p style="color:var(--text-light);font-size:0.9rem;text-align:center;padding:16px;">
      ${TRANSLATIONS[currentLang].noMembers}</p>`;
    return;
  }

  list.innerHTML = recent.map(m => `
    <div class="recent-item" onclick="openModal('${m.id}')">
      <div class="recent-avatar" style="background:${CATEGORY_COLORS[m.category] || '#333'}">
        ${(m.firstName || m.name || '?').charAt(0).toUpperCase()}
      </div>
      <div class="recent-info">
        <div class="recent-name">${escHtml(m.name)}</div>
        <div class="recent-cat">${catLabel(m.category)}</div>
      </div>
      <div class="recent-date">${formatDate(m.date)}</div>
    </div>
  `).join('');
}

// =============================================
// RENDER — MEMBERS TABLE (all members)
// =============================================
function initSearch() {
  const search = document.getElementById('memberSearch');
  const filter = document.getElementById('categoryFilter');
  if (search) search.addEventListener('input', renderMembersTable);
  if (filter) filter.addEventListener('change', onCategoryFilterChange);
}

// When the category dropdown changes:
// — If a specific category is selected, fetch from its API endpoint (accurate, complete)
// — If "All" is selected, render the full members array
async function onCategoryFilterChange() {
  const cat = document.getElementById('categoryFilter')?.value || '';

  if (!cat) {
    // "All categories" — render the full list
    renderMembersTable();
    return;
  }

  // Map category display name → page key
  const catToPage = {
    Khuddam: 'khuddam', Lajna: 'lajna', Children: 'children',
    Ansarullah: 'ansarullah', Guest: 'guest',
  };
  const page = catToPage[cat];
  if (!page) { renderMembersTable(); return; }

  // Show loading state
  const tbody = document.getElementById('membersTableBody');
  if (tbody) tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:32px;color:var(--text-light)">
    <i class="fas fa-circle-notch fa-spin" style="margin-right:8px"></i>${TRANSLATIONS[currentLang].loading}
  </td></tr>`;

  // Fetch the full category list from API
  const data = await loadCategoryMembers(page);
  const search = (document.getElementById('memberSearch')?.value || '').toLowerCase();

  // Apply any search filter on top
  const filtered = search
    ? data.filter(m =>
        m.name.toLowerCase().includes(search) ||
        (m.email || '').toLowerCase().includes(search) ||
        (m.chandaNumber || '').toLowerCase().includes(search)
      )
    : data;

  if (!tbody) return;
  if (filtered.length === 0) {
    tbody.innerHTML = `<tr class="empty-row"><td colspan="6">
      <span class="empty-state-icon">👥</span>${TRANSLATIONS[currentLang].noMembers}
    </td></tr>`;
  } else {
    tbody.innerHTML = filtered.map((m, i) => memberRow(m, i + 1)).join('');
  }
  updateTableCount(filtered.length);
}

function renderMembersTable() {
  const search = (document.getElementById('memberSearch')?.value || '').toLowerCase();
  const cat    = document.getElementById('categoryFilter')?.value || '';

  // If a category is selected, the dropdown change handler manages it via API.
  // This function handles "All categories" view (or search within all).
  const source = cat
    ? (categoryData[catPageKey(cat)] || members.filter(m => m.category === cat))
    : members;

  const filtered = source.filter(m => {
    return m.name.toLowerCase().includes(search)
        || (m.email || '').toLowerCase().includes(search)
        || (m.chandaNumber || '').toLowerCase().includes(search);
  }).sort((a, b) => new Date(b.date) - new Date(a.date));

  const tbody = document.getElementById('membersTableBody');
  if (!tbody) return;

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr class="empty-row"><td colspan="6">
      <span class="empty-state-icon">👥</span>
      ${TRANSLATIONS[currentLang].noMembers}
    </td></tr>`;
  } else {
    tbody.innerHTML = filtered.map((m, i) => memberRow(m, i + 1)).join('');
  }
  updateTableCount(filtered.length);
}

// Helper — map category display name to page key
function catPageKey(cat) {
  return { Khuddam: 'khuddam', Lajna: 'lajna', Children: 'children', Ansarullah: 'ansarullah', Guest: 'guest' }[cat] || '';
}

function memberRow(m, idx) {
  return `
    <tr>
      <td>${idx}</td>
      <td><strong>${escHtml(m.name)}</strong>${m.chandaNumber ? `<br><small style="color:var(--text-light)">#${escHtml(m.chandaNumber)}</small>` : ''}</td>
      <td><span class="cat-badge cat-${m.category}">${catLabel(m.category)}</span></td>
      <td>${m.phone ? escHtml(m.phone) : '—'}</td>
      <td>${formatDate(m.date)}</td>
      <td>
        <div class="action-btns">
          <button class="btn-icon-sm" onclick="openModal('${m.id}')" title="${currentLang === 'pt' ? 'Ver detalhes' : 'View details'}"><i class="fas fa-eye"></i></button>
          <button class="btn-icon-sm" onclick="openBadgeModal('${m.id}')" title="${currentLang === 'pt' ? 'Ver crachá' : 'View badge'}"><i class="fas fa-id-badge"></i></button>
          <button class="btn-icon-sm" onclick="printSingleBadge('${m.id}')" title="${currentLang === 'pt' ? 'Imprimir crachá' : 'Print badge'}"><i class="fas fa-print"></i></button>
          <button class="btn-icon-sm del" onclick="deleteMember('${m.id}')" title="${currentLang === 'pt' ? 'Eliminar' : 'Delete'}"><i class="fas fa-trash"></i></button>
        </div>
      </td>
    </tr>`;
}

function updateTableCount(count) {
  const el = document.getElementById('tableCount');
  if (!el) return;
  const n = count !== undefined ? count : members.length;
  el.textContent = TRANSLATIONS[currentLang].tableCount(n);
}

// =============================================
// RENDER — CATEGORY PAGES (fetch from API)
// =============================================
async function renderCategoryPage(page) {
  const tbodyId = `${page}TableBody`;
  const tbody   = document.getElementById(tbodyId);
  if (!tbody) return;

  // Show loading
  tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:32px;color:var(--text-light)">
    <i class="fas fa-circle-notch fa-spin" style="margin-right:8px"></i>${TRANSLATIONS[currentLang].loading}
  </td></tr>`;

  const data = await loadCategoryMembers(page);

  // Add print all button to category header
  addCategoryPrintButton(page, data);

  if (data.length === 0) {
    tbody.innerHTML = `<tr class="empty-row"><td colspan="6">
      <span class="empty-state-icon">👤</span>
      ${TRANSLATIONS[currentLang].noMembers}
    </td></tr>`;
    return;
  }

  tbody.innerHTML = data.map((m, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>
        <strong>${escHtml(m.name)}</strong>
        ${m.chandaNumber ? `<br><small style="color:var(--text-light)">#${escHtml(m.chandaNumber)}</small>` : ''}
      </td>
      <td>${m.email ? escHtml(m.email) : '—'}</td>
      <td>${m.phone ? escHtml(m.phone) : '—'}</td>
      <td>${formatDate(m.date)}</td>
      <td>
        <div class="action-btns">
          <button class="btn-icon-sm" onclick="openBadgeModal('${m.id}','${page}')" title="${currentLang === 'pt' ? 'Ver crachá' : 'View badge'}"><i class="fas fa-id-badge"></i></button>
          <button class="btn-icon-sm" onclick="printSingleBadge('${m.id}','${page}')" title="${currentLang === 'pt' ? 'Imprimir crachá' : 'Print badge'}"><i class="fas fa-print"></i></button>
        </div>
      </td>
    </tr>`).join('');
}

function addCategoryPrintButton(page, data) {
  // Add "Print All Tags" button next to the category header
  const header = document.querySelector(`#page-${page} .category-header`);
  if (!header) return;

  // Remove existing print button if any
  const existing = header.querySelector('.print-all-btn');
  if (existing) existing.remove();

  const btn = document.createElement('button');
  btn.className = 'btn-primary print-all-btn';
  btn.style.cssText = 'margin-left:auto;display:flex;align-items:center;gap:8px;';
  btn.innerHTML = `<i class="fas fa-print"></i> <span>${currentLang === 'pt' ? 'Imprimir Todos os Crachás' : 'Print All Badges'} (${data.length})</span>`;
  btn.onclick = () => printAllCategoryBadges(page);
  header.style.display = 'flex';
  header.style.alignItems = 'center';
  header.appendChild(btn);
}

// =============================================
// REGISTER MEMBER
// =============================================
async function registerMember(e) {
  e.preventDefault();

  const name     = document.getElementById('regName').value.trim();
  const category = document.getElementById('regCategory').value;
  const role     = document.getElementById('regRole').value;
  const email    = document.getElementById('regEmail').value.trim();
  const phone    = document.getElementById('regPhone').value.trim();
  const chanda   = document.getElementById('regChanda').value.trim();

  if (!name || !category || !role) return;

  const [firstName, ...rest] = name.split(' ');
  const lastName = rest.join(' ');

  try {
    const res = await fetch(`${API_BASE}/api/AdminControllers/register-newmembers`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        firstName,
        lastName,
        auxiliaryBody: category,
        role,
        email,
        phoneNumber:   phone,
        chandaNumber:  chanda ? parseInt(chanda) : null,
      }),
    });

    if (!res.ok) throw new Error('HTTP ' + res.status);
    const saved = await res.json();
    const u = saved.data ?? saved;

    members.unshift(normaliseMember(u));
    // Invalidate category cache so it re-fetches fresh
    categoryData = {};

    renderDashboard();
    renderMembersTable();
    showToast(TRANSLATIONS[currentLang].registered);
    resetForm();
    setTimeout(() => navigateTo('members'), 1200);

  } catch (err) {
    console.error('registerMember failed:', err);
    showToast('Erro ao registar membro');
  }
}

function resetForm() {
  document.getElementById('registerForm').reset();
}

// =============================================
// DELETE MEMBER
// =============================================
async function deleteMember(id) {
  if (!confirm(TRANSLATIONS[currentLang].confirmDelete)) return;
  try {
    await fetch(`${API_BASE}/api/AdminControllers/${id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    members = members.filter(m => m.id !== id);
    categoryData = {}; // invalidate cache
    renderDashboard();
    renderMembersTable();
    showToast(TRANSLATIONS[currentLang].deleted);
  } catch (err) {
    console.error('deleteMember failed:', err);
  }
}

// =============================================
// CATEGORY NORMALISATION
// Resolves any casing/spelling variation from the API into the
// exact key used in CAT_COLORS so colours are always consistent.
// =============================================
const CAT_NORMALISE_MAP = {
  // Khuddam variants
  'khuddam':        'Khuddam',
  'khuddamul ahmadiyya': 'Khuddam',
  'khuddam ul ahmadiyya': 'Khuddam',
  // Lajna variants
  'lajna':          'Lajna',
  'lajna imaillah': 'Lajna',
  'lajnah':         'Lajna',
  // Ansarullah variants
  'ansarullah':     'Ansarullah',
  'ansar':          'Ansarullah',
  'ansar ul allah': 'Ansarullah',
  // Children variants
  'children':       'Children',
  'child':          'Children',
  'atfal':          'Children',
  'nasirat':        'Children',
  'crianças':       'Children',
  'criancas':       'Children',
  // Guest variants
  'guest':          'Guest',
  'guests':         'Guest',
  'visitante':      'Guest',
  'visitor':        'Guest',
};

function normaliseCategory(raw) {
  if (!raw) return 'Guest';
  const key = String(raw).trim().toLowerCase();

  // Direct match
  if (CAT_NORMALISE_MAP[key]) return CAT_NORMALISE_MAP[key];

  // Partial match — e.g. "Khuddam Ul Ahmadiyya" contains "khuddam"
  for (const [mapKey, canonical] of Object.entries(CAT_NORMALISE_MAP)) {
    if (key.includes(mapKey)) return canonical;
  }

  // Capitalise first letter as last resort (e.g. "khuddam" → "Khuddam")
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

// =============================================
// BADGE HTML (same design as adult dashboard)
// =============================================
function buildBadgeHTML(member) {
  // Normalise category so colour is always consistent regardless of API casing
  const resolvedCategory = normaliseCategory(member.category || member.auxiliaryBody);
  const col        = CAT_COLORS[resolvedCategory] || CAT_COLORS['Guest'];
  const initial    = (member.firstName || member.name || '?').charAt(0).toUpperCase();
  const eventTitle = currentLang === 'pt' ? EVENT_TITLE_PT : EVENT_TITLE_EN;

  // Gender — handle all API field names and value formats
  const rawGender = String(member.gender ?? member.Gender ?? member.sex ?? '').trim().toLowerCase();
  const isMale    = rawGender === 'm' || rawGender === 'male' || rawGender === 'masculine' || rawGender === 'masculino';
  const isFemale  = rawGender === 'f' || rawGender === 'female' || rawGender === 'feminine' || rawGender === 'feminino';
  const gLabel    = isMale ? TRANSLATIONS[currentLang].male
                  : isFemale ? TRANSLATIONS[currentLang].female : '';

  // Children: show Atfal (male) or Nasrah (female) instead of "Children"
  const badgeCatLabel = resolvedCategory === 'Children'
    ? (isMale ? 'Atfal' : isFemale ? 'Nasrah' : 'Children')
    : resolvedCategory === 'Guest' && currentLang === 'pt'
      ? 'Visitante'
      : resolvedCategory;

  // Children use generated ID; adults/guests always show Chanda number
  const isChildBadge = resolvedCategory === 'Children';
  const chandaOrId = isChildBadge
    ? String(member.id ?? '').toUpperCase().slice(0, 12)
    : String(member.chandaNumber ?? member.id ?? '').toUpperCase().slice(0, 12);

  const bars = makeBars(member.id);

  return `
    <div class="badge-flag-bar"><div class="fg"></div><div class="fr"></div></div>
    <div class="badge-header">
      <div class="badge-header-inner">
        <div class="badge-emblem-left">
          <svg viewBox="0 0 60 60" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="30" cy="30" r="27" stroke="rgba(232,196,74,0.7)" stroke-width="1.5"/>
            <path d="M30 8 L52 22 L52 44 L30 56 L8 44 L8 22 Z" stroke="rgba(232,196,74,0.5)" stroke-width="1.2" fill="none"/>
            <circle cx="30" cy="32" r="10" fill="rgba(232,196,74,0.12)"/>
            <path d="M23 32 Q30 20 37 32 Q30 44 23 32Z" fill="rgba(232,196,74,0.65)"/>
          </svg>
        </div>
        <div class="badge-header-text">
          <span class="badge-bismillah" style="display:block;font-size:0.9rem;color:rgba(232,196,74,1);letter-spacing:1px;margin-bottom:4px;font-family:'Amiri','Traditional Arabic',serif;direction:rtl;line-height:1.4;">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</span>
          <span class="badge-country-label" style="font-size:0.52rem;letter-spacing:2px;">Ahmadiyya Muslim Jama'at Portugal</span>
          <div class="badge-event-title">${eventTitle}</div>
        </div>
      </div>
    </div>
    <div class="badge-divider"></div>
    <div class="badge-body" style="border-left-color:${col.bg}">
      <div class="badge-avatar" style="background:linear-gradient(135deg,${col.bg},${col.dark})">${initial}</div>
      <div class="badge-info">
        <div class="badge-name">${escHtml(member.firstName || member.name)}<br><span style="font-weight:400;font-style:italic">${escHtml(member.lastName || '')}</span></div>
        <span class="badge-cat-pill" style="background:${col.bg}">${badgeCatLabel}</span>
        ${gLabel ? `<div class="badge-detail"><i class="fas fa-venus-mars"></i>&nbsp;${gLabel}</div>` : ''}
        ${member.city || member.address ? `<div class="badge-detail"><i class="fas fa-map-marker-alt"></i>&nbsp;${escHtml(member.city || member.address)}</div>` : ''}
      </div>
      <div class="badge-mosque">
        <img src="data:image/jpeg;base64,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" style="width:64px;height:64px;object-fit:contain;opacity:0.88;border-radius:50%;" alt="Ahmadiyya Portugal" />
      </div>
    </div>
    <div class="badge-tile-sep"></div>
    <div class="badge-footer">
      <div class="badge-id-block">
        <span class="badge-id-label">${TRANSLATIONS[currentLang].regId}</span>
        <span class="badge-id-val">${chandaOrId}</span>
      </div>
      <div class="badge-barcode">${bars}</div>
    </div>
    <div class="badge-bottom-strip"></div>
  `;
}

function makeBars(id) {
  const seed = String(id || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  const heights = [28,14,28,10,28,18,22,28,12,28,20,28,8,28,16,28,22,14,28,10,28,18,28];
  return heights.map((h, i) => {
    const w   = i % 5 === 0 ? 2.5 : i % 3 === 0 ? 2 : 1.5;
    const mod = (seed + i * 7) % 5;
    const alpha = mod === 0 ? 0.08 : mod === 1 ? 1 : mod === 2 ? 0.65 : mod === 3 ? 1 : 0.35;
    return `<span style="height:${h}px;width:${w}px;background:rgba(0,33,66,${alpha})"></span>`;
  }).join('');
}

// =============================================
// BADGE MODAL
// =============================================
function findMember(id, page) {
  const strId = String(id);

  // 1. Check the specific category cache if page hint given
  if (page && categoryData[page]) {
    const found = categoryData[page].find(m => String(m.id) === strId);
    if (found) return found;
  }

  // 2. Search all category caches (covers category page rows where members
  //    may not be in the all-members array)
  for (const key of Object.keys(categoryData)) {
    const found = categoryData[key].find(m => String(m.id) === strId);
    if (found) return found;
  }

  // 3. Fall back to the all-members list
  return members.find(m => String(m.id) === strId) || null;
}

// =============================================
// ENRICH CHILD WITH GENDER FROM CHILDREN API
// The all-registered API doesn't return gender.
// The children API does. This function returns a copy of the
// member with gender filled in from the children cache if available.
// Only affects badge rendering — nothing else.
// =============================================
async function enrichChildGender(member) {
  // Only needed for Children
  if (member.category !== 'Children') return member;

  // Already has gender — no need to fetch
  const gv = String(member.gender || '').trim().toLowerCase();
  if (gv === 'm' || gv === 'f' || gv === 'male' || gv === 'female') return member;

  // Fetch children from API (uses cache if already loaded)
  const children = await loadCategoryMembers('children');

  // Find this child in the children list by ID
  const richChild = children.find(c => String(c.id) === String(member.id));
  if (!richChild) return member;

  // Return a merged copy — only add gender, don't change anything else
  return { ...member, gender: richChild.gender || member.gender || '' };
}

function openBadgeModal(id, page) {
  const m = findMember(id, page);
  if (!m) {
    console.warn('openBadgeModal: member not found for id:', id, 'page:', page);
    return;
  }

  // For children: enrich with gender from children API before rendering badge
  enrichChildGender(m).then(enriched => {
    const body = document.getElementById('modalBody');

    const wrapper = document.createElement('div');
    wrapper.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:16px;';

    const badgeDiv = document.createElement('div');
    badgeDiv.className = 'badge-card';
    badgeDiv.style.width = '340px';
    badgeDiv.innerHTML = buildBadgeHTML(enriched);
    wrapper.appendChild(badgeDiv);

    const printBtn = document.createElement('button');
    printBtn.className = 'btn-primary';
    printBtn.style.cssText = 'width:340px;justify-content:center;';
    printBtn.innerHTML = `<i class="fas fa-print"></i>&nbsp;${currentLang === 'pt' ? 'Imprimir Crachá' : 'Print Badge'}`;
    printBtn.onclick = () => { printMember(enriched); closeModal(); };
    wrapper.appendChild(printBtn);

    body.innerHTML = '';
    body.appendChild(wrapper);

    document.getElementById('modalOverlay').classList.add('show');
  });
}

// =============================================
// PRINT — SINGLE BADGE
// =============================================
function printSingleBadge(id, page) {
  const m = findMember(id, page);
  if (!m) return;

  // Enrich child with gender before printing
  enrichChildGender(m).then(enriched => printMember(enriched));
}

function printMember(m) {
  doPrint([m]);
}

function printBadgeList(list) {
  doPrint(list);
}

// =============================================
// MAIN PRINT ENTRY POINT
// Tries popup first; if blocked, uses iframe fallback.
// Both approaches use self-contained HTML with hardcoded colours.
// =============================================
function doPrint(memberList) {
  if (!memberList || memberList.length === 0) return;
  const html = buildPrintDocument(memberList);

  // Try popup window first
  const win = window.open('', '_blank', 'width=960,height=720');
  if (win && !win.closed) {
    win.document.open();
    win.document.write(html);
    win.document.close();
    // Auto-print after fonts load
    win.addEventListener('load', () => {
      setTimeout(() => { win.print(); }, 600);
    });
    return;
  }

  // Popup blocked — use a hidden iframe instead
  let iframe = document.getElementById('_printFrame');
  if (!iframe) {
    iframe = document.createElement('iframe');
    iframe.id = '_printFrame';
    iframe.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:960px;height:720px;border:none;';
    document.body.appendChild(iframe);
  }

  iframe.onload = () => {
    setTimeout(() => { iframe.contentWindow.print(); }, 600);
  };

  const doc = iframe.contentDocument || iframe.contentWindow.document;
  doc.open();
  doc.write(html);
  doc.close();
}

// =============================================
// BUILD SELF-CONTAINED PRINT DOCUMENT
// All colours are hardcoded hex — no CSS variables, no class dependencies.
// Each badge is built with buildPrintBadge() which outputs inline styles.
// =============================================
function buildPrintDocument(memberList) {
  const badgesHTML = memberList.map(m => buildPrintBadge(m)).join('\n');

  return `<!DOCTYPE html>
<html lang="${currentLang}">
<head>
<meta charset="UTF-8">
<title>Jalsa Salana — Crachás / Badges</title>
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,600;0,700;1,400&family=Crimson+Pro:wght@300;400;500;600&family=Amiri:wght@400;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css">
<style>
  *{box-sizing:border-box;margin:0;padding:0;}
  body{
    font-family:'Crimson Pro',Georgia,serif;
    background:#fff;
    display:flex;flex-wrap:wrap;
    gap:24px;justify-content:center;
    padding:28px;align-items:flex-start;
    -webkit-print-color-adjust:exact;
    print-color-adjust:exact;
  }
  /* Force ALL backgrounds to print */
  *{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;}
  @media print{
    body{padding:16px;gap:18px;}
    .badge{box-shadow:none!important;border:1px solid #ccc!important;page-break-inside:avoid;}
  }
</style>
</head>
<body>
${badgesHTML}
<script>
  document.fonts.ready.then(()=>{
    setTimeout(()=>{ window.print(); },500);
  });
<\/script>
</body>
</html>`;
}

// =============================================
// BUILD A SINGLE BADGE WITH FULLY INLINE STYLES
// No CSS variables, no class-based backgrounds — everything hardcoded.
// =============================================
function buildPrintBadge(member) {
  // Normalise so colour is always consistent regardless of API casing
  const resolvedCat = normaliseCategory(member.category || member.auxiliaryBody);

  // Colour map — hardcoded hex, no CSS variables
  const COLS = {
    Khuddam:    { bg: '#0059a0', dark: '#003f7a' },
    Lajna:      { bg: '#8a0080', dark: '#5c0058' },
    Ansarullah: { bg: '#004d00', dark: '#003000' },
    Children:   { bg: '#c96000', dark: '#8a4000' },
    Guest:      { bg: '#880000', dark: '#600000' },
  };
  const col = COLS[resolvedCat] || COLS['Guest'];

  const initial = (member.firstName || member.name || '?').charAt(0).toUpperCase();
  const lang    = currentLang || 'pt';

  const eventTitle  = lang === 'pt' ? EVENT_TITLE_PT  : EVENT_TITLE_EN;
  const regIdLabel  = lang === 'pt' ? 'Nº DE INSCRIÇÃO' : 'REGISTRATION NUMBER';

  const catLabelMap = {
    pt: { Khuddam:'Khuddam', Lajna:'Lajna', Ansarullah:'Ansarullah', Guest:'Visitante' },
    en: { Khuddam:'Khuddam', Lajna:'Lajna', Ansarullah:'Ansarullah', Guest:'Guest' },
  };

  // Gender — handle all API field names and value formats
  const rawGender = String(member.gender ?? member.Gender ?? member.sex ?? '').trim().toLowerCase();
  const isMale    = rawGender === 'm' || rawGender === 'male' || rawGender === 'masculine' || rawGender === 'masculino';
  const isFemale  = rawGender === 'f' || rawGender === 'female' || rawGender === 'feminine' || rawGender === 'feminino';
  const gLabel    = isMale  ? (lang === 'pt' ? 'Masculino' : 'Male')
                  : isFemale? (lang === 'pt' ? 'Feminino'  : 'Female') : '';

  // Children: Atfal for male, Nasrah for female
  const badgeCatLabel = resolvedCat === 'Children'
    ? (isMale ? 'Atfal' : isFemale ? 'Nasrah' : 'Children')
    : (catLabelMap[lang] || catLabelMap.pt)[resolvedCat] || resolvedCat;

  // Children use generated ID; adults/guests always show Chanda number
  const isChildBadge = resolvedCat === 'Children';
  const chandaOrId = isChildBadge
    ? String(member.id ?? '').toUpperCase().slice(0, 12)
    : String(member.chandaNumber ?? member.id ?? '').toUpperCase().slice(0, 12);

  const locationLine = (member.city || member.address)
    ? `<div style="font-size:0.76rem;color:#4a4a6a;display:flex;align-items:center;gap:5px;margin-top:3px;">
        <i class="fas fa-map-marker-alt" style="font-size:0.65rem;color:#8a8aa0;"></i>&nbsp;${escHtml(member.city || member.address)}
       </div>` : '';

  const genderLine = gLabel
    ? `<div style="font-size:0.76rem;color:#4a4a6a;display:flex;align-items:center;gap:5px;margin-top:3px;">
        <i class="fas fa-venus-mars" style="font-size:0.65rem;color:#8a8aa0;"></i>&nbsp;${gLabel}
       </div>` : '';

  // Barcode bars
  const seed    = String(member.id || '').split('').reduce((a,c)=>a+c.charCodeAt(0),0);
  const heights = [28,14,28,10,28,18,22,28,12,28,20,28,8,28,16,28,22,14,28,10,28,18,28];
  const bars    = heights.map((h,i)=>{
    const w   = i%5===0?2.5:i%3===0?2:1.5;
    const mod = (seed+i*7)%5;
    const alpha = mod===0?0.08:mod===1?1:mod===2?0.65:mod===3?1:0.35;
    return `<span style="display:inline-block;height:${h}px;width:${w}px;background:rgba(0,33,66,${alpha});border-radius:1px;"></span>`;
  }).join('');

  // Ahmadiyya Portugal logo (embedded base64)
  const mosque = `<img src="data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/4gIoSUNDX1BST0ZJTEUAAQEAAAIYAAAAAAIQAABtbnRyUkdCIFhZWiAAAAAAAAAAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAAHRyWFlaAAABZAAAABRnWFlaAAABeAAAABRiWFlaAAABjAAAABRyVFJDAAABoAAAAChnVFJDAAABoAAAAChiVFJDAAABoAAAACh3dHB0AAAByAAAABRjcHJ0AAAB3AAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAFgAAAAcAHMAUgBHAEIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFhZWiAAAAAAAABvogAAOPUAAAOQWFlaIAAAAAAAAGKZAAC3hQAAGNpYWVogAAAAAAAAJKAAAA+EAAC2z3BhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABYWVogAAAAAAAA9tYAAQAAAADTLW1sdWMAAAAAAAAAAQAAAAxlblVTAAAAIAAAABwARwBvAG8AZwBsAGUAIABJAG4AYwAuACAAMgAwADEANv/bAEMACAYGBwYFCAcHBwkJCAoMFA0MCwsMGRITDxQdGh8eHRocHCAkLicgIiwjHBwoNyksMDE0NDQfJzk9ODI8LjM0Mv/bAEMBCQkJDAsMGA0NGDIhHCEyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMv/AABEIAoACgAMBIgACEQEDEQH/xAAcAAEAAQUBAQAAAAAAAAAAAAAAAQIDBQYHBAj/xABCEAACAQMCBAIGBwcDBAIDAQAAAQIDBBEFIQYHEjFBURMXImFxkRUWIzJSU6EUNUJUYnKBMzTwJTZEkiRDJoKx8f/EABsBAQACAwEBAAAAAAAAAAAAAAABBAIDBQYH/8QAKxEBAAICAQQBBAICAgMAAAAAAAECAxEEBRIhMRMGQVFhIjIUQiMkM3GB/9oADAMBAAIRAxEAPwDv4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEASCAAyFkDIAEOcV3kl/ksVNQtaX3q0F/lAiN+noJMRX4k0u3WalzFf5MfV470am2lXTI3DZGHJPqGzkGj3HMrTaUsQeTyz5o2ke0EyO+sfdujhZ59Vl0MHNXzWt/wAkofNal4UUR8lfy2R03kz6q6aDmS5rUvGii5HmrbPvSQ+Sv5RPTuTH+rpCJOeR5o2b7wRkLfmLpVRZqTUSe+v5a54eePdW5kPJrlLjjRazxG4RkKWv6dWScLiO/vJ3DVOK9fcMmskeJbp3NGqswqRafvLiafZpktepSSRgASCABIIAEgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQSUylFJttJBCQYfUeJtM0um5V7iOV4I0XWebdtRThZ01N+eQwtkrX3LqE5wpxzOSivNmOvOINMsafVVu6fwTOD6nzE1e/wAqFWVOL8EzWbjUry6b9NcTkn4NkbU78+lZ1Du2o8z9JtHim3UfuZql/wA3biUpK1i0vejlW/mSQqX5+S3iG61eP9Zvqjfpen3Ix9fWdQuH9pcz/wAMwln95nsKWa892n0v6c4+LLxIveu5XZXNef3qsn/ktuUn4v5kA0d0y9LXDjrHiAYBOSGcUj8IAATqAACDthBOX4MAI7az9lSnOPaT+ZcheXEPu1pr/wDYsgnumGFsGO8atVlLfiHUrbHo7meF5szljzC1W0WHPqRp4Mq5LR91LJ0vjZPdXUrDmnjCu6bfnhGzWPH+lXajmag35s4OE2uzZuryZj25ub6dw2/pOn0xb6pZ3SXorinJvwT3PWmn2Z81Wur31pJSpXE1jtubNpnMTUrJxVV+lXvZurnifbjcjoGfH5r5dwBoml8ybC66Y3CVNvvhm2WerWd9BSoV4yT95ui0S5GTj5cX94092SclOc9hgyaVYIXYkAAAAGQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAlvBALNzc0bSk6laajBd22EbXyzXuqFtByrVIwS/EzQ+IeZtjp8ZUrNqrU7ZOVa3xtqusVJdVeUIfhTI2rZuVTG7Br3MjTNLjKFKfpai7dLOZa1zM1XUnKFGXo4eHgaQ5ynJuTy3uQNubl5t7xqHoub66u59VatOXjvI873AMZU5tNvci2ABDEABI9dn95nsPFZZ6me3pk+xQzf2fYfpi2uBUGSVSm/wCFlxW034GvT0E3hayRk9MbOoyv9hmNMZyR+Xj6h1HuWnSfdMrWme5k6Y/LH5Y7I6jI/RrXgyl6c14MaPlj8vBknJ6/2GZRK0miNMoyQ84Ljt5p4wUOlOPgxplF4QBhrugQncJIGfeMhKQAEoWzynhnutNXvrGpGdC4mseGTxMgyi0x6acvHx5I1aHQtG5l3Vu4wvF1x8ToOk8X6ZqiSjWjCb/hkz59LlKvVoSUqc5Ra8mb6ciY9uDzPp/Fk84vEvp2M4zjmMk17ieo4bovH2oaa4xrTdSmvBnS9F4203Voxi5qnUfg2Wq5K2eY5XTc/Hn+UeG05IKYzjKOYtNeaGdzNQVAIhkioEIkAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABBDYTAkpnUjTWZyUV5sxetcQWOiW8qlzVipJZUTjnFXMm71KpOjZN06XbZhpy56Yo/k6JxJzC0/R4yp0pqrWX4Xk5Dr/G2p61Wn1VnCm+0Y7GtVKtStNzqzcpPu2ykxmXIzc21/EeIVOUpvMm2/NlLGRkjanM7AAEBSVJNsuU6EpeATpaRUot9ke6lp8pvdMyNDTNl7JLOKTLCQt5y/hZ6YWEn5/I2Klpm33T0xsqdKOZtINkYmFsdOfU8/8A8MtT05L+E9VC5sqDeZxTIuNdsaMdpxKuSm7Po/ReVGLiRRENOz/CX4ab/SYStxjQpfdawY2tx70yag/1IjGv36g3OOmxXdFa0+n5x+Zz2px9Wf8A/p5pccV+rKm1/kn41eeoft052lGKy2inot14o5dV43uJRx6SXzPI+L7lv/VfzMvja56h+3XFC38Gir9jpzWU0cihxfcJ5dR/M9kOOLhLHXL5kfGR1F092EPNFqWnRfbBzhcc3Gc9b+Z66XH1ZLcj422vUG7VNN2+6ixPTvDpRrtDjtTXtNZ+Jk7Tiy3rv7SS+ZjONYp1D9r09Nz2R5Z6a14GXo6xZVv44ovqta1fuziYzjWsfOifu1ipYyj4FiVCSfZm3SsozWVg8lbT+nPsmE1WqcuJa004+DIyZitYNrtj4HhqWco58TGYWq5ol5cgqlSnF9tikxbYsAIBIV0q1ShNTpzcZLxRQSNzHpjelbxq0bbrw/zBvdNlGlcydSl2ee51LR+JtP1ilGVGrFTa+62fO+D1Wd7cWNVVLerKEl5Ms488x4l57ndBx5d2w+JfTKe2248Dl3DHMXDjbai/cptnSrW9oXtBVaFRTi/FMuVvFo8PJcniZePbtyQvIqRARkrKgRkZAkAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAjIEgjIyBJDeBk8t9fW9hQlWuaihCKzuwifC/KcYpyk0kvFs0Hi/mLa6TTnb2clUrdttzVOM+ZFW8qTtNObjTW3Uc0q1J1qjnUm5Sfdsjbn8nmxX+NGQ1bXb7Wbh1bmrJpvaOdjF4JBj7cm97WncygABgAlRbZ6KNrKo1tgaZRCxGLfZHopWsqngZK305bJrfzMpR05JJtbe8lsrjmWJt9Of4TI0dO2+6j2OpZ2scyqRTXvMDqXFlG1yqay/cG+mHbPwoUaCzUaRar6tZW1PMZptHPdQ4suLpYhmK+Jg6uoXFRNSqPclapgdAvONI0m400m/Mwd3xhXrRaT+GDUJV2+7LbqBYrhZirrNzVk260l8Gead7Wl3rTf+THekZDqZMZq6WLNNK9sPXK4m+8m/iy36d+Z5uvJT1MntTOa0vW6+fEo9L7zz5IyNMPkl6HUKfSFnIyTpj3yv8ApCVVPPkZGjvl6fSlf7RhYPHknJGmUZZexV3nKbLsLqa7TfzMepYJU2R2s4zWhloX9eParL5mQtNfuLdrNWT/AMmtqq0SqrImrdXlWh0Wy46rUUlLde82HT+MaN00qvSkzj0a5fp3c4v2ZNGE41vHzZh3aN9ZV4rFSO5EraFVNwaaON0NYuqeMVHt7zY9O41rUEo1E5Gu2N0cXP8A23atY48MmNrWO7aWC/pvE9teY62ot+ZmGre4jmE4v3Gq1HVxc6JapOhKBaexs1fT21lLYxleyazsa5q6GPkVsxiJLlShKD7bFrfJhpZi0SkEEhkPvk2Hh/i++0OsumbnS7OLNeBlW8xO1Tk8THyK9t4fQXD3FVlrdtFxqRjV8Yt4NgR8zWV/cWFaNShUcWnnZnWOEuPqV8oWt61CotupvuXcebu8S8X1Ho+TjT30jdXQSSmE41IqUWmn2aJzuWHE0qAyAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAUsqKWAAMDxLxPacP2UqlScXVa9mOQi1orG5erWtcs9EtJV7mok0sqPicJ4s42vNeupwp1HC3T2UX3MZxDxLea/dzqVqkvR52jkwRjMuRyeZNv40VeOWQwQyHOmdpBBKTYQFynRnNrC2L9C162sozFrY5xtsS2Vpt4rfT3J9v0Mxb6coxTksJHpUaFrByqNRwvFmvatxZToKVOi8hax4ds/WuLWyptymspdjWNU4xjBSp0X8jT73WK9zOTlOST8mYudXPfOSdLlMLLXmtXFzLLqNIxlS5lN+1Js80qpbcyVmuKIXZVHkoc2W8kMNkVhLe4yR4EBnpORkgAMgAAAAABKAgBgAAAAAAnIIATtUpFSm0y2Ad0vTGq/Muwr4PEmVKRjMNlckwytC+qUnmMmZzT+J7i2mm5PC95qMajRdhWZjNFvFyph17S+L6N3iFRpM2GEqF3DMJJs4XRuXDDi8P3GxaTxLXtKkczbXvNNqOrx+dP5dHuLJYbSMVcWb8EerTOJba+iozaUmZWpSp1odUMNGm1Hbwczu8NSnTlB7opyZq6s2t8bGMrUHB5SNUw6dMkWhYAJRi3RMCJhKVOopwk1JdmilgRMwxvWLR2y6Nwhx9UtZws759VNvCk3udZt7ildUY1aM1KEllNHzAnh58TdOEONa+k14W9zNyoN43ZcxZv9ZeS6t0XW8uF29vcqPFYahQ1C3jWoTUk0ewtbeWmJidSkEEkoAAAAAAAAAAAAAAAAAAAAAAAAQCcEMCSAa9xVxNbcP2EpTnF1mvZhncMbWisblRxVxVacP2M5SmnVaxGOT5+13XbvXL2devOTi3ss9iNc1y61y+nXr1G03svcYvwMZlxeVypyTqvoAIIUUggu0qMqku2wTEIhTc2jJW9pnGUXrWyzhdO5l4UadtS66jSwS3Ux7W7azUFmeEkW7/WbXT6bUWurBg9Z4ohTi6VDuvJmk3eo1bmbc5PcLuPCy2scR17urJU54ia9Vrym8zlllmdR57lmU8+JK9TFEQrlULblkpbI7kt0VMjJADIAAAAAAAAAAAAATjY2jhjhOvr0ZypxbSNboU3VrRgu7Z9L8pdAp0bGM5KOZRA+ddZ0qrpN9O3qJrHmY7B2PnFoVK21CdaCSZx1gUgAAAAAAAAAAAAJySpFICYlejUwX4Vjx5KoyImGyt5hmLa9qUXGVObTNy0TiydGKp1pZ38TnUKmMHppVt+7NU0X8HKms+3cbS/t9RpJxayy1dWeHlLY5hpWvVrKcUpNRydC0jiGjfQjCclk0Wo7/F5u9bea4tXHdI8bTi8M2ivbKccx3TMTdWrXhuaJq7eLNFmMBVOLi2mUmC3EgQAJjfttPC3F1zot1GE5OVB7NPwO3aZqdvqdpCvQmpJrc+aTaOE+KrjRbuMJTbot4abLWHN/rZ5brHR4tE5sMefu72SePTr+jqNpCvRmpRkvA9hdeQmJidSAAIAAAAAAAAAAAAAAAAAAAAAAhkni1TUqOl2c7ivNRjFbZCJnXl4uI9ft9B06derNKePZTPnbiLiC716/nWrTbhn2VnwPfxhxXX4g1Gb636FP2Y52NZImXH5nJ7p7aoWwDBjLnABfoUXOXuJ0mIRRoucvcZi0tMtbbi0s8tbHsub6306lmTWcBvx49r1SrRsaXXPGUjS9f4jnXbpUp4j7jx61r1S8qyUJYh5GtVazbbz3JdDFiV167k228s8s6jZTKbZbbJXa00lyKW9wA2BAJCUAAAAAAAAAAAAAAQAF6hU9HWhPyZ9M8otUdxZxg392J8y0IekrQh5s+l+UGkyoWXpM7NdgNR5zah6S9nTT2OJZydp5y2Dp31SocWxgCAAAAAAAAAAAAAAAAAgAKkyuE8FolMjTKJ09lOqzJWV9Ut5qUJNfAwkZYZfp1WvEwmq1izzWXU9A4mVWEaVaeWtss2epCncU+uGGcTtrqdKalFtM3bh3iWcZqlWeY9jRejvcTm/tn7u28cbmOnDpZsrdK7p9VNp7GMurZrtEr2rp6LBni8MUCupBwluig1rsTEmSUyAgTDdOC+L6ukXcbevNuhJ43fY7XbXNK7t4VqMlKEllNHzDnDydE4B4vna1Y2F1UzSe0XJlzBm+1nketdK1/zYv/rr5JTTnGpBTg04tZTQyWnlFQAJAAAAAAAAAAAAAAAAAAhsCirWhQpSqVJKMYrLbOF8w+Mp6rdzsrabVCDw8PubTzK4xVnbS060n9pLKk0zijnKcnKTzJ7tsiXM5vJ1HZVGNwQDHbkJzghAu0qXW9kExG1VGi6jMzaWfbYi0sspbYPZeXFLT7RyckpJbEt+PHtbvb2jpts22uryNA1XWKl5Vll7ZGr6tUvK0syeDBVKpLo4sRVqt53PLKWSZSyW2yV2tdJbKSSA2AAAAAAAAAAAAAAAAAAAAAC7Qn6OtCfkz6Z5Qao7iwUE+y3Pmm0oSubmnRj3lJI+pOVXDlTT9MjVlspLyA5/zmveq+nTfnjscUzk7xzm4eqqtO5im13ycIlHpbT7oCkAAAAAAAAAAAAAAAAAAAAAK1LBQAmJ09NOo14nut7mUJKUXhoxcXgvU6jWDCa7WcWWay3/AELiR0ZRhVlsbvSq0r6iqlNppo4tRrbo3bhvXfRdNOcvZ7Fe9Hf4fMbHdW76+2DGzi4SeTZcQuqKnHG5i7q177ble1Xo8GeLQxYKpRcZYaKTWuROwqhOUJqUXhrs0UokmJRakWjUuw8v+LFeUFYXU/tILEW/E6CfM1hfVdPu4XFGTjKLzt4neOFOIKet6ZCXV9sl7SL+HJ3RqXhOs9NnjZO+n9ZbEiSklG9w0gjIyBIAAAAAAAAAAAEMAa9xdxBR0LSalWU0qjWEvEzdxcQtaE61SSUYrLbPnrjziaprerVKcZv0FOTSXmFfkZoxU21vUb+tqN5UuK0nKUn4nkyCDB5+1ptO5ACYpt4XcIVU6bnJIzVjZYxtuzzWdq30trcz9KMLWi51NsLJPpux02VZ07G1c5Y2RzzXdZnd1pRjJqKZ7OJOIHXrSpU5PpWxqFaunltvLJh0cOJFWrnxPLKWRKTbLbZK9WukspADYAAAAAAAAAAAAAAAAAAAAABKIKopt4XcDJaE3HWbZqOfbR9k8G1FPh629lL2F2PnrlhwTLVbunXrU30p5PprTbGGn2kKMO0VgDnHOGt0aRKPSnsfLNZ9Vae2Nz7W4t4co69p06dRbqJ8m8ZcN1tE1WrHoxDOwGrMEtEAAAAAAAAAAAAAAAAAAAAAAAqjLBSMhMS9MKmGe63uHCWU2jFqW5epVMPuYTCziyzWfDpPDWvvMaE5ZXvZudSnGvSU15HE7W6lSnGUX2OlcMa9G4pxo1Zb+8r3q9Bw+VuXou6GHstzH4w8M2i7t1KPUsYZgbql0yzgrWh6XDli0PIAwYStQk2DhLX6uiapTfU/QzeJLJr2Sc4eTOlprKty+NXkY5pZ9NWd3TvLWFem01JZ2PQmcu5ccTez9H3NT4ZZ1GOGtjpUt3Rt845XHtx8k0sAkGSskAAAAAAAAAAMlL3JZjtY1Cnpem1rmpLHTF4CJnTR+ZnFCsbF2FCf2k1ieH2OHOTnJyk8tmV4i1eprWr1riTys7GJwYy4PLzfJb9AAMVQw8nts6Dcupr/AAeelDrmkZ+wtvaSUcoybKV29djbtJza7GB4m1pQpyoQeGZrV9Rjp9lLpaUmsfA5bqF5O5uJzk98h0MOJ5a1VuTbfc8U5ZLlSeWWGzJ0qV0NlIyA2AAAAAAAAAAAAAAAAAAAAAACUj2WWm3N/VVOjTbkwPIkZHRrSVzqVKn0tptG78O8rr+9rwdxTkoPzR2DQOUthp9SnXqRXUt+wGx8BaLT03RaU1BKTRuC7Fi2t421vClTWIxWD0JYApnusY2ZxjnJoMJWDuKVNOeN3g7S0YnWtFt9YtXRrRTTWN0B8PVKbhJxksNFrB9K65ydspxnOjF5fkjlet8sdRsak3Rg3Fe4DnuCD23mmXNlUcK1NqS7njaAgAAAAAAAAAAAAAAAAAAAABKKoywygIJiXspVN0ZbTr6dtWjUj4MwMZYPVSqY8TXaFzBl7Zdo0TVaeo2cYt+1jxLl5bJZ2Od8N6rK1rxTl7OTqFOdO8tVOO+xWvV6fg8n8tYr0+iXbYtGVvKC32MW10torTD0GO8WjaCQgQ3L9ldVLK7p16bacJJ7H0BwvrMNY0ilUUs1FH2j54N05f6/LTdVjb1J/Y1Xh5fYs8e+p1LzfXuD8uP5aR5h28FMJKcFKLymsplReeJ0kAAAAAAAAAgCWcg5q8TPK02hPC/iwzp2t6jDS9LrXM2l0rbJ8za7f1NU1WtcTecyeAp8zN2U1+WNJIwDBwQmKyyPE9NrS65ryGkxD2afQTeWjYY9NtbOUsRwjz6fbJJPGyMTxTq0aNB0YS3xvglcw0avxHq07q5lCL9lM1ipPvuXbiq5ycm92eOcskupippTJlIIJWYAAAAAAAAAAAAAAAAAAAAAAlLLINx4K4QuOIL6H2bcM+QHk4Z4Sv8AW7ymoUZeib7n0ZwjywstNoU69aEXUx2aNh4W4RtNCsacFTXpEt3g2mMcAWKFjbW8FGnSgseSL/TgqxuSBBIAAjBIAp6V4o8txp1tcwcalKLz7j2ADmnFfLGw1G3qVaEEqmG8YPnnijgy+0S5nJ0peiz3wfZ8o5RrfEvC1prllOnKnHrw8PAHxRJYeMFJvfHHBNxoN9UlGm1Ty/A0ZoCkAAAAAAAAAAAAAAAAAAAABJdpywWSpMiWVZ0yVtWcMNPc6Fwjrbx6CpLOeyZzKnPDRl9JvJW91GaeNzVerq8TPNZ9uyXNGM4dS7M1+7o9M84Mxol7HUbJLPtJFu+tt2iper1nDz91WBJKqlPom0UI0y6tZPEuUasqNaFWLw4vJQBEzE7hF6xes1l3rgnXYatpEIuX2lNYee5tJwrgPWnpurxpyliE3g7nCSqU1KLymsnTxW7qvnHUuLPHzzX7SryMlJJsc9ICAAAAGQMnnvbmNpZ1a83hQi2ET4cx5sa/6OjDT6U2m/vbnG0zOcXarLVtfuK3U3BSwjBeBjMuDy8vfdJABiqJSyzM6dbdSW3cxtrTc6m5s+n23RiXgjJux13K9cVoWVm5S22OWa1fO5u6ks5WTcOL9TjGg6UZYfbY5zWqNttsl08NFipIssqkyhkr9Y1CAAGQAAAAAAAAAAAAAAAAAABKIKkstAZXQNJnq2o06EYt5Z9W8A8J0ND02nJ016RpPODl3KDhL09WF5UjsllZR9D06UadOMF4LAFSRUgkSAAAAAAAAAAAAhokAaZx3w7R1jSqi9GnUx3wfJvEWj1NI1GpRlFpZeMn2/UpxnFxkspnzpzj4dUbuVxShjDzsgOIgqmsSx5FIAAAAAAAAAAAAAAAAAAAAABci9z1UanSzxpl2EjGYbsdtS6BwlrX7PXjTlLCex0G4iq9NTXijiFhcOlXhJPszsPD1/G9sYxby8FbJV6PgZ2OvaLTzg8HibFf0MZ2NfqR6Zsq2h6jDfujaAQDFZXKFaVCvCrHvF5O/cH6vDVNFotSzUivaPn437lrrP7LqLtJyfTUexZ499Tp5v6g4nyYvkj3DspJCeVsSXniQAACGySG8AUJ7mm8xtZWm6HKnGSU6mxumxwnmnq/7ZrH7NBpwgt8ESr8nJ2Y5lzyTc5OUnu3lkeABi89PtJCW4LtKHVNEkQyWn0E4xl4tmwTqxs7KU5YSweHT6Cwttu5juL750bL0cXv7guYaeWla5eu5u5y6srJgasss9NxUcm23ueKb3Jh1sVfClspJZBLeAAAAAAAAAAAAAAAAAAAAABlNDsXf6lTpJZ3MajceXVt+0cRUo42yB9McvdH+jNGprpSzFG5+J4tNpRt7CjBL+E9q3AkAAAAAAAAAAAAAAAFLOe80dLhcaHOqorqUToMzV+O6XpeHayf4QPjO9h0XlWPlJlh9zI63T9FqtaK/EzHPuBAAAAAAAAAAAAAAAAAAAAACUVRe5QSgmJe2lPCWDfODtVVGrGEn3Oe05YwZjS7r0F3CWcLJqvG3S4eXUu03cVVpqouzWTXLyl0zbXYzml3cb3ToYeWo4PFf0cJ7FPJD1/Cy7hhOwE9pYCNLrx5D26ZeSsdRoXEXjplueMLZk0ntnbTyMUZcc0n7vpTR7xX2m0ayeW4rJ7zQuWmqftOlu3nLMovb4G+nUrO4fMuRi+LLan4SADJpCGAB4tUulY6bWrt46Ys+ZNdvJXuq3FVvOZs7nzJ1R2HD1SnF+1OO2D58lJylKT7t5Ily+oZNaqpIAMXJSj3WNHqkmzwpZZndOo9XSTDZSNszbQjTt3LxSOdcU37r3Uqalsmb/qVyrLT5PzRyXU7j093Ofmw6eCrH1ZbnnfcuVJZLRk6FY1ACAGYAAAAAAAAAAAAAAAAAAAAAlHROU9Dr4ghJ+ZztHTeUbS1mG67gfVNBf8Ax6a9xfRZov7Cn8C8uwEgAACCQAIJAAEASAQBIBAESNb41/cFZf0mxyZrnGv7grf2gfHfEP73rf3MxRluIf3vW/uZiQAAAAAAAAAAAAAAAAAAAAAASiABciz20JYaZj0z00p4MZb8N9S6jwReuUFTnPv2TNo1CnmLOYcM37trmCzs2dUbVezjN92irkh6ngZfDV7mHTN7FlHvvo4Z4PEqy9NjtuNpABDOW4cvdTdlrKpt4UjuUXlJ+Z806VcO11KhVTxiayfRWl3SvNPo1l/FE6HHturwnX8Hx8jvj7vcgQSb3BRgINlM5qnTlN9ksgca5u6l6S6o2sZbLujlptHHt9+28S13nKjI1Yx9uBzL9+SUDJJT4kaVF2jHqmkbPptLHSYCwjmqvibVaR6aXV5IlYxR5YHjO69HaRpweH4nMq0spvxNt4tvnVupU8+406rImHWw1WJPcpJfcpJW4AAEgAAAAAAAAAAAAAAAAAAAACpG88sa0qXEdJR8ZI0ZGe4V1b6H1WFx05w0wPtO3k5WtJ+49Czg49Yc5LSFpTU0lJLGMnq9dFj/AE/MDrG49o5P657L+n5j1z2X9IHWPaI9o5R657L+keuey/pA6x7RHtHKPXPZf0j1z2X9IHWPaHtHJ/XPZf0j1z2X9IHV/aJ9o5P657L+keuey/pA6v7RPtHJ/XPZf0j1z2X9IHVpdXkaxx1W9Dw9Wk/ws1Bc57H+n5mucYc1LbVdHqW9FLMl5gcQ1uqq2qVpL8TMa1g9FzP0t1Ob8XksSW4EAAAAAAAAAAAAAAAAAAAAAAAAlF2m90WkVwe5EwyrOmZ02t6O6pvyZ2PRq8bnTYLPZHELeTUlLyOo8F3jq0vRt58EaMkO9wMjJahSW5hXtJo2bUKb3NdrxxNlO0PX8e+6qAF2BgtxKYvpafk8ndOANQd5oNKLazFdjhR0/lZf4nVt5PCxsizxredPOfUWHuwxf8OqZwSUt7kovPEIPDrFwrXSrio9sQZ72tjWOO7tWvDdbP8AEmgxvOqzL551a4/atTr1s56pM8RM23Uk/eUmG3mrzu8yELuSIbzSJYwy2nUsyTNl2o2Mn7jDaXSz07Hv1q5Vrp7XjgLeGrl2u1XU1Sq8+Jg6j3R77+t6W6nPzZjajyS6+OPChkAEt4AAAAAAAAAAAAAAAAAAAAAlIqjByfspszeh8M3mtVFGhCTz5HXuEeUMuqM72nt3fUByPReF77WKqjToyw+zwdR0Hk7WqUIyrx7rxR2jRuD9O0hR9FRhle42OMYxSiopJAcRfJaDxuT6lafmdu28h/gDiPqWprxI9S9PzO3/AOAvgBxD1LU/Mepan5ncMjIHD/UtT8x6lqfmdwyMgcP9S1PzHqWp+Z3DIyBw/wBS1PzHqWp+Z3DIyBw/1LU/Mepan5ncMjIHEPUtT8yl8l6aT3O45GQPl7iPlHe23VVoReEs7HNtR0a80+q4VaUlj3H3NVo061NwnFNPzNM17l5p2qRnJUoqTA+Oul53RDOw8T8pbq3qTna030+5HL9T0i40ys6deDi15gY0EsgAAAAAAAAAAAAAAAAAAACK4lBKCYeylPCSN64LvFRrxjnuaBTe6Nj4duZUr6mveabw6XDvqXXbuKnSUlvlGt3kel/5Nmp/aWUJd/ZMBqMMP/JTvD2XDvuGORJCJNTqQg23gG7dDX6cG8Rk1k1IyegVnQ1q2mnj2zbhnV1DqeKMnGtD6Nby014laPLa1Ouzoy75iemLyjow+a60rOe81rhQ0ONPOG35nQjkPN+5cXTo57tEtOedY5lyIglkGDzkhXSjmpH4lBftV1VUITX22XSqTbieXjKqqNpj3GT0qG6Nf46q5j0+SJdDBDmtdtvPmeNs9VV7HlZk6lI8KQAGwAAAAAAAAAAAAAAAAAAEruXaEFKvBe8slynPoqRl5MD6e5T6LZx06Fw4xc8J7nWIxhFJJJL3HzHwfzDWj2Cpufgja3zgi+1T9QO5Zj5lSkvM4T64Y/mfqR65IxeOpv8AyB3bK8ycrzOE+uf3SI9dHuYHd8rzGV5nCPXT7mPXT7mB3fKGUcI9dPuY9dPuYHd8oZRwj10+5j10PyYHd8oZRwj10PyY9dPuYHd8oZRwj10+5j10+5gd3yhlHCPXT7mPXT7mB3fKGV5nCPXT7mR66M+DA7x1R8yOpeZwlc40/wCP9SfXCvx/qB3CpGlVTjOMZJ+Z84c6NOtra/lOlBLL8DPrm/HOer9Tm/H/ABYuIKzknncDQluUk9iAAAAAAAAAAAAAAAAAAAAEogIC9T7oy+mT6bqmzDwZkbGolcUzXZc41tWdz0ySqaVB/wBKMRqUO57uHq0ammRipZeCzqUEkypkew4FmvPaRPgJL2gV3crIX7Wbp3NOSeMPuWCqH3l8TKvidtfIrvFaH0ToFb0+i28m8tRW5lE/I1rg65VbQKWP4UkbFB5OpHmHy/NGrzD0eBxLm5XjPU4QT3SR21/dPn/mfU6+I5LL2QlR5k6xS0VkEsgh58Z6rGPVV+B5We7T19qIZ1bZpq6Y5NN42rJ1JRybtYw+xyc/4zyriW4dLBDR6h52X59iwzJ0q+kAAMwAAAAAAAAAAAAAAAAAACckACuM5Ls8E+kl5lvJOQLnXJNbs6Xy84Npa/JOtLOfNHMs7o7fyfcnOOG8AbxDk1pvSu3b8JPqa033f+p0yEZdEfafYrUZebA5h6m9N93/AKj1N6Z7v/U6f0yfiOiXmBzD1N6Z7v8A1Hqb0z3f+p0/D8zwapqlLTLaVWrNLCyssDnj5OaYu7iv8ItVOVWiW+1SpBfI1ni3m1Wt7idO1mtn4GG0PiHWeKHOSqz2A6DT5S6NcR6qdSH6Fxcm9L818kcprcwtX0LUpWs6svZfidN4J5mw1LopXFaPU++WB6vU5pnu+SHqc0zzXyR0uhWVxSjUg04td0XVFvxA5f6m9M818kPU3pnmvkjqHTIdMvMDmHqb0zzXyR4tT5Q6dQsZ1I4ylnsjrjjLzMVxBn6Kq7+DA+POKtNWkanKjTlsmzA+kqfiZtPHjf03Uy/4mao2BUqtT8TIlOT7spyQBOSAAAAAAAAAAAAAAAAAAAAAAACuLPbaSSqxZ4Ueq3+8nkxt6WMM6s7LwlPqtEv6T36ktmYLgaTdFJvOUbFqUcIqZHrOn2apPaYK66+1ZQVpejqEruQSiPum8fx07Ny8qek0RrPZm6U+5z/lvP8A6ZUXvN9g9zqUncPmHMjWe0ft65fcfwPnXmLJviepv4H0VP7j+B85cxP+6KvwMpcnnf8Aiam+xAZJi4SH4GQ05famPZkdN++Szr7bfZvptmzmXF11KreTi/BnTbb/AGj+Byjin94VCXU47WZstFyfctkujX0gABkAAAAAAAAAAAAAAAAAAAAAAAAq8Udx5PfficO8Udx5PffQH0TD/Tj8Cstx/wBOPwLi7ACGSRJ4QFE5qEXJvZHBecHFk4OVtQqNeGEztur1nT0ytOPdRZ8h8fX9S41yvGTf3gNYnUlcdU6knKT8Wdn5Lxpyt7jqinhM4mpYpnauSlSm1VpSlhyTA53x64/W24SWMMwthf1tPvadWlNxw/A2vmVot3ZcSV7idKXQ33waNKWZID6z5Z8TLVNOp0ZyzNI6Mtj575KV5O4SbbR9Bt9gKwPAAQzE8Qr/AKTV+DMszE8Q/umr8GB8h8e/vup/czVDa+Pf33U/uZqngBAAAAAAAAAAAAAAAAAAAAAAAAAAAqiemj3R54noo/eRjb03Yv7Or8B/6UfgbPqixFmscA/6cfgbTqq2KuR6vp7Ubj/VZQi7crFVlpFWXpaBKIBDOfTqHLSq3RqRztk6RDucw5ZvCqL3nToPLR1Mf9XzTqUa5N4/b2T+5L4HzlzE/wC6avwPo2X3H8D5z5iLHFFR+4ylxOd/4mpPuA+5Bi4QzI6b99GOZkNNftks6e232/8AtJfA5VxSv/nz+J1az9qhg5rxhRUbqcveHU48tMmWmXZ7FoydGqAAGQAAAAAAAAAAAAAAAAAAAAAAACrxR3Hk999HDvI7jyeftID6Ij/px+BcXYtx/wBOPwK09gJDWQMgeLUrf09hVpLvJYPk7mTodSw1epVcWsyZ9eNZOTc1+D3q1rKtQh7eM9gPl7fGDY+EOJqvD+oQqwlhZ8TFahpV1p9aUK1KUcPGWjxJAfRt7eaVxnoHXJw9P0+Pc4JrWnqx1WdvDwlhFel63eaauilOXS+yTMzoWgX3E+sRq1Kc+mUu+AOn8mdOq0qsajWx3uXdGrcG8Nw0TTqcXFdeDa8ASCCcgQzE8QRb0qrjyZl8nk1CEallUUltgD454+i1rdTKx7TNSfY3/mlSjT16XSvE0F9gKQAAAAAAAAAAAAAAAAAAAAAAAAABVE9FH7yPPE9NFboxs3Yo/k6vwFtTXwNp1N+yzVuBHimvgbNqkl0sq5Hq+nw1a5earLSK6/8AqsoKsvS09AAIZz6dG5bbOZ06mzmfLZezNnSqXc6mP+r5r1Kf+zeWSl9x/A+euZVPo4kn8D6FfY4TzWtvQ636TfdGUuLzY/4pc7fcDOQYuBCGe3T3ioeJnpsn9ogyq3Kxn9maDxmm60n7zetOeYpGp8cUkt0kS6WCXOKi3LJ6qq8TysydOnpAADMAAAAAAAAAAAAAAAAAAAAAACUm2ku4ErujuHJ6cFOOWkcu0nha+1PEoUZOL9x07hXRNQ0Dpfo5bAfRUZx9HH2l2KuuH4kcv+sOodEV0yykT9YdQ8pAdQ9JD8SHpIfiRy/6w6h5SH1hv/KQHUPSQ/Ei1Xp0LiHRU6ZL3nNPrDf+Uh9Yb/ykB7uKOW1hriboxjGT8kc51DkjUoPMJZXgbwuJNQj2jIS4j1Ca9qEgNT0rkh7UalaW3kdS4c4O0/QqMYxUeteODWVxLqMY4UJfIj6x6i93GQHT4ypxWFJFXpIfiRy76xX/AOGRP1iv/wAMgOoekh+JD0kPxI5f9Yr/APDIfWK//DIDqHXD8SPPezh+x1PaX3Tm/wBYr/8ADItV9e1CpRcOmW+wHG+abT12WHnc58+x1fifhPUdZu51/Rz8znmraHc6ZUcasJL4oDEgYAAAAAAAAAAAAAAAAAAAAAAAAAFcT120cyj8TyQPfZxzVin5mFljBG7OrcFUei3Un3wZvU57NHh4Uj02cX7j06k95fEqZJ8vX9Pr6a7W/wBVlJNV5qMhFeXoKQBeYJRCbTqHUeXlJRs5TR0Ci8s0bgCHTpTfvN4oPdHUpGqvmPNtvkW/9sp4HGecFF/tMKmPI7Lk5lzas1PToV35mbnciN45cRRIeCDB52Rl22fTUXxLRVTeJx+ITDbtLnjBheOKeaSePAyWl1MYLXFdH09l1JN7Er2CXJqy2PIz3XCcXKLWGjxSWDJ1aT4UAANoAAAAAAAAAAAAAAAAAAAAAHr02Eal9SjLs5HkPRZVVRu6c32TA+suXmi2X0NRqOjBvpznBuktJs5d6UTnPLniyxWk0qVSrFNRxhs358Q6e3tVj8wL30JZflIfQdl+Ui19P2X418x9YLL8a+YF36DsvykPoOy/KRbXEFl+NfMfWCy/GvmBc+g7L8pD6DsvykW/rBZfjXzH1gsvxr5gXPoOy/KQ+g7L8pFv6wWX418x9YLL8a+YFz6DsvykPoOy/KRb+sFl+NfMfWCy/GvmBc+g7L8pD6DsvykW/rBZfjXzH1gsvxr5gXPoOy/KQ+g7L8pFv6wWX418x9YLL8a+YFz6DsvykPoSyX/1It/WCy/GvmPrBZfmL5gXo6VaJNeiXyOPc2NHtadrOcKUVJZ3wdYfEOnxTbrwWPORxjmrxZZ14ToUZxk9+zyBwSoumpJe8oZVUl1VJSXZspAAAAAAAAAAAAAAAAAAAAAAAQJQFdPujKWMc3EPiY6ktzNaVSlVvKSS8TXafC9xq7l2HQaSpaXBpYyjx6i++5krJeh0uC/pMNqE937ineXsOBTUMU/vMnwI8STQ7dUFUe6IK6MXKrFLzJr7a89u3HMuv8GUXQ0iPUvvbm20VuYDh6Dp6RQi14Gfo+B1Y9Pl+e3dltb9soadzHs/2rh2W2XFtm4mI4ltv2rQrmHioNkq943WYfLslhteTKT0XtF0LyrTfhJlhmDzd41aYQTFYaIJ8RDGGc06osLcympU/T6fJZ8DX7Cb6u/ibLD7SylF+TJWsMuP6pT6LupHyZi6kcM2HXaPRqVTbuzBVu5k6+K3h58EFTKQsAAAAAAAAAAAAAAAAAAAAAASiAgMrZa3eWWFRqOPwOmcEXGqazUiuubTOQJ4aO58nmuuAG9R4X1FxT6p7on6r6j5zOkwx6OO3gVbLwA5r9V9R85j6saj5zNzv+IrKwuFRqzipMyNtdUbukqlNpp+QHO/qxqPnMfVjUfOZ0vC8h0ryA5p9WNR85lMuGdRXjM6Y8J4wYfVuIbPSWlXlFZYGmLhnUWu8yfqxqPnM3+wv6F9bxrUnGSfkexdLXZAc0+rGo+cx9WNR85nTNvL9CHheCA5m+GdRS7zIXDOovxmbzq+uWmkUlOtKK+JVpWsW2q0PS0XFoDRvqxqPnMtXHDepQoSlFzykdP9nyRZvGo2s2kuzA+UOMNY1XSb90HVmv8AJot7f3F7PrrTbZvHNeWdfePM59LsBQAAAAAAAAAAAAAAAAAAAAAAAAVIpK4hMQv0o7m18MWkqt5TaX3Wa1Qib/wVRUq6k14mm7q8Km5bzN+jtYx7bGv38sszl5PEDXbqfVPBSv7ey4dO2HnRJCJNbpQHr0yHpNRox85HkyZzhO2VxrVJSWyZniruyj1DJ2ce8/p1/T6forWlH+lGVoo8NKCjiK7IyFFYOo+aTO52yJauqfprSrTXeUWty4SEPmHiu0lZ8QXMJL+NmDfc6HzU0/8AZtY/aOnCqPJztmLz3Kr25JSQwH2IlWem0l01DZ7GbcMZ2NSpPE0zYdOq7x3EN2KdS1zi6y6KnpcYyaPVjg6nxZb+msYtLdeJzK4h0tpmUOtgsx8u5SXZLctMldgAASAAAAAAAAAAAAAAAAAAAAAKvI7jye+/A4d5HceT334gfQ8H9nH4GL4g1WlpWm1K85JNLYyPWqdFSlskss4Dzd4xqKrK0pTfT2wn3A0rjPjm6vtYlKhVfTCXdM6Vyq5gxuYRtL2p7fZNs+dpTcpOUnltmQ0XUqmnanRrQk1FSWQPuSlVjVhGcXmL7Fw0rgDiKGs6VBdfVJLzNynNU49T7JbgePVr+np1lUrzko9K2yfLvMLji41DVKlOjVeIyeDf+bvGUreMrW3m8tNPfsfPNetOvVlUm25SeQO7cqOPKkpRs7up443Z32hVhWpqcHlM+G9F1Krpt9Tq05Y3WT6v5d8Rw1bR6cZTzNJeIG9Hi1C/o6fbTq15YSR7G0ll9jjnNviyNrazt6M/a7bMDnnMrj241HU5ULer9nF+DMtys45qUbiFpcVH0t43ZxqtXncVZVJvLbL2n31SwuoV6TalF+AH3TbVoXFGFSDTUlnYi+/2dT4HPeWHFC1TTKdOpPMsJbs6FfPNnU+AHybzV/fz+Jz99joHNX9/P4nP5dgKAAAAAAAAAAAAAAAAAAAAAAAASi5BbltF6kt0RLOkeXvtIOU1HzOpcJ2X7Nadfmc50yl13VNJeJ17T4eh02OVvgr5Jeh4GL1K1f1PZZgKkuqbZkr+eX32MY+5TtPl63BXVQAGKyg3bgC167ydVraPZmlJZeDqPA1qqWmekcWnLxLHHj+W3n/qDN2cftj7tzpvMjIUTH0VmSMjSWC+8K92UCCUBzjmxpv7TpKuYwz6NHCz6j4nsPpDQrigo5k1sfMl9QdtfVqTWHGTRjLkdQx6mLPOSCCHMSu5lbCr7SMSeu0qdM0SzrPlslzSV1YNPfY5drFv6K7nFeZ1GyqKpScGaXxXp7oVXVxs/El0cF2k1I4ZZZ6qsTzSJdKk7hQwGA2AAAAAAAAAAAAAAAAAAAAEoCV3R33k7YzcYVN8HA0vaifSnJtJafADqes1HS0ubTw+k+SeYNeVbWKnU84kfWmv/uqf9p8i8efvir/cBqTKl3KSoDvnJW8nHpp9Twdx1abjplWUXh9LOA8mnitD4ne9Wf8A0ip/YB8j8xL2tX16tGbbSl5mlG28ffv+v/cakBXDbfyOyclNUuKmp/s7k+hM43HsdY5Ifv1/ED6crtxtJtd1E+SuaF3Vq6/VpuT6VJn1rdf7Kp/afIXMz/uOv/ewNIlsQmTPsUIDrvKPUK0dQhTUn05wfSlw29NbffpPmHlJ+9af9x9PXH7sf9gHyjzW/fz+Jz59kdB5q/v1/E58+yApAAAAAAAAAAAAAAAAAAAAAACUBVFZPXRhsjz01ue+2puclHBhaVrBTdm18J2CuK3W1lrwOh1mqNsoZ7IwXCOn/s1sqjW7RlNQqpZSfhgqZJer4GLTFXdTMsZ7nlKq0uqpkpK8vRUjUAAIZyu21N1rinBeMkdn0S2/ZdLoU/FLc5bwxZu61anttF5OwUYKKUV2Re49PG3iPqLP3Zox/h7aHdGSpngoxSaMhTXYsvOPTgYIZKAicVKDi+zR858f6U9N1+piOIzecn0ccw5r6K69jG9px3js8IiVXl4+/HOnE8EFW/iQYuBIVQk1IpAIZ6wrNSTz8SeIrT9s02Tis7GPsqri0smx0HCvbuL3TWMErWG2pcfu6LpVJRfgY+a3Ns4ksXQuJSUdsmr1Ykutis8zRBU1gpJWYAAAAAAAAAAAAAAAAACUm3hLcCVHIxhmbseF9QvqHpaNKTjjwR4r3SriwqOFaLTXmgPGtpxPpPk5+74Hzb0+1E+i+UV3QoWEFUqRT+IHWNf/AHVP+0+RePP3xV/uPq7XNTtJ6ZNelj93zPlDjmUamr1JQaacvADUySejJLhgDtvJt/bQ+J3rV3/0ip/afP8AyhuKVCtB1JpHdNW1S0lpNRKrHPT5gfJvHz/6/X/uNSNr46kqmvVpReU2at0bATDsdY5Ifv1/E5TGOEdT5L1qdDW5SqSSWfED6eud7Kp/afIXMx//AJHX/vZ9ZV9UtJWVTFaH3fM+TOZEo1eIa0oSTXW+wGlS7IoLjjsR0MDp/KT96w+J9PXD/wCmP+w+XuVVWFDVYOcktz6WuNTtfo3HpY7x8wPl3mr+/X8Tn77G/c0Jxra25QeVk0Nw2AtpBrBl9P4evdRj1W9OUl7kWdT0a60yfTXg4v3gY0EkAAAAAAAAAAAAAAAAACpIhFyEcsMqxtdowy0bBo1pKvdwwtsmHoU8tJI6LwfpfsKpOPbc0Xs63Dw7nbbbekrazhFbYSyYi+rbtIyt5U6MRzsu6NerzzN+O5UvL1/ExahZfcEA1OlCQR4l2hSdavGmvFkxG50xy3ilZtLe+BLDphK5kvcjf6Md0YTQbRWem06aWG1lmeoR3R1Mcaq+ZczN82e1/wBvdSj2PZDwLFKPY9UV2MlVcJRJAEsxWv2EdS0e4oTWcxeNjKlMkmmvMImNxp8qapZysNRrW81hxkzws6PzT0L9j1JXlKHs1O+DnGMoxee5OP476ACGQrwu0Z9E0zYNOr4aWdma0u5krKvhrfsS2Utp6eJbBXFpKcY5ZzSvScHKLW62OwQcbqg6c99jnfEOnyt7yfsvD8SdulgyNWmi2z01KeGzztYJdGs7UAlkBmAAAAAAAAAAAAAJXcu0FmvD4lldy/bf7iHxA+pOV9rY1eG/taEJT6V3XuOc8zeGry61OTtKD6M9kjpfKeKeixT8kdAr6XZ3DzVoxk/eB8Zvg3WE0/2eXyMzptpxLpUMUac0l5H1Y9B01/8Ajw+RH0Dpi/8AHh8gPmOtfcVXFJwkqmGseJrlzwzrd1UdSpRqOT9x9gfQOm/ytP5D6C07+Wh8gPjn6m6v/Ly+Q+purr/x5fI+x/oPTf5eHyD0PTf5eHyA+StM0riHS6nVRpzj8DM1b/iupRdKXpcNY7H039Bab/Lw+RH0Dpn8vD5AfIF1wxrd1XdWpRnJvzLH1O1j+Xl8j7H+gtN/l4fIfQem/wAvD5AfHH1O1hf+PL5GQ0vRdf0mt6WhTnB+4+t/oPTf5aHyH0Fpj/8AGh8gPmeWqcVuDhirh7Y3NaveHNcv68qtWlNt+aPrz6A0z+Wh8ifoLTf5eHyA+OPqbq/5D+Q+pur/AJEvkfY/0Hpv8vD5D6D03+Wh8gPkbT9C1/TaqqUac4tPyNgnqHFcqfRitj4M+mfoLTX/AOPD5D6B03+Xh8gPkO/4f13UKzqVqVSTfmeb6naxj/Ql8j7F+gtN/l4fIn6D03+Xh8gOVcodBla0cXtBZ/qj7jV+d1vQpXeKNKMPgsH0Nb2VrarFGnGPwPn/AJ5LF0wOHLsUlcezKAAAAAAAAAAAAAAAASkBVFF+jBuSLdOOT3UKTbWN2YWlZw45tLJaTZyr3lOKjnfc61p9tCzs4pLGxq/CWlJL0tSPZZNnu63TFwT2KuSz1HB4/p4L2u5Se5i28tl64qZfc86K1pejxV1AACG4Ng4U0/8Aa9TjOUcxgzAJNySXc6bwfpv7LYemksSmb8Fe6zhdc5UYsHbHuW00KaWEvAylvDCR4ran4mTox9lHQ/8ATwS/TW6PTFbFqnHBfj2AqAAAgkgDWeNtFjq+hVoqOZxi2j5wr0J21xOjNYlB4Z9ZzgpwcXumsHAeZPD70vWXcU4/ZVd2RLnc7B3R3x9misglkGLjBeozcJZRZJyITEthsblZjuRrtlG7tXKKTeDF2tZppZM9bVVVp9MnlNErOK+nKryg6VaUWuxjqkWbzxLpPRUdWC2NPrU92Tt1MV3gaKS7OOC20StxO0AAJAAAAAAAAAAAXcv23+5p/EsLuX7b/c0/iB9V8pv3NH4I6XhM5rym/c0fgjpaAjoQ6EVACnoQ6EVACnoQ6EVACnoQ6EVACnoQ6EVACnoQ6EVACnoQ6EVACnoQ6EVACnoQ6EVACnoQ6EVACzFe0fPXPL/df5PoZfePnrnl/uv8gcNj2ZQVx7MoAAAAAAAAAAAAAAJK4xyQkX6cMkTLZSu5XKMMtGwaHYO5u4+y2kzG2Vs6tRRS3Z0nhrSo2tH0ko/DJovZ2uHx+6YZq1oxs7NRSxsY67rbvc9l3cJZSeyMLWqOcmVLTt6vi4YiFqT6mCESa3QiNIBIxl4Q0WmKxMyyWhWEr7UacEtk8tnXLOj6KlCnHZRWDVODtL/Z7b09SHtS7M3WhDc6WGnbXb551jmf5GeYj1D228PZMhSjsjzW8fZPbTWxtcldii6i3FblxASAAAAAhmscbaDDWtEqxUU6sFlM2dlMoqUXFrKfcMbVi0al8m3VtUtLmdCqsSg8FlnSOZvDErG9/b6MPs57vCObmMvP58Xx30gDAIV1cZdMjJ2tw01v2MU8F2lUaZLKstkuKFO/tnFrfGxzvV9NnaXEk44WTfLK5WEmW9Z06N5bSnFZljIXsORyqrTx4nnksGYvLSVGq4yWNzG1aeGZOljvt5miCuSKWg3wgABIAAAAAAAAu5ftv9zD4lhdy/bf7mHxA+rOU37mj8EdLRzTlN+5o/BHTEAAAAAAAAAAAAAAAAAAAAAAAAAAAFpfePnrnl/uv8n0KvvHz1zy/wB1/kDhsfuv4lBXH7r+JQAAAAAAAAAAAAlIJFyEdyNsq12mEcnut6OfAoo0s42Nh0XTJ3VeGF7OTVa2nR4uCbSyvDOjSq1I1Zrbv2N5qzVCioxS2RatLaFjaJJJM8tzXynuVb3eq4fG1ETp5bmtnKyeJvLKpy6pMpNEy7VK6hIADMMpoWnS1DUIR6W4p7mMjFykoxWW+yOmcK6QrKyjWml6Sa29xvw07pcTrXN/x8PbX3LYLO3VKlCnFYUVgy1CkeahDsZOjDCOh+ngZnflepQxE9MFhIt0l7JfitghUkVogkAAABBIAgElLQGL1/SaWsaXVtqkFJteznwPmzW9Kq6TqVW3qRxhvB9UdznPMrhNajZO+t4faw74RGlPl4PkruPbhb7EFUounKUJLDTwyCHCmJgCBBG0PZb13FpZMza3Ka6ZPY1yLcWsHut67RLbS2lviDRHWi61JGj3FvKnJxksNHVKNeNek6c9zWNd0KSbrU949yV/FlaJOnv2LLRk69BwljxPFUptEuhS+3mYK3EpYbdoAASAAAAAC7l+2/3NP4lhF6jJQrQk+yYH1Xyoz9DRx5I6UpSPn7gLmXYaHpqo14JtLzN0XOnR/wAv9QOm9THUzmXrp0f8v9SHzq0df/X+oHTut+Q62cv9dejflP5j116N+U/mB1DrfkOtnL/XXo35f6j116N+X+oHUOtjrfkcv9dejfl/qPXXo35f6gdQ6mOt+Ry/116N+X+o9dejfl/qB1DrY62cv9dejfl/qPXXo35f6gdQ635DqZy/116N+W/mPXXo35X6gdQ635DrZy/116N+X+o9dejfl/qB1DrY62cv9dejfl/qPXXo35T+YHT+tkqbOYLnVoz/APr/AFJ9dOjflr5gdLTfUz5654vN0zevXTo+f9P9TkXM7jK14jrt28UlkDmUfuv4lBUnhFIAAAAAAAAAlIJFcYtshlEbTCO56qVHLRTSotsy9jY1K9SMYRz7zC1tLuDDNpXNO06d1VjCMTpGj6XTsbdTcV1Y7nl0HRoWdFVJr2sbZMpc3GI9MexWvd6bhcSIW7q47rOyMTVq9TK69Vylg85Xmdu9ip2wEEkeJi3wEg9NjZ1L67p0Ka3kyYiZlqzZa4qTe0+IZnhXSHe38as4/Zx3OoUIKOElsjG6RpsNPs4U4pdWNzO0KXuOljpFYfOOocu3JzTb7L1GHYyFOGyLVKnstj1049tjYoq6ccIupEJYKkBUgAAAAAAAAAALVWnGtSlTmk4yWGmXSkDgnMThKelX8ruhD7Co87GgeJ9Ua3o9DWtOqW1aKba9lvwPnLiXQa+g6nUozi1Bv2W/IiXH5nH7Z74YUAGLmoK4TcWUgDIW9w01hmVjOFzRdOfisGuQm4vue63rtYwyW2l9MTrWjOm3UgtjV6tLGU1hnUfs7ul0TWW0avrOiOm3UhHYna/iytJqQwWWjJ1qDjJprc8lSnglfpfby4ILkolDQbolAACQAABkACuM5JbSaKlOb/jfzLWSU9wLycm0ut/M6dwVwB9YLZVJSbfuZy5PE4/E+k+TL/8AgRA8fqWf/GT6lv8AmTuCKgOG+pb/AJkepb/mTuWSMgcO9S3/ADI9S3/MnccjIHDvUt/zI9S3/MnccjIHDvUt/wAyPUt/zJ3HIyBw71Lf8yPUt/zJ3HIyBw71Lf8AMj1Lf8ydxyMgcO9S3/MkephJNt7L3ncn2Lcn9nL4AfHPHHDr4d1D0Ck8Psao5SSz1M6hzpf/AFxHK5N4An0k1/EyiTbeW8lOQBPgQAAAAAAJZAFSQSLkINkTLOtdohHLPTSpZaKqFBt9jKWVlKvUUIx+Jha2lzBx5tKmys5V6sYRi9zoWiaHC2pRqVI7+CGh6HC3hGpUis+Bma9ZU44iVrXej4nDRXrKEemJiK9fLwiqvXy3ueNvLyV5nbv4sUVgbywQDFYhJAyETomVUYuUkoptvwR0PhPQ1a0I3NWP2kllZXYwnC2gu7rRuKy+zj2R0ihQSioxWIrsi3gx/eXi+udR75+Gk+F2jSMnRp+4s0aJ76cMFt5pcpx2R6Yx7FEFsXooCcBE4AAAAAAAAAAAACCQBBq3GPClHiDT5YgvTxXsvHc2kh9gxtWLRqXyjqWn1tMvaltXg4yi8bnkO88f8FU9XtZ3ttBRrxWXhdzhlxb1LWvKjVi4zi8NMx04XJ4847bhZAYIVEFcJuLKAQlkqFw1jfcykJQuafRUwzXITcWe+hcNNbmTZS+ng1nQN3UpLY1GvbypzcZLDR1KhXhWg4Tw8mI1bQI1oupRWW+5K9izObzp4LLiZu90+pbzalFmNnRwSv0yRLxNEF+UNy247huiVAJaIDIAAALuABcX34n0xyaoT+jY1MPpx3PmiP34n1Vydilw7F+4DpsWVlEe5WAAAAAAAAAAAAAAAABD7FqX+nP4F19i1L7kvgB8u86dtcRyyXY6lzq/fiOWy+6BbAAAAAACUgCWSYrcqii9Ck34ETLZWm1MIZPVRo9ti5Rt8+BndL0WrdSjiLwarWdHj8abS8mn2E7mooRi8eZvmjaBTtIqrUw2erS9Io2FJSkl1HquLnGy7Fe93oeJwte1Ve4UE1HCwYutXy3uU1q7llHme73Zomdu3ixRVLk5dyMAGKxEaQAAGDL6Do1XVLuKUX6NPdljStNqandxpQi3HO7Oq6TplLTraNOlFJ43ZZw4pt5ee6x1SMNfjxz5l6bKyp2tCNKnFJJGSoUSmjDPdHvo0+2xeiNQ8RMzM7lXSp4PXGCKYQL0UEJS2K4kJFSQEgAAAAAAAAAAAAAAAAAClxTi4tZTOYcweBY3dOd/ZU8VFvJJHUSicIzi4ySaezTIlryY4vGpfJdWjUoVZU6kXGSeGmW32Oxcf8A+lc9Q0+G/eUUjkNajOhUlTqRcZJ4aZGnCz4LYrLRJJBCsFUZuLymUkAe6hctNZZlbe7XZvb3mup4PTSrNdyWyt5hlb7SqF9Tckl1M03UtDq20nt7Jt1td9L8z2z9Be0uipHv4hbx5tOT1bfpk15HmnSaN/wBV4a68yo/oapd6dXoSanF7eJK9TMwriylo9k6LRZlTZKzW+1jBBcccFOAz2pC7k4HiErn8UD6s5P8A/bsPgj5Tf3ofE+rOT/8A27D4IDpce5WUR7lYAAAAAAAAAAAAAAAAAsy+5P4F19i0/wDTn8APlznV+/Uctl906lzq/fqOXS+6BaBOBgCCUiekuRg34ETLKKqFEuQp5LsKLZ6qVu21hGM2WMeGbLFOhkyFvaOo1GKyzIWOiXFx09MX0vxwbppfDtG3hGdVe0abXdXjcKZlhNI4alVlGdRYj3Nvt7WjZU0oYzgvzqwowUIYSRjq9zk0Wu9BxuHFV6vc48TH1bhsoqVXNlo0zLq48cVgbyQGCG3QAAlJ6bGxrX9xGjRi233fkRZWVa+uI0aUW2+78jqXD+gUtKt4txTqvu2jfjxd0+XC6r1WvGrNKT/KVWg6DT0q1ilFeka3ZsFKiVUqTeHg9lOj7i/EREah4XJktktNre0UqS2PbTp4wU06ePA9MYksExiXEsFKWCtACQAAAAAAAAAAAAAAAAABDJAFOQ+xOBgCiUIzi4zWYtYaZy/jvl8rmE77T4pTW7ikdTwUzipLDWUw15McXjUvkyvb1barKlVg4zi8NMtYO68b8A0tVpSu7KCjXW7SXc4rfWFxp1xKjcU5Qkn4rBGnF5HGtj8/Z4wSQzFTMkp4IAF2FVx8T30LxRSxLcxbRKeBtlFmzULxSj7SKLnS7a+i5dm/IwtK4cfEyFvdtNYkS30yaa5qvDlWjNulHqRr9eyqUm1ODTOp07inUWJb/E813otveJuKSbJhbpncpnRa8CxKDRu+o8MVKTbpxyjX7jTa1JtSg1/gLVMzCuBGNz2yo42wWnS3Jb632tNe3D4n1Xyg/wC3ofBHyy4/aQ+J9RcpJ9PD8N/BBnFnTov2i4eaNRdXcuqfvDPS4ClSJ6gjSQRkZAkEZJyAAyRkCQRkZAkEdSIcgnSWWpf6cvgVOZZdRdMlnwBp8zc6qEnrCmlscofbB2vnHGMq72TeDjSo58CJlnFJlYUSpU2z1Qt35Hop27k8JbmM2b6ce0vHGjnwPRToN9kZe20a4rNdNN4+BtumcKKUIyrJI12u6GHhTLTLPS69dpQh3Ny0jhbaM66x5mxW+m21ktox2LlW5jBYi0abZHY4/B/JStreyh0wSRarXSSeDx1rl/iPFUqtvuaZtt18PGiq/XuM9meSUnLuRu2DXtdiugkgBmMACCQ9um6bX1G5jSoxe73fkX9H0S41auowg/R53lg6po2h22lW8YwinUxuyxjwTM+XnuqdYrhiceOdy8uhcO0NKoRbSlVfibDSo5ZXCk3ueulT80XojTxOTJbJfutO5KVLtseuECIQwX4xJYEYlxLASwVYAIkAAAAAAAAAAAAAAAAAAAAAAAAAAAAIwalxZwVZ8QW0pRhGFdLaWDbQGNqxaNS+Xtd4cvdCuZU69OXTnaSWxhj6m1jQ7PWbWVG4pRba2ljc4nxZy9vNHqzrW0XUod/ZWcETDkcnhzXzRohJMoSpzcZxaku6ZBEufMTE+QgkgiUCymVRqSiykBL107pxfc99C+axuYUrjNpjbKLabTSvIVFieGUXFha3kWnFGBp3Lj4nso3zi0+olurl08t3wrSak4Lua7dcP3FF+zFtZ7m+Ub9S7vJ6I1KFRe1FfIlYrn05VW0+tTnHqjjDO/8ALK6VHRYRexpl1pdpdv7qT9xsWhVqem26pxlhIN9c7qlG9UqmEz2Rus+JolrqqznPwMlDU9+/6mub+Xf4vHnJjizbo3C8y4qy8zVoams9z0w1JPxHeztxLNiVVeaKvS+9GBjqCx3/AFLiv4+Zl3w1zx7QzfWvMnrMPG/RUr5ef6juhhOC34ZZzKfSmMd97y279LxHdBGC34Zb0pHpjDvUFnv+pblqPv8A1I7oZRx7fhmXWKXcGCnqS8/1PPPU/wCr9SO9tji2lsE7pJdzyTvYKMt/DzNfqamt9/1PDV1NYe5j3rFODM+3POZ+bq6xE5tR0mvN7QfyOw6xZ0tQr9c8PB46Nha0O1NZRrnIvYun/poNlwzWq464NZNls+FKFNKVRGflVpwWIxS/weWreS33wa7ZHTxcCIXaNvRtYqMYxJqXXT91pGMq3efE8kq7ka5s6GPi1h7695Jr7x4qlzNvuWW22Rgwmy3XFEJc3LuQAQ2xEQEMkhhIAXKFvUuaihSi5SfgiYjc6YXyUpXutOoW0m3hLLNl4f4VuNUnGpUj00l3yZzhvgreNzer3qLRvtvbU6EFClBRivBIt4sHndnkup9cmf4YJ/8AryabplDTqCpUYJebMnTodi5TpZS2PXTpbdi1ERDy9rTadytxpYL9OngrVMuxiSxRGJcSwFHBOABIwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQ0SAKOlrcorUadem6dWClF90y8RgDmvFnLS3vlO509ejqd3FeJyDVNHvdJrunc0nHfvg+qDEaxw7YazScLijHq/EluQpZ+HXJG4fLxSdF4n5aXmnznWsYudHd4wc/rW1a3qOFanKEl4SWCJcnLx74/cLQwCSGhAJAAlSa7FICYlejXlEv0rxru2eIBMWZmnf4fc9dLUX5mtptMuRquJLOLy3Gx1GTljOxlIao89zSbG7kpYMhG7a3yU8ltWfUugYIycKJluFPVX5nphqr8zTI3vvLkb9+Zh3y61uDE/Zu0NW95ejq3vNIjqD8y6tQfmZRklotwI/Dd46t7y4tW27mjrUn5lxak8dyfka56fH4bo9W27lqWre80+WpPHcty1F/iHyEdP/AE26Wre8sz1b3mpvUH5lEr/3mPyS214EfhtMtV95556o/M1mV97y2733kfJLdXgxH2bBU1NvxPJPUZeZhJXb8yy7mTMZvLfXiRDLVb+We55p3sn4mOdSUil58zHuWK4Kw9UrmT8SxKo5eLKFsSRttikIy33YAIllEBJACUghEgmdAPVZ6fc31VQo0pSb8kdA4f4AjBQr3/fv0m2mKbS5fM6th40TG9y07RuG73V6sVTptU33kdN0ThW00mnFuEZ1vGTM/b2lG0gqVvTUIryR6Y0svLLuPFFYeM53VM3KnUz4WY0c+GC9CiX400i7GBtcyVunSwX4xwSo4KkgJwEioASAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACMDBIAonFSi4ySafgzVtd4G0zWoSk6ap1X/Eja2iCGNqxaNS+e+IeXWo6VOc6EXVpLthGm1aFWhNwqwcZLvk+tKlOFWLjOKkn4NGr65wHperwk1TVOo/GKGlDNwaz5o+byTfte5Yahp8pVLVOpBb4NKu7C5s6jhXozi14tEac3Jx8mP3Dy5AwSRpolABIEAkgJh6rP7zPajxWf3me1dihl/tL7D9MR/wBCpvnuSpPzIJNW3odHXLzKvSyXiUkDaO3av00l4sqVxLzLWCMDaO2F53EvMp9NJ+LKMIbDZ2KnUk/Ehzk/FkAbT2nVIZYATo7jAJCdAAyAAyAkIwSFu8LdjTG0xHtGCcHus9IvL6ajRoyeX5G6aPy6qVHGpfSxH8KNtMNrOZyuq8fj+53LRLayubuahQpSlJm56HwBXruNS9XRF+DOh6dw9Y6bSUaNGLa8WtzKKlhJItUwRHt5fm9dy5v44/EMXpuiWWmwiqFJKSWM4MmqedsF2FLDLypm/wBenDta153aViNH3F2MNuxeUCpRJYrcYFajgrSwAISJwSAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAhpSWGk17zD6nwxpeqRfprePU/FIzOCAiYifblGt8paVROpY1FGXhFGg6lwPrGmzalbyml4pH0rgonQp1f9SEZfFEaVcnEx3fJte2rW8mqtKUWvNFrY+nNS4P0nUoyVS3hFy3bUTTtU5SWlaTna1JLyQ0pZOn2j+suKkPJveo8r9XtE5U4qUV78mtXXDmqWmfSW08LyTIVbcbJX7PFZ/eZ7Tz29CtSm1OlOPxR6UUc1Z7tvrH0zaI4NYn2gAGh6PYAAkAAQAAhOwAEmwABG4gASb7Jsu07WvVeIUpt+6JMVlrtmpX3K2QZi14Y1S6klGhJZ7NpmyWHLPUa+HcNQT8mbIxWlQy9W4uL3ZoZ6LexurmWKNGc37kdf07lrYW6TuJObXhg2e00LTrGKVG2gmvHBurxvy5HI+o6x4xQ47pnAWqXrjOdOUIPzN30rlxZW3TO5xOSN6SwumKwvcMM31xVhwuR1Xk5vEzp4LXTLOyj029GMce49bjlYwXOnfJV0mxzZmZ8zK1GmvIuKGPArUCrBKFCj7ipIqwMBKCScACASAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIBIAgE4GAKGk+6TLNaztq8HGrRhJP3HpwQ0DTB3PCmk3K9q3SfmjC3HLbS6ifo4qLfmbrhk7mM0ifbdj5GXH/SdOYVuVcXn0deK/wAGKuuWF7Tf2U1L/B2PBUYzip+FunVOVX/Zwqpy71aGyi38InmnwHq9PvSk/wDB34hxT8DGcFPwsV67yo+754qcI6vTkv8A4s2vgUfVbVv5Or8j6IdKD7xXyI9BT/AvkY/49W2PqHlR+Hzx9VtW/k6nyL1Lg7V6n/izX+D6B9DT/AvkSqcF2ivkP8epP1Dyp/Dg0OAtXn/9Ml/g9FPl1q08Zi4/GJ3PBJl8FGq3XOVb7uQW3K25qRTqVVF+9GVtuVdCPS61WMvNYOk4HYyjFX8Kt+p8q/uzT7bl5o9CScqSlgzVtw5plrh07aKa9xlgZRWI9Kt8+S87tZajRpQSUacUl5Iq3TK8DBk1zO1BKRVgIIU9I6SsAUdJVgkAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//Z" style="width:64px;height:64px;object-fit:contain;opacity:0.88;border-radius:50%;-webkit-print-color-adjust:exact;print-color-adjust:exact;" alt="Ahmadiyya Portugal" />`;

  // Emblem SVG
  const emblem = `<svg viewBox="0 0 60 60" fill="none" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%;">
    <circle cx="30" cy="30" r="27" stroke="rgba(232,196,74,0.7)" stroke-width="1.5"/>
    <path d="M30 8 L52 22 L52 44 L30 56 L8 44 L8 22 Z" stroke="rgba(232,196,74,0.5)" stroke-width="1.2" fill="none"/>
    <circle cx="30" cy="32" r="10" fill="rgba(232,196,74,0.12)"/>
    <path d="M23 32 Q30 20 37 32 Q30 44 23 32Z" fill="rgba(232,196,74,0.65)"/>
  </svg>`;

  return `
<div class="badge" style="
  width:340px;background:#fdf8f0;border-radius:14px;overflow:hidden;
  font-family:'Crimson Pro',Georgia,serif;
  box-shadow:0 0 0 1px rgba(0,33,66,0.12),0 8px 32px rgba(0,33,66,0.18);
  -webkit-print-color-adjust:exact;print-color-adjust:exact;
  page-break-inside:avoid;
">
  <!-- Flag bar -->
  <div style="display:flex;height:9px;-webkit-print-color-adjust:exact;print-color-adjust:exact;">
    <div style="flex:2;background:#006600;-webkit-print-color-adjust:exact;print-color-adjust:exact;"></div>
    <div style="flex:3;background:#CC0000;-webkit-print-color-adjust:exact;print-color-adjust:exact;"></div>
  </div>

  <!-- Header — always navy for consistency across all categories -->
  <div style="
    background:#003366;padding:14px 16px 12px;text-align:center;position:relative;overflow:hidden;
    -webkit-print-color-adjust:exact;print-color-adjust:exact;
  ">
    <div style="position:relative;z-index:2;display:flex;align-items:center;justify-content:center;gap:12px;">
      <div style="width:32px;height:32px;opacity:0.55;flex-shrink:0;">${emblem}</div>
      <div>
        <div style="font-size:0.9rem;color:rgba(232,196,74,1);letter-spacing:1px;font-family:'Amiri','Traditional Arabic',serif;direction:rtl;line-height:1.4;margin-bottom:3px;-webkit-print-color-adjust:exact;print-color-adjust:exact;">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</div>
        <div style="font-size:0.48rem;text-transform:uppercase;letter-spacing:2px;color:#e8c44a;font-weight:600;margin-bottom:2px;-webkit-print-color-adjust:exact;print-color-adjust:exact;">Ahmadiyya Muslim Jama'at Portugal</div>
        <div style="font-family:'Playfair Display',serif;font-size:1.05rem;font-weight:700;color:#ffffff;font-style:italic;-webkit-print-color-adjust:exact;print-color-adjust:exact;">${eventTitle}</div>
      </div>
    </div>
  </div>

  <!-- Gold divider -->
  <div style="height:3px;background:linear-gradient(90deg,transparent 0%,#e8c44a 20%,#e8c44a 80%,transparent 100%);opacity:0.7;-webkit-print-color-adjust:exact;print-color-adjust:exact;"></div>

  <!-- Body -->
  <div style="
    padding:16px 18px 14px;display:flex;align-items:center;gap:16px;
    background:#fdf8f0;border-left:4px solid ${col.bg};
    -webkit-print-color-adjust:exact;print-color-adjust:exact;
  ">
    <!-- Avatar -->
    <div style="
      width:64px;height:64px;border-radius:50%;flex-shrink:0;
      background:linear-gradient(135deg,${col.bg},${col.dark});
      display:flex;align-items:center;justify-content:center;
      font-family:'Playfair Display',serif;font-size:1.8rem;font-weight:700;color:#fff;
      box-shadow:0 0 0 3px #fdf8f0,0 0 0 4px rgba(0,51,102,0.2),0 4px 14px rgba(0,0,0,0.22);
      -webkit-print-color-adjust:exact;print-color-adjust:exact;
    ">${initial}</div>

    <!-- Info -->
    <div style="flex:1;min-width:0;z-index:1;">
      <div style="font-family:'Playfair Display',serif;font-size:1.3rem;font-weight:700;color:#1a1a2e;line-height:1.15;margin-bottom:7px;">
        ${escHtml(member.firstName || member.name)}<br>
        <span style="font-weight:400;font-style:italic;">${escHtml(member.lastName || '')}</span>
      </div>
      <span style="
        display:inline-block;padding:3px 12px;border-radius:50px;
        font-size:0.67rem;font-weight:700;text-transform:uppercase;letter-spacing:1.2px;
        color:#fff;background:${col.bg};margin-bottom:6px;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      ">${badgeCatLabel}</span>
      ${genderLine}
      ${locationLine}
    </div>

    <!-- Mosque -->
    <div style="flex-shrink:0;margin-left:auto;padding-right:4px;">${mosque}</div>
  </div>

  <!-- Azulejo tile separator -->
  <div style="
    height:4px;opacity:0.75;
    background:repeating-linear-gradient(90deg,#003366 0px,#003366 8px,#e8c44a 8px,#e8c44a 16px,#CC0000 16px,#CC0000 24px,#006600 24px,#006600 32px,#fff 32px,#fff 34px);
    -webkit-print-color-adjust:exact;print-color-adjust:exact;
  "></div>

  <!-- Footer -->
  <div style="
    padding:10px 18px 13px;display:flex;align-items:center;justify-content:space-between;
    background:#ffffff;border-top:1px solid #f0e8d5;
    -webkit-print-color-adjust:exact;print-color-adjust:exact;
  ">
    <div>
      <div style="font-size:0.58rem;text-transform:uppercase;letter-spacing:1.5px;color:#8a8aa0;font-weight:600;">${regIdLabel}</div>
      <div style="font-size:0.82rem;font-weight:700;color:#003366;letter-spacing:1.5px;font-family:monospace;">${chandaOrId}</div>
    </div>
    <div style="display:flex;gap:1.5px;height:28px;align-items:flex-end;">${bars}</div>
  </div>

  <!-- Bottom azulejo strip -->
  <div style="
    height:6px;
    background:repeating-linear-gradient(90deg,#003366 0px,#003366 12px,#fff 12px,#fff 13px,#e8c44a 13px,#e8c44a 24px,#fff 24px,#fff 25px,#CC0000 25px,#CC0000 36px,#fff 36px,#fff 37px,#006600 37px,#006600 48px,#fff 48px,#fff 49px);
    -webkit-print-color-adjust:exact;print-color-adjust:exact;
  "></div>
</div>`;
}

// Returns inline style string for badge-card wrapper
function badgeCardStyle() {
  return 'width:340px;background:#fdf8f0;border-radius:14px;overflow:hidden;font-family:Crimson Pro,Georgia,serif;page-break-inside:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact;';
}

// =============================================
// PRINT — ALL BADGES IN A CATEGORY
// =============================================
// =============================================
// ENRICH A LIST WITH GENDER FROM CHILDREN API
// Used before any batch print that may include children.
// Fetches the children endpoint (cached) and stamps gender
// onto every child in the list whose gender is missing.
// =============================================
async function enrichListWithGender(list) {
  const childrenInList = list.filter(m => m.category === 'Children');
  if (childrenInList.length === 0) return list;

  const childrenWithGender = await loadCategoryMembers('children');

  // Build a map: id → raw gender string from children API
  const genderMap = {};
  childrenWithGender.forEach(c => {
    const raw = String(
      c.gender ?? c.Gender ?? c.sex ?? c.Sex ?? ''
    ).trim().toLowerCase();
    let g = '';
    if (raw === 'm' || raw === 'male' || raw === 'masculine' || raw === 'masculino') g = 'M';
    else if (raw === 'f' || raw === 'female' || raw === 'feminine' || raw === 'feminino') g = 'F';
    if (g) genderMap[String(c.id)] = g;
  });

  console.log('=== genderMap for batch print:', genderMap);

  return list.map(m => {
    if (m.category !== 'Children') return m;
    const g = genderMap[String(m.id)];
    if (!g) return m;
    // Normalise existing gender too in case it came through oddly
    const existing = String(m.gender || '').trim().toLowerCase();
    const alreadySet = existing === 'm' || existing === 'f';
    if (alreadySet) return m;
    return { ...m, gender: g };
  });
}

async function printAllCategoryBadges(page) {
  let data = await loadCategoryMembers(page);
  if (data.length === 0) return;

  // Always enrich children with gender before printing
  data = await enrichListWithGender(data);
  doPrint(data);
}

// =============================================
// PRINT — ALL MEMBERS (from members page)
// When a category is selected → use the full API category data
// When "All" is selected → use the members array
// =============================================
async function printAllMemberBadges() {
  const search = (document.getElementById('memberSearch')?.value || '').toLowerCase();
  const cat    = document.getElementById('categoryFilter')?.value || '';

  let list = [];

  if (cat) {
    // A specific category is selected — fetch the full list from API
    const page = catPageKey(cat);
    if (page) {
      list = await loadCategoryMembers(page);
      // Apply any text search on top
      if (search) {
        list = list.filter(m =>
          m.name.toLowerCase().includes(search) ||
          (m.email || '').toLowerCase().includes(search) ||
          (m.chandaNumber || '').toLowerCase().includes(search)
        );
      }
    } else {
      list = members.filter(m => m.category === cat);
    }
  } else {
    // All categories — use the all-members array
    list = members.filter(m => {
      return !search
        || m.name.toLowerCase().includes(search)
        || (m.email || '').toLowerCase().includes(search)
        || (m.chandaNumber || '').toLowerCase().includes(search);
    });
  }

  if (list.length === 0) {
    showToast(currentLang === 'pt' ? 'Nenhum membro para imprimir' : 'No members to print');
    return;
  }

  // Enrich any children in the list with gender from the children API
  list = await enrichListWithGender(list);

  doPrint(list);
}

// =============================================
// MEMBER DETAIL MODAL (text view)
// =============================================
function openModal(id) {
  const m = members.find(m => String(m.id) === String(id));
  if (!m) return;

  const body = document.getElementById('modalBody');
  body.innerHTML = `
    <div style="display:flex;align-items:center;gap:14px;margin-bottom:22px;">
      <div style="width:56px;height:56px;background:${CATEGORY_COLORS[m.category] || '#333'};
        border-radius:50%;display:flex;align-items:center;justify-content:center;
        color:white;font-size:1.6rem;font-family:'Playfair Display',serif;font-weight:700;flex-shrink:0">
        ${(m.firstName || m.name || '?').charAt(0).toUpperCase()}
      </div>
      <div>
        <div class="modal-name">${escHtml(m.name)}</div>
        <span class="cat-badge cat-${m.category}">${catLabel(m.category)}</span>
      </div>
    </div>
    <div class="modal-detail-row">
      <i class="fas fa-hashtag"></i>
      <div><div class="modal-detail-label">Nº Chanda</div>
      <div class="modal-detail-val">${m.chandaNumber || '—'}</div></div>
    </div>
    <div class="modal-detail-row">
      <i class="fas fa-envelope"></i>
      <div><div class="modal-detail-label">Email</div>
      <div class="modal-detail-val">${m.email || '—'}</div></div>
    </div>
    <div class="modal-detail-row">
      <i class="fas fa-phone"></i>
      <div><div class="modal-detail-label">${currentLang === 'pt' ? 'Telefone' : 'Phone'}</div>
      <div class="modal-detail-val">${m.phone || '—'}</div></div>
    </div>
    <div class="modal-detail-row">
      <i class="fas fa-calendar-alt"></i>
      <div><div class="modal-detail-label">${currentLang === 'pt' ? 'Data de Registo' : 'Registration Date'}</div>
      <div class="modal-detail-val">${formatDate(m.date)}</div></div>
    </div>
    <div style="display:flex;gap:10px;margin-top:16px;">
      <button class="btn-secondary" style="flex:1;justify-content:center" onclick="openBadgeModal('${m.id}')">
        <i class="fas fa-id-badge"></i>&nbsp;${currentLang === 'pt' ? 'Ver Crachá' : 'View Badge'}
      </button>
      <button class="btn-primary" style="flex:1;justify-content:center" onclick="printSingleBadge('${m.id}');closeModal()">
        <i class="fas fa-print"></i>&nbsp;${currentLang === 'pt' ? 'Imprimir' : 'Print'}
      </button>
    </div>
  `;

  document.getElementById('modalOverlay').classList.add('show');
}

function closeModal() {
  document.getElementById('modalOverlay').classList.remove('show');
}

document.getElementById('modalOverlay').addEventListener('click', (e) => {
  if (e.target === document.getElementById('modalOverlay')) closeModal();
});

// =============================================
// EXPORT CSV
// =============================================
function exportCSV() {
  const headers = ['Nome','Chanda','Categoria','Email','Telefone','Data Registo'];
  const rows = members.map(m => [
    m.name, m.chandaNumber, m.category, m.email, m.phone, formatDate(m.date)
  ].map(v => `"${(v || '').replace(/"/g, '""')}"`));

  const csv  = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url;
  a.download = 'membros_exportados.csv';
  a.click();
  URL.revokeObjectURL(url);
  showToast(TRANSLATIONS[currentLang].copied);
}

// =============================================
// CLEAR DATA
// =============================================
function clearAllData() {
  if (!confirm(currentLang === 'pt'
    ? 'Tem a certeza? Todos os dados serão apagados.'
    : 'Are you sure? All data will be cleared.')) return;
  members = [];
  categoryData = {};
  renderDashboard();
  renderMembersTable();
  showToast(TRANSLATIONS[currentLang].cleared);
}

// =============================================
// TOAST
// =============================================
function showToast(msg) {
  const toast = document.getElementById('toast');
  document.getElementById('toastMsg').textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 3200);
}

// =============================================
// LOGOUT
// =============================================
function logout() {
  localStorage.removeItem('jalsa_jwt');
  localStorage.removeItem('jalsa_role');
  localStorage.removeItem('jalsa_user');
  localStorage.removeItem('jalsa_chanda');
  window.location.href = '/index.html';
}

// =============================================
// HELPERS
// =============================================
function formatDate(iso) {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    if (isNaN(d)) return '—';
    return d.toLocaleDateString(currentLang === 'pt' ? 'pt-PT' : 'en-GB');
  } catch { return '—'; }
}

function escHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function catLabel(cat) {
  if (cat === 'Children'   && currentLang === 'pt') return 'Crianças';
  if (cat === 'Guest'      && currentLang === 'pt') return 'Visitante';
  if (cat === 'Ansarullah' && currentLang === 'pt') return 'Ansarullah';
  return cat;
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}