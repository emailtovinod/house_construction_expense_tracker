const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { v4: uuid } = require('uuid');
const { db } = require('../db');
const { signToken, requireAuth } = require('../middleware/auth');
const { isValidEmail, isNonEmptyString, validatePassword } = require('../utils/validation');

const router = express.Router();

router.post('/register', async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!isNonEmptyString(name)) return res.status(400).json({ error: 'Name is required' });
  if (!isValidEmail(email)) return res.status(400).json({ error: 'Valid email is required' });
  const pwErr = validatePassword(password);
  if (pwErr) return res.status(400).json({ error: pwErr });

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.trim().toLowerCase());
  if (existing) return res.status(409).json({ error: 'An account with that email already exists' });

  const id = uuid();
  const hash = await bcrypt.hash(password, 10);
  const now = Date.now();
  db.prepare(`INSERT INTO users (id, name, email, password_hash, currency, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(id, name.trim(), email.trim().toLowerCase(), hash, 'INR', now, now);

  const token = signToken({ sub: id, email: email.trim().toLowerCase(), name: name.trim() });
  res.json({ token, user: { id, name: name.trim(), email: email.trim().toLowerCase(), currency: 'INR' } });
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!isValidEmail(email) || !isNonEmptyString(password))
    return res.status(400).json({ error: 'Email and password are required' });

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.trim().toLowerCase());
  if (!user) return res.status(401).json({ error: 'Invalid email or password' });
  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) return res.status(401).json({ error: 'Invalid email or password' });

  const token = signToken({ sub: user.id, email: user.email, name: user.name });
  res.json({
    token,
    user: { id: user.id, name: user.name, email: user.email, currency: user.currency },
  });
});

router.post('/logout', (_req, res) => {
  res.clearCookie('token');
  res.json({ ok: true });
});

router.post('/forgot-password', (req, res) => {
  const { email } = req.body || {};
  if (!isValidEmail(email)) return res.status(400).json({ error: 'Valid email is required' });
  const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email.trim().toLowerCase());
  if (!user) return res.json({ ok: true, message: 'If the account exists, a reset link has been generated' });
  const token = crypto.randomBytes(24).toString('hex');
  const expires = Date.now() + 60 * 60 * 1000;
  db.prepare('UPDATE users SET reset_token = ?, reset_token_expires = ?, updated_at = ? WHERE id = ?')
    .run(token, expires, Date.now(), user.id);
  res.json({ ok: true, reset_token: token, message: 'Use this token to reset your password within 1 hour' });
});

router.post('/reset-password', async (req, res) => {
  const { reset_token, password } = req.body || {};
  if (!isNonEmptyString(reset_token)) return res.status(400).json({ error: 'Reset token is required' });
  const pwErr = validatePassword(password);
  if (pwErr) return res.status(400).json({ error: pwErr });

  const user = db.prepare('SELECT * FROM users WHERE reset_token = ?').get(reset_token);
  if (!user || !user.reset_token_expires || user.reset_token_expires < Date.now())
    return res.status(400).json({ error: 'Reset token is invalid or expired' });

  const hash = await bcrypt.hash(password, 10);
  db.prepare(`UPDATE users SET password_hash = ?, reset_token = NULL, reset_token_expires = NULL,
              updated_at = ? WHERE id = ?`).run(hash, Date.now(), user.id);
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  const user = db.prepare('SELECT id, name, email, currency, created_at FROM users WHERE id = ?')
    .get(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user });
});

router.patch('/me', requireAuth, (req, res) => {
  const { name, currency } = req.body || {};
  const updates = [];
  const params = [];
  if (isNonEmptyString(name)) { updates.push('name = ?'); params.push(name.trim()); }
  if (isNonEmptyString(currency)) { updates.push('currency = ?'); params.push(currency.trim()); }
  if (!updates.length) return res.status(400).json({ error: 'Nothing to update' });
  params.push(Date.now(), req.user.id);
  db.prepare(`UPDATE users SET ${updates.join(', ')}, updated_at = ? WHERE id = ?`).run(...params);
  const user = db.prepare('SELECT id, name, email, currency FROM users WHERE id = ?').get(req.user.id);
  res.json({ user });
});

router.post('/change-password', requireAuth, async (req, res) => {
  const { current_password, new_password } = req.body || {};
  const pwErr = validatePassword(new_password);
  if (pwErr) return res.status(400).json({ error: pwErr });
  const user = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
  const ok = await bcrypt.compare(current_password || '', user.password_hash);
  if (!ok) return res.status(400).json({ error: 'Current password is incorrect' });
  const hash = await bcrypt.hash(new_password, 10);
  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
    .run(hash, Date.now(), req.user.id);
  res.json({ ok: true });
});

module.exports = router;
