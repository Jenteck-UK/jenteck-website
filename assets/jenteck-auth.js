// Shared Jenteck account (Netlify Identity) helpers and sign-in modal.
// Styling follows the host page's --accent / --accent2 colours.
import {
  getUser,
  login,
  signup,
  logout,
  requestPasswordRecovery,
  handleAuthCallback,
  updateUser,
  onAuthChange,
  AuthError,
  MissingIdentityError,
} from 'https://esm.sh/@netlify/identity@2.0.0';

export { getUser, onAuthChange };

export function displayName(user) {
  if (!user) return '';
  return user.name || user.userMetadata?.full_name || (user.email || '').split('@')[0] || 'Jenteck user';
}

const STYLES = `
  .ja-backdrop { position: fixed; inset: 0; z-index: 1000; background: rgba(4,6,14,0.75); backdrop-filter: blur(8px); display: none; align-items: center; justify-content: center; padding: 20px; }
  .ja-backdrop.open { display: flex; animation: jaFade 0.25s ease; }
  @keyframes jaFade { from { opacity: 0; } to { opacity: 1; } }
  .ja-modal { width: 100%; max-width: 400px; background: var(--surface, #0e1428); border: 1px solid var(--border, #1e2a4a); border-radius: 20px; padding: 28px; box-shadow: 0 20px 60px rgba(0,0,0,0.5); position: relative; font-family: 'DM Sans', sans-serif; color: var(--text, #e8eaf6); }
  .ja-close { position: absolute; top: 14px; right: 14px; background: none; border: none; color: var(--muted, #6b7db3); font-size: 20px; cursor: pointer; }
  .ja-close:hover { color: var(--text, #e8eaf6); }
  .ja-brand { display: flex; align-items: center; gap: 10px; font-family: 'Orbitron', monospace; font-weight: 900; letter-spacing: 2px; font-size: 15px; margin-bottom: 6px; }
  .ja-brand-icon { width: 32px; height: 32px; border-radius: 8px; display: flex; align-items: center; justify-content: center; color: #fff; background: linear-gradient(135deg, var(--accent, #6d5efc), var(--accent2, #00d4ff)); box-shadow: 0 0 20px rgba(109,94,252,0.4); }
  .ja-sub { color: var(--muted, #6b7db3); font-size: 13px; margin-bottom: 20px; line-height: 1.5; }
  .ja-tabs { display: flex; gap: 6px; background: var(--card, #121830); border: 1px solid var(--border, #1e2a4a); border-radius: 12px; padding: 4px; margin-bottom: 18px; }
  .ja-tab { flex: 1; background: none; border: none; color: var(--muted, #6b7db3); padding: 8px; border-radius: 8px; font: 600 13px 'DM Sans', sans-serif; cursor: pointer; transition: all 0.2s; }
  .ja-tab.active { background: var(--border, #1e2a4a); color: var(--text, #e8eaf6); }
  .ja-form { display: flex; flex-direction: column; gap: 12px; }
  .ja-label { font-size: 11px; font-weight: 600; color: var(--muted, #6b7db3); text-transform: uppercase; letter-spacing: 1px; margin-bottom: -6px; }
  .ja-input { width: 100%; background: var(--card, #121830); border: 1px solid var(--border, #1e2a4a); color: var(--text, #e8eaf6); padding: 11px 14px; border-radius: 10px; font: 14px 'DM Sans', sans-serif; outline: none; transition: border-color 0.2s; }
  .ja-input:focus { border-color: var(--accent, #6d5efc); }
  .ja-submit { margin-top: 6px; background: linear-gradient(135deg, var(--accent, #6d5efc), var(--accent2, #00d4ff)); color: #fff; border: none; padding: 12px; border-radius: 10px; font: 600 14px 'DM Sans', sans-serif; cursor: pointer; transition: opacity 0.2s; }
  .ja-submit:disabled { opacity: 0.6; cursor: wait; }
  .ja-link { background: none; border: none; color: var(--muted, #6b7db3); font: 13px 'DM Sans', sans-serif; cursor: pointer; text-decoration: underline; align-self: center; }
  .ja-link:hover { color: var(--text, #e8eaf6); }
  .ja-msg { font-size: 13px; padding: 10px 12px; border-radius: 10px; display: none; line-height: 1.4; }
  .ja-msg.show { display: block; }
  .ja-msg.error { background: rgba(252,94,94,0.1); border: 1px solid rgba(252,94,94,0.3); color: #fca5a5; }
  .ja-msg.ok { background: rgba(16,212,142,0.1); border: 1px solid rgba(16,212,142,0.3); color: #6ee7b7; }
`;

let modal;
let mode = 'login';
let pendingResolvers = [];

function buildModal() {
  if (modal) return modal;
  const style = document.createElement('style');
  style.textContent = STYLES;
  document.head.appendChild(style);

  modal = document.createElement('div');
  modal.className = 'ja-backdrop';
  modal.innerHTML = `
    <div class="ja-modal" role="dialog" aria-modal="true" aria-labelledby="jaTitle">
      <button class="ja-close" type="button" aria-label="Close">✕</button>
      <div class="ja-brand" id="jaTitle"><div class="ja-brand-icon">J</div><span>JENTECK ACCOUNT</span></div>
      <div class="ja-sub" id="jaSub">One account for Messenger, Jenteck AI Pro and more.</div>
      <div class="ja-tabs" id="jaTabs">
        <button class="ja-tab" type="button" data-mode="login">Sign in</button>
        <button class="ja-tab" type="button" data-mode="signup">Create account</button>
      </div>
      <form class="ja-form" id="jaForm">
        <div class="ja-msg" id="jaMsg"></div>
        <label class="ja-label" for="jaName" data-for="signup">Display name</label>
        <input class="ja-input" id="jaName" data-for="signup" autocomplete="nickname" maxlength="60" placeholder="How others see you">
        <label class="ja-label" for="jaEmail" data-for="login signup recover">Email</label>
        <input class="ja-input" id="jaEmail" data-for="login signup recover" type="email" autocomplete="email" placeholder="you@example.com">
        <label class="ja-label" for="jaPassword" data-for="login signup reset">Password</label>
        <input class="ja-input" id="jaPassword" data-for="login signup reset" type="password" autocomplete="current-password" placeholder="••••••••">
        <button class="ja-submit" id="jaSubmit" type="submit">Sign in</button>
        <button class="ja-link" id="jaForgot" type="button" data-for="login">Forgot password?</button>
        <button class="ja-link" id="jaBack" type="button" data-for="recover">Back to sign in</button>
      </form>
    </div>`;
  document.body.appendChild(modal);

  modal.querySelector('.ja-close').addEventListener('click', closeAuthModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeAuthModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal.classList.contains('open') && mode !== 'reset') closeAuthModal(); });
  modal.querySelectorAll('.ja-tab').forEach((tab) => tab.addEventListener('click', () => setMode(tab.dataset.mode)));
  modal.querySelector('#jaForgot').addEventListener('click', () => setMode('recover'));
  modal.querySelector('#jaBack').addEventListener('click', () => setMode('login'));
  modal.querySelector('#jaForm').addEventListener('submit', onSubmit);
  return modal;
}

function setMode(next) {
  mode = next;
  const labels = { login: 'Sign in', signup: 'Create account', recover: 'Send reset link', reset: 'Set new password' };
  modal.querySelector('#jaSubmit').textContent = labels[mode];
  modal.querySelector('#jaTabs').style.display = mode === 'login' || mode === 'signup' ? 'flex' : 'none';
  modal.querySelectorAll('.ja-tab').forEach((tab) => tab.classList.toggle('active', tab.dataset.mode === mode));
  modal.querySelectorAll('[data-for]').forEach((el) => {
    el.style.display = el.dataset.for.split(' ').includes(mode) ? '' : 'none';
  });
  modal.querySelector('#jaPassword').autocomplete = mode === 'login' ? 'current-password' : 'new-password';
  showMessage('');
}

function showMessage(text, kind = 'error') {
  const el = modal.querySelector('#jaMsg');
  el.textContent = text;
  el.className = `ja-msg ${text ? `show ${kind}` : ''}`;
}

function errorText(error) {
  if (error instanceof MissingIdentityError) return 'Jenteck accounts are not available right now. Please try again later.';
  if (error instanceof AuthError) {
    if (error.status === 401) return 'Invalid email or password.';
    if (error.status === 403) return 'New sign-ups are currently closed.';
    if (error.status === 422) return error.message || 'Please check your email and password.';
    return error.message;
  }
  return error?.message || 'Something went wrong. Please try again.';
}

async function onSubmit(e) {
  e.preventDefault();
  const email = modal.querySelector('#jaEmail').value.trim();
  const password = modal.querySelector('#jaPassword').value;
  const name = modal.querySelector('#jaName').value.trim();
  const submit = modal.querySelector('#jaSubmit');

  submit.disabled = true;
  showMessage('');
  try {
    if (mode === 'login') {
      const user = await login(email, password);
      finish(user);
    } else if (mode === 'signup') {
      if (!name) throw new Error('Please choose a display name.');
      const blockRes = await fetch(`/api/account/check-email?email=${encodeURIComponent(email)}`);
      if (blockRes.ok) {
        const blockData = await blockRes.json().catch(() => ({}));
        if (blockData.blocked) throw new Error('This email address cannot be used to create a Jenteck account.');
      }
      const checkRes = await fetch(`/api/messenger/check-username?name=${encodeURIComponent(name)}`);
      if (checkRes.ok) {
        const checkData = await checkRes.json().catch(() => ({}));
        if (checkData.available === false) {
          throw new Error('That username is already taken. Please choose another display name.');
        }
      }
      const user = await signup(email, password, { full_name: name });
      // @netlify/identity exposes this as emailVerified. With autoconfirm off,
      // the user is not logged in until the confirmation hash is processed.
      if (user.emailVerified) finish(user);
      else showMessage('Almost there! Check your inbox and click the confirmation link to activate your account.', 'ok');
    } else if (mode === 'recover') {
      await requestPasswordRecovery(email);
      showMessage('If that email has an account, a reset link is on its way.', 'ok');
    } else if (mode === 'reset') {
      const user = await updateUser({ password });
      finish(user);
    }
  } catch (error) {
    showMessage(errorText(error));
  } finally {
    submit.disabled = false;
  }
}

function finish(user) {
  modal.classList.remove('open');
  modal.querySelector('#jaPassword').value = '';
  pendingResolvers.forEach((resolve) => resolve(user));
  pendingResolvers = [];
}

export function openAuthModal(initialMode = 'login', subtitle) {
  buildModal();
  setMode(initialMode);
  if (subtitle) modal.querySelector('#jaSub').textContent = subtitle;
  modal.classList.add('open');
  setTimeout(() => modal.querySelector(initialMode === 'signup' ? '#jaName' : '#jaEmail').focus(), 50);
  return new Promise((resolve) => pendingResolvers.push(resolve));
}

export function closeAuthModal() {
  if (!modal) return;
  modal.classList.remove('open');
  pendingResolvers.forEach((resolve) => resolve(null));
  pendingResolvers = [];
}

export async function signOut() {
  try { await logout(); } catch { /* already signed out */ }
}

// Processes email confirmation / password reset links, then returns the current user
export async function initAuth() {
  try {
    const result = await handleAuthCallback();
    if (result?.type === 'recovery') {
      openAuthModal('reset', 'Choose a new password for your Jenteck account.');
    }
  } catch (error) {
    buildModal();
    setMode('login');
    modal.classList.add('open');
    showMessage(errorText(error));
  }
  return getUser();
}
