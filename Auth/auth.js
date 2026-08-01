'use strict';

// =============================================
// CONFIG
// =============================================
// const API_BASE = 'https://localhost:7248';
const API_BASE = 'https://jalasaptreg-awb8fhg8edgpghfe.southafricanorth-01.azurewebsites.net';
const ROUTES = {
  Admin: '/Admin/admin-dashboard.html',
  Adult: '/Adult/adult-dashboard.html',
  Guest: '/Guest/guest-dashboard.html',
};

const TOKEN_KEY = 'jalsa_jwt';
const ROLE_KEY  = 'jalsa_role';
const USER_KEY  = 'jalsa_user';
const CHANDA_KEY = 'jalsa_chanda';
// =============================================
// TRANSLATIONS
// =============================================
const T = {
  pt: {
    errRequired:     'Por favor, preencha todos os campos obrigatórios.',
    errPwdMatch:     'As palavras-passe não coincidem.',
    errPwdLen:       'A palavra-passe deve ter pelo menos 8 caracteres.',
    errInvalidCreds: 'Credenciais inválidas. Verifique e tente novamente.',
    errServer:       'Erro de servidor. Tente novamente mais tarde.',
    errNetwork:      'Sem ligação. Verifique a sua internet.',
    errAdminOnly:    'Acesso negado. Credenciais de administrador inválidas.',
    successReg:      'Conta criada com sucesso! A redirecionar...',
    successLogin:    'Sessão iniciada. A redirecionar...',
    loading:         'A processar...',
  },
  en: {
    errRequired:     'Please fill in all required fields.',
    errPwdMatch:     'Passwords do not match.',
    errPwdLen:       'Password must be at least 8 characters.',
    errInvalidCreds: 'Invalid credentials. Please check and try again.',
    errServer:       'Server error. Please try again later.',
    errNetwork:      'No connection. Please check your internet.',
    errAdminOnly:    'Access denied. Invalid administrator credentials.',
    successReg:      'Account created successfully! Redirecting...',
    successLogin:    'Signed in. Redirecting...',
    loading:         'Processing...',
  }
};

// =============================================
// STATE
// =============================================
let currentLang  = 'pt';
let currentPanel = 'landing';

// =============================================
// INIT
// =============================================
document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(window.location.search);
  const forceLogout = params.get('logout') === '1';

  if (forceLogout) {
    // Clear everything and show the form clean
    clearSession();
  } else {
    const existingToken = localStorage.getItem(TOKEN_KEY);
    const existingRole  = localStorage.getItem(ROLE_KEY);
    if (existingToken && existingRole && ROUTES[existingRole]) {
      redirectByRole(existingRole);
      return;
    }
  }

  setLang('pt');
  applyPlaceholders('pt');
  showPanel('landing');
});

// =============================================
// SESSION HELPERS
// =============================================
function storeSession(token, role, user, chandaNumber) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(ROLE_KEY,  role);
  localStorage.setItem(USER_KEY,  JSON.stringify(user));
  if (user && user.chandaNumber) {
    localStorage.setItem('jalsa_chanda', user.chandaNumber);
  }
  // localStorage.setItem(CHANDA_KEY, chandaNumber);
}

function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(ROLE_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem('jalsa_chanda');
}

function redirectByRole(role) {
  const route = ROUTES[role];
  if (!route) {
    console.error('Unknown role:', role);
    clearSession();          // wipe bad session so login shows next time
    return;
  }
  window.location.href = route;
}

// =============================================
// LANGUAGE
// =============================================
function setLang(lang) {
  currentLang = lang;
  document.documentElement.lang = lang;
  document.body.dataset.lang = lang;

  document.querySelectorAll('[data-pt]').forEach(el => {
    const v = el.dataset[lang];
    if (v !== undefined) el.textContent = v;
  });

  applyPlaceholders(lang);

  document.querySelectorAll('option[data-pt]').forEach(opt => {
    const v = opt.dataset[lang];
    if (v) opt.textContent = v;
  });

  document.querySelectorAll('.lang-btn').forEach(btn => {
    const isActive = btn.id === `btn${lang.charAt(0).toUpperCase()}${lang.slice(1)}`;
    btn.classList.toggle('active', isActive);
  });
}

function applyPlaceholders(lang) {
  document.querySelectorAll(`[data-${lang}-placeholder]`).forEach(el => {
    el.placeholder = el.dataset[`${lang}Placeholder`] || '';
  });
}

// =============================================
// PANEL NAVIGATION
// =============================================
function showPanel(panelId) {
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  const target = document.getElementById(`panel-${panelId}`);
  if (target) {
    target.classList.add('active');
    currentPanel = panelId;
  }
  clearErrors();
  const rp = document.querySelector('.right-panel');
  if (rp) rp.scrollTop = 0;
}

function clearErrors() {
  document.querySelectorAll('.error-box').forEach(el => {
    el.style.display = 'none';
    el.textContent = '';
  });
}

// =============================================
// FORM HELPERS
// =============================================
function setLoading(submitId, loading) {
  const btn = document.getElementById(submitId);
  if (!btn) return;
  const textEl  = btn.querySelector('.btn-text');
  const arrowEl = btn.querySelector('.fa-arrow-right');
  const spinEl  = btn.querySelector('.btn-spinner');

  btn.disabled = loading;
  if (textEl)  textEl.textContent     = loading ? T[currentLang].loading : (textEl.dataset.original || textEl.textContent);
  if (arrowEl) arrowEl.style.display  = loading ? 'none' : '';
  if (spinEl)  spinEl.style.display   = loading ? '' : 'none';
}

function showError(boxId, msg) {
  const box = document.getElementById(boxId);
  if (!box) return;
  box.textContent = msg;
  box.style.display = 'flex';
}

function v(id) {
  const el = document.getElementById(id);
  return el ? el.value.trim() : '';
}

// =============================================
// PASSWORD TOGGLE
// =============================================
function togglePwd(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  const icon = btn.querySelector('i');
  if (icon) icon.className = show ? 'fas fa-eye-slash' : 'fas fa-eye';
}

// =============================================
// API CALL HELPER
// =============================================
async function apiCall(endpoint, body) {
  const t = T[currentLang];
  try {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept':       'application/json',
      },
      body: JSON.stringify(body),
    });

    const data = await res.json().catch(() => null);

    if (!res.ok) {
      throw new Error(
        data?.message || (res.status === 401 ? t.errInvalidCreds : t.errServer)
      );
    }

    return data;
  } catch (err) {
    // fetch() itself throws TypeError on network failure
    if (err.name === 'TypeError') throw new Error(t.errNetwork);
    throw err;
  }
}

// =============================================
// MEMBER REGISTER  →  POST /api/AdultControllers
// =============================================
async function handleMemberRegister(e) {
  e.preventDefault();
  clearErrors();

  const firstName = v('mr-firstName');
  const lastName  = v('mr-lastName');
  const chanda    = v('mr-chanda');
  const category  = v('mr-category');
  const email     = v('mr-email');
  const phone     = v('mr-phone');
  const gender    = v('mr-gender');

  if (!firstName || !lastName || !chanda || !category || !email) {
    showError('mr-error', T[currentLang].errRequired);
    return;
  }

  setLoading('mr-submit', true);

  try {
    const data = await apiCall('/api/AdultControllers', {
      firstName,
      lastName,
      chandaNumber: Number(chanda),
      auxiliaryBody: category,
      email,
      phoneNumber: phone,
      gender,
    });

    if (!data?.status) {
      throw new Error(data?.message || T[currentLang].errServer);
    }

   const token = data.data.token;
    const user  = data.data.user;
    if (user) {
      localStorage.setItem('jalsa_user', JSON.stringify(user));
    }
    // if (!user) {
    //   throw new Error('User data not returned from server');
    // }

    // ✅ store user only
    localStorage.setItem('jalsa_user', JSON.stringify(user));
    localStorage.setItem('jalsa_jwt', token);
    localStorage.setItem('jalsa_chanda', user.chandaNumber);

    showToast(T[currentLang].successReg);

    setTimeout(() => redirectByRole('Adult'), 1400);

  } catch (err) {
    showError('mr-error', err.message);
  } finally {
    setLoading('mr-submit', false);
  }
}
// =============================================
// MEMBER LOGIN  →  POST /api/AuthControllers/adult-login
// =============================================
async function handleMemberLogin(e) {
  e.preventDefault();
  clearErrors();
 
  const chanda   = v('ml-chanda');
  // const password = v('ml-password');
 
  if (!chanda) {
    showError('ml-error', T[currentLang].errRequired);
    return;
  }
 
  setLoading('ml-submit', true);
 
  try {
    const data = await apiCall('/api/AuthControllers/adult-login', {
      chandaNumber: chanda,
      // password,
    });
 
    const token = data.token;
    
    if (!token) throw new Error(T[currentLang].errInvalidCreds);
 
    // Decode JWT — backend only returns { token }
    const payload = JSON.parse(atob(token.split('.')[1]));
    const role    = payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role']
                 ?? payload['role']
                 ?? 'Adult';
    const chandaFromToken = payload['ChandaNumber'] ?? payload['chandaNumber'] ?? chanda;
    const emailFromToken  = payload['email'] ?? '';
 
    localStorage.setItem('jalsa_chanda', chandaFromToken);
    storeSession(token, role, { chandaNumber: chandaFromToken, email: emailFromToken });
    showToast(T[currentLang].successLogin);
    setTimeout(() => redirectByRole(role), 1200);
 
  } catch (err) {
    showError('ml-error', err.message);
  } finally {
    setLoading('ml-submit', false);
  }
}

// =============================================
// GUEST REGISTER  →  POST /api/GuestControllers
// =============================================
async function handleGuestRegister(e) {
  e.preventDefault();
  clearErrors();

  const firstName = v('gr-firstName');
  const lastName  = v('gr-lastName');
  const email     = v('gr-email');
  const phone     = v('gr-phone');
  const gender = v('gr-gender')

  // ── FIX: validate using the local variables, not undefined ones ──
  if (!firstName || !lastName || !email || !gender) {
    showError('gr-error', T[currentLang].errRequired);
    return;
  }

  setLoading('gr-submit', true);

  try {
    const data = await apiCall('/api/GuestControllers', {
      firstName,
      lastName,
      email,
      phoneNumber: phone,
      gender,
    });
    const inner = data.data; 
    console.log("data", inner)

storeSession(inner.token, inner.role || 'Guest', inner.user || {});
    // storeSession(data.token, data.role || 'Guest', data.user || {});
    showToast(T[currentLang].successReg);
    setTimeout(() => redirectByRole(data.role || 'Guest'), 1400);

  } catch (err) {
    showError('gr-error', err.message);
  } finally {
    setLoading('gr-submit', false);
  }
}

// =============================================
// GUEST LOGIN  →  POST /api/AuthControllers/Guest-login
// =============================================
async function handleGuestLogin(e) {
  e.preventDefault();
  clearErrors();

  const email    = v('gl-email');

  if (!email) {
    showError('gl-error', T[currentLang].errRequired);
    return;
  }

  setLoading('gl-submit', true);

  try {
    const data = await apiCall('/api/AuthControllers/Guest-login', {
      email
    });

    storeSession(data.token, data.role || 'Guest', data.user || {});
    showToast(T[currentLang].successLogin);
    setTimeout(() => redirectByRole(data.role || 'Guest'), 1200);

  } catch (err) {
    showError('gl-error', err.message);
  } finally {
    setLoading('gl-submit', false);
  }
}

// =============================================
// ADMIN LOGIN  →  POST /api/AuthControllers/admin-login
// =============================================
async function handleAdminLogin(e) {
  e.preventDefault();
  clearErrors();

  const email = v('al-username');
  const password = v('al-password');

  if (!email || !password) {
    showError('al-error', T[currentLang].errRequired);
    return;
  }

  setLoading('al-submit', true);

  try {
    const data = await apiCall('/api/AuthControllers/admin-login', {
      email,
      password,
    });

    // ✅ Token is at data.token directly
    const token = data.token;
    if (!token) throw new Error(data.message || T[currentLang].errInvalidCreds);

    // ✅ Decode JWT and extract role
    const payload = JSON.parse(atob(token.split('.')[1]));
    const role =
      payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role']
      ?? payload['role'];

    if (role !== 'Admin') {
      throw new Error(T[currentLang].errAdminOnly);
    }

    storeSession(token, 'Admin', data.user ?? {});
    showToast(T[currentLang].successLogin);
    setTimeout(() => redirectByRole('Admin'), 1200);

  } catch (err) {
    showError('al-error', err.message);
  } finally {
    setLoading('al-submit', false);
  }
}

// =============================================
// TOAST
// =============================================
function showToast(msg) {
  const toast = document.getElementById('toast');
  document.getElementById('toastMsg').textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 3500);
}


