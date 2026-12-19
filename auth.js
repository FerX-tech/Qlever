import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import express from 'express';

const scryptAsync = promisify(scrypt);
const COOKIE = 'qlever_session';
const SESSION_DAYS = 30;
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;
const MAX_ATTEMPTS = 10;
const ATTEMPT_WINDOW_MS = 5 * 60 * 1000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const sha256 = (value) => createHash('sha256').update(value).digest('hex');

const GOOGLE_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);

// Comprueba con Google que el token de "Continuar con Google" es auténtico y es para esta app.
async function verifyGoogle(credential, clientId, tokenInfoUrl) {
  const res = await fetch(`${tokenInfoUrl}?id_token=${encodeURIComponent(credential)}`);
  if (!res.ok) return null;
  const info = await res.json();
  const verified = info.email_verified === true || info.email_verified === 'true';
  if (info.aud !== clientId || !GOOGLE_ISSUERS.has(info.iss) || !verified) return null;
  if (!(Number(info.exp) * 1000 > Date.now()) || !EMAIL.test(info.email ?? '')) return null;
  return { sub: String(info.sub), email: info.email.toLowerCase(), name: String(info.name || info.email.split('@')[0]).slice(0, 60), picture: info.picture };
}

export async function createAuth(dataDir, { googleClientId = '', googleTokenInfo = 'https://oauth2.googleapis.com/tokeninfo' } = {}) {
  const file = path.join(dataDir, 'accounts.json');
  await mkdir(dataDir, { recursive: true });
  let db = { users: [], sessions: {} };
  try {
    db = JSON.parse(await readFile(file, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }

  let writing = Promise.resolve();
  const save = () => {
    writing = writing.then(async () => {
      await writeFile(`${file}.tmp`, JSON.stringify(db), { mode: 0o600 });
      await rename(`${file}.tmp`, file);
    });
    return writing;
  };

  const attempts = new Map();
  const tooMany = (ip) => {
    const now = Date.now();
    const entry = attempts.get(ip);
    if (!entry || entry.reset < now) {
      attempts.set(ip, { count: 1, reset: now + ATTEMPT_WINDOW_MS });
      return false;
    }
    return ++entry.count > MAX_ATTEMPTS;
  };

  const publicUser = ({ id, name, email, plan = 'gratis', subscription = null, studentTrialUsed = false, picture = null, googleId }) => (
    { id, name, email, plan, subscription, studentTrialUsed, picture, google: Boolean(googleId) }
  );
  const hashPassword = async (password, salt) => (await scryptAsync(password, salt, 64)).toString('hex');

  const tokenFrom = (req) => {
    const match = (req.headers.cookie ?? '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})`));
    return match?.[1];
  };

  const currentUser = (req) => {
    const token = tokenFrom(req);
    const session = token && db.sessions[sha256(token)];
    if (!session || session.expires < Date.now()) return null;
    return db.users.find((u) => u.id === session.userId) ?? null;
  };

  const startSession = async (req, res, user) => {
    const token = randomBytes(32).toString('hex');
    const now = Date.now();
    for (const [key, session] of Object.entries(db.sessions)) if (session.expires < now) delete db.sessions[key];
    db.sessions[sha256(token)] = { userId: user.id, expires: now + SESSION_MS };
    await save();
    const secure = req.secure || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
    res.setHeader('set-cookie', `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MS / 1000}${secure}`);
    res.json({ user: publicUser(user) });
  };

  const router = express.Router();

  router.get('/me', (req, res) => {
    const user = currentUser(req);
    res.json({ user: user && publicUser(user) });
  });

  router.post('/register', async (req, res) => {
    if (tooMany(req.ip)) return res.status(429).json({ error: 'Demasiados intentos. Espera unos minutos.' });
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!name || name.length > 60) return res.status(400).json({ error: 'Escribe tu nombre.' });
    if (!EMAIL.test(email) || email.length > 200) return res.status(400).json({ error: 'Escribe un correo válido.' });
    if (password.length < 8 || password.length > 200) return res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres.' });
    if (db.users.some((u) => u.email === email)) return res.status(409).json({ error: 'Ya existe una cuenta con ese correo. Inicia sesión.' });
    const salt = randomBytes(16).toString('hex');
    const user = { id: randomBytes(12).toString('hex'), name, email, salt, hash: await hashPassword(password, salt), createdAt: Date.now() };
    // Mientras se calculaba la clave pudo llegar otra alta con el mismo correo.
    if (db.users.some((u) => u.email === email)) return res.status(409).json({ error: 'Ya existe una cuenta con ese correo. Inicia sesión.' });
    db.users.push(user);
    await startSession(req, res, user);
  });

  router.post('/login', async (req, res) => {
    if (tooMany(req.ip)) return res.status(429).json({ error: 'Demasiados intentos. Espera unos minutos.' });
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const user = db.users.find((u) => u.email === email);
    // Se calcula el hash aunque no exista la cuenta para no revelar por tiempo qué correos están registrados.
    const hash = Buffer.from(await hashPassword(password.slice(0, 200), user?.salt ?? 'sin-cuenta'), 'hex');
    if (user && !user.hash) return res.status(401).json({ error: 'Esta cuenta entra con Google. Pulsa «Continuar con Google».' });
    if (!user || !timingSafeEqual(hash, Buffer.from(user.hash, 'hex'))) {
      return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
    }
    await startSession(req, res, user);
  });

  router.post('/google', async (req, res) => {
    if (!googleClientId) return res.status(404).json({ error: 'El inicio con Google no está configurado.' });
    if (tooMany(req.ip)) return res.status(429).json({ error: 'Demasiados intentos. Espera unos minutos.' });
    const credential = typeof req.body?.credential === 'string' ? req.body.credential : '';
    if (!credential || credential.length > 8000) return res.status(400).json({ error: 'Falta la respuesta de Google.' });
    let profile;
    try {
      profile = await verifyGoogle(credential, googleClientId, googleTokenInfo);
    } catch {
      return res.status(502).json({ error: 'No se pudo contactar con Google. Inténtalo de nuevo.' });
    }
    if (!profile) return res.status(401).json({ error: 'Google no ha confirmado tu cuenta. Inténtalo de nuevo.' });
    let user = db.users.find((u) => u.googleId === profile.sub) ?? db.users.find((u) => u.email === profile.email);
    if (!user) {
      user = { id: randomBytes(12).toString('hex'), name: profile.name, email: profile.email, createdAt: Date.now() };
      db.users.push(user);
    }
    // Una cuenta con contraseña y el mismo correo verificado queda unida a Google.
    Object.assign(user, { googleId: profile.sub, picture: profile.picture ?? user.picture ?? null });
    await startSession(req, res, user);
  });

  router.post('/logout', async (req, res) => {
    const token = tokenFrom(req);
    if (token && db.sessions[sha256(token)]) {
      delete db.sessions[sha256(token)];
      await save();
    }
    res.setHeader('set-cookie', `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
    res.json({ user: null });
  });

  // Guarda lo que Stripe dice de la cuenta: plan, suscripción y si ya usó la prueba de estudiantes.
  const setBilling = async (user, { plan, subscription, studentTrialUsed }) => {
    Object.assign(user, { plan, subscription, studentTrialUsed, billingCheckedAt: Date.now() });
    await save();
    return publicUser(user);
  };

  return { router, currentUser, setBilling, publicUser };
}
