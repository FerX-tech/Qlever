import * as backend from './backend.js';
import * as ui from './ui.js';
import { $, el, icon, openMenu } from './ui.js';

const modal = $('auth');
const form = $('auth-form');
const errorBox = $('auth-error');
const button = $('account');

let user = null;
let mode = 'login';
let onChange = () => {};

function avatar(person) {
  const box = el('span', 'avatar', person.name.trim().charAt(0).toUpperCase());
  if (person.picture && /^https:\/\//.test(person.picture)) {
    const img = el('img');
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('load', () => box.replaceChildren(img), { once: true });
    img.src = person.picture;
  }
  return box;
}

function renderButton() {
  button.replaceChildren();
  button.classList.toggle('signed-in', Boolean(user));
  if (user) {
    button.append(avatar(user), el('span', 'account-name', user.name));
    button.setAttribute('aria-label', `Cuenta de ${user.name}`);
  } else {
    button.append(icon('user', 16), el('span', 'account-name', 'Iniciar sesión'));
    button.setAttribute('aria-label', 'Iniciar sesión');
  }
}

function setMode(next) {
  mode = next;
  const register = mode === 'register';
  $('auth-title').textContent = register ? 'Crea tu cuenta' : 'Inicia sesión';
  $('auth-name-field').hidden = !register;
  $('auth-name').required = register;
  $('auth-password').autocomplete = register ? 'new-password' : 'current-password';
  $('auth-submit').textContent = register ? 'Crear cuenta' : 'Entrar';
  $('auth-switch-text').textContent = register ? '¿Ya tienes cuenta?' : '¿No tienes cuenta?';
  $('auth-switch').textContent = register ? 'Inicia sesión' : 'Créala gratis';
  errorBox.hidden = true;
}

function showError(err) {
  errorBox.textContent = err?.message || 'No se pudo completar. Inténtalo de nuevo.';
  errorBox.hidden = false;
}

async function finish(promise) {
  errorBox.hidden = true;
  try {
    const next = await promise;
    closeModal();
    setUser(next);
  } catch (err) {
    showError(err);
  }
}

// Carga el botón oficial de Google solo cuando hace falta.
let googleScript;
const loadGoogle = () => (googleScript ??= new Promise((resolve, reject) => {
  const script = document.createElement('script');
  script.src = 'https://accounts.google.com/gsi/client';
  script.async = true;
  script.onload = () => (window.google?.accounts?.id ? resolve(window.google.accounts.id) : reject(new Error('Google no respondió.')));
  script.onerror = () => { googleScript = null; reject(new Error('No se pudo cargar el botón de Google. Revisa tu conexión.')); };
  document.head.append(script);
}));

function providerButton(provider) {
  const btn = el('button', `provider-btn provider-${provider.id}`);
  btn.type = 'button';
  const mark = el('span', 'provider-mark');
  mark.innerHTML = provider.id === 'claude'
    ? '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="8.5" r="3.7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4.5 20a7.5 7.5 0 0115 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
    : '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M22.5 12.3c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.5c2.1-1.9 3.3-4.7 3.3-8z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.5-2.7c-1 .7-2.3 1.1-3.8 1.1-2.9 0-5.4-2-6.3-4.6H2.1v2.8A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.7 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.1a11 11 0 0 0 0 9.8z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.6l3.1-3.1A11 11 0 0 0 2.1 7.1l3.6 2.8C6.6 7.4 9.1 5.4 12 5.4z"/></svg>';
  btn.append(mark, el('span', '', provider.label));
  return btn;
}

async function renderProviders() {
  const box = $('auth-providers');
  let providers = [];
  try { providers = await backend.auth.providers?.() ?? []; } catch { providers = []; }
  box.replaceChildren();
  for (const provider of providers) {
    const btn = providerButton(provider);
    if (provider.id === 'claude') {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        await finish(backend.auth.claude());
        btn.disabled = false;
      });
      box.append(btn);
    } else if (provider.id === 'google') {
      // Hasta que cargue el botón oficial se ve uno igual; si Google no carga, avisa al pulsarlo.
      const slot = el('div', 'google-slot');
      box.append(btn, slot);
      btn.addEventListener('click', () => loadGoogle().catch(showError));
      loadGoogle().then((gid) => {
        gid.initialize({
          client_id: provider.clientId,
          callback: ({ credential }) => finish(backend.auth.google(credential)),
          ux_mode: 'popup',
          context: 'signin',
        });
        const theme = document.documentElement.dataset.theme;
        const dark = theme === 'dark' || (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
        gid.renderButton(slot, { type: 'standard', theme: dark ? 'filled_black' : 'outline', size: 'large', text: 'continue_with', shape: 'pill', width: Math.min(360, box.clientWidth || 320), locale: 'es' });
        btn.hidden = true;
      }).catch(() => {});
    }
  }
  box.hidden = !providers.length;
  $('auth-or').hidden = !providers.length;
}

function openModal() {
  setMode('login');
  form.reset();
  ui.openModal(modal, $('auth-email'));
  renderProviders();
}

const closeModal = () => ui.closeModal(modal);

function setUser(next) {
  user = next;
  renderButton();
  onChange(user);
}

export const openLogin = () => { if (!user) openModal(); };
export const getUser = () => user;
// Para cambios que no son entrar o salir (por ejemplo, de plan): no reinicia el chat.
export function updateUser(next) {
  user = next && { ...next, name: next.name || user?.name || 'Tú', picture: next.picture ?? user?.picture ?? null };
  renderButton();
}

// menuItems: entradas extra del menú de la cuenta, delante de «Cerrar sesión».
export async function initAccount(callback, menuItems = []) {
  onChange = callback;
  try {
    user = await backend.auth.me();
  } catch {
    user = null;
  }
  renderButton();

  button.addEventListener('click', () => {
    if (!user) return openModal();
    openMenu(button, [
      { label: user.email || user.name, icon: 'user', onClick() {} },
      ...menuItems,
      {
        label: 'Cerrar sesión',
        icon: 'logout',
        onClick: async () => {
          await backend.auth.logout().catch(() => {});
          setUser(null);
        },
      },
    ]);
  });

  $('auth-close').addEventListener('click', closeModal);
  $('auth-switch').addEventListener('click', () => setMode(mode === 'login' ? 'register' : 'login'));
  modal.addEventListener('pointerdown', (event) => { if (event.target === modal) closeModal(); });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const submit = $('auth-submit');
    const fields = { name: $('auth-name').value.trim(), email: $('auth-email').value.trim(), password: $('auth-password').value };
    submit.disabled = true;
    await finish(mode === 'register' ? backend.auth.register(fields) : backend.auth.login(fields));
    submit.disabled = false;
  });

  return user;
}
