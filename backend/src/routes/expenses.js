const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuid } = require('uuid');
const { db, UPLOAD_DIR } = require('../db');
const { requireAuth } = require('../middleware/auth');
const {
  isNonEmptyString,
  isValidDate,
  normalizeDate,
  parseAmount,
  validateExpenseInput,
} = require('../utils/validation');

const router = express.Router();
router.use(requireAuth);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).slice(0, 10);
    cb(null, `${uuid()}${ext}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
});

function resolveVendor(userId, body) {
  if (body.vendor_id) {
    const vendor = db.prepare('SELECT id, name FROM vendors WHERE id = ? AND user_id = ?')
      .get(body.vendor_id, userId);
    if (vendor) return { id: vendor.id, name: vendor.name };
  }
  const name = body.vendor_name_snapshot || body.vendor_name;
  if (isNonEmptyString(name)) {
    const existing = db.prepare('SELECT id, name FROM vendors WHERE user_id = ? AND LOWER(name) = LOWER(?)')
      .get(userId, name.trim());
    if (existing) return { id: existing.id, name: existing.name };
    const id = uuid();
    const now = Date.now();
    db.prepare(`INSERT INTO vendors (id, user_id, name, service_type, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)`)
      .run(id, userId, name.trim(), body.category || null, now, now);
    return { id, name: name.trim() };
  }
  return { id: null, name: name || 'Unknown' };
}

function serialize(e) {
  if (!e) return null;
  return {
    ...e,
    verified: !!e.verified,
    tags: e.tags ? e.tags.split(',').filter(Boolean) : [],
    created_at: new Date(e.created_at).toISOString(),
    updated_at: new Date(e.updated_at).toISOString(),
  };
}

router.get('/', (req, res) => {
  const {
    q,
    date_from,
    date_to,
    amount_min,
    amount_max,
    category,
    vendor_id,
    payment_mode,
    verified,
    source_type,
    project_area,
    sort = 'date_desc',
    page = '1',
    page_size = '50',
  } = req.query;

  const filters = ['e.user_id = ?'];
  const params = [req.user.id];

  if (isNonEmptyString(q)) {
    filters.push(`(e.vendor_name_snapshot LIKE ? OR e.comments LIKE ? OR e.invoice_number LIKE ?
                   OR e.category LIKE ? OR e.payment_mode LIKE ?)`);
    const like = `%${q.trim()}%`;
    params.push(like, like, like, like, like);
  }
  if (isValidDate(date_from)) { filters.push('e.payment_date >= ?'); params.push(normalizeDate(date_from)); }
  if (isValidDate(date_to)) { filters.push('e.payment_date <= ?'); params.push(normalizeDate(date_to)); }
  if (amount_min) { filters.push('e.amount >= ?'); params.push(parseFloat(amount_min)); }
  if (amount_max) { filters.push('e.amount <= ?'); params.push(parseFloat(amount_max)); }
  if (isNonEmptyString(category)) { filters.push('e.category = ?'); params.push(category); }
  if (isNonEmptyString(vendor_id)) { filters.push('e.vendor_id = ?'); params.push(vendor_id); }
  if (isNonEmptyString(payment_mode)) { filters.push('e.payment_mode = ?'); params.push(payment_mode); }
  if (verified === 'true' || verified === 'false') {
    filters.push('e.verified = ?'); params.push(verified === 'true' ? 1 : 0);
  }
  if (isNonEmptyString(source_type)) { filters.push('e.source_type = ?'); params.push(source_type); }
  if (isNonEmptyString(project_area)) { filters.push('e.project_area = ?'); params.push(project_area); }

  const sortMap = {
    date_desc: 'e.payment_date DESC, e.created_at DESC',
    date_asc: 'e.payment_date ASC, e.created_at ASC',
    amount_desc: 'e.amount DESC',
    amount_asc: 'e.amount ASC',
    vendor_asc: 'e.vendor_name_snapshot ASC',
    category_asc: 'e.category ASC',
  };
  const orderBy = sortMap[sort] || sortMap.date_desc;

  const where = filters.join(' AND ');
  const totalRow = db.prepare(`SELECT COUNT(*) AS total, COALESCE(SUM(amount),0) AS sum_amount
                                FROM expenses e WHERE ${where}`).get(...params);
  const total = totalRow.total;
  const sum_amount = totalRow.sum_amount;

  const p = Math.max(1, parseInt(page, 10) || 1);
  const ps = Math.min(200, Math.max(1, parseInt(page_size, 10) || 50));
  const offset = (p - 1) * ps;

  const rows = db.prepare(`SELECT e.* FROM expenses e
                           WHERE ${where} ORDER BY ${orderBy} LIMIT ? OFFSET ?`)
    .all(...params, ps, offset);

  res.json({
    expenses: rows.map(serialize),
    pagination: { page: p, page_size: ps, total, total_pages: Math.ceil(total / ps) },
    total_amount: sum_amount,
  });
});

router.get('/:id', (req, res) => {
  const e = db.prepare('SELECT * FROM expenses WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!e) return res.status(404).json({ error: 'Expense not found' });
  res.json({ expense: serialize(e) });
});

function createExpense(userId, body) {
  const { errors, amount } = validateExpenseInput(body);
  if (errors.length) return { status: 400, body: { error: errors.join('; ') } };
  const vendor = resolveVendor(userId, body);
  const id = uuid();
  const now = Date.now();
  const paymentDate = normalizeDate(body.payment_date);
  db.prepare(`INSERT INTO expenses (
      id, user_id, vendor_id, vendor_name_snapshot, category, payment_date, amount,
      payment_mode, comments, invoice_number, work_description, project_area,
      verified, source_type, source_file_name, attachment_url, tags, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    id, userId, vendor.id, vendor.name, body.category.trim(), paymentDate, amount,
    body.payment_mode.trim(), body.comments || null, body.invoice_number || null,
    body.work_description || null, body.project_area || null,
    body.verified ? 1 : 0, body.source_type || 'manual', body.source_file_name || null,
    body.attachment_url || null, Array.isArray(body.tags) ? body.tags.join(',') : (body.tags || null),
    now, now
  );
  const expense = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
  return { status: 201, body: { expense: serialize(expense) } };
}

router.post('/', (req, res) => {
  const result = createExpense(req.user.id, req.body || {});
  res.status(result.status).json(result.body);
});

router.post('/bulk', (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  const results = { created: 0, failed: 0, errors: [] };
  const tx = db.transaction((rows) => {
    rows.forEach((row, idx) => {
      const r = createExpense(req.user.id, row);
      if (r.status === 201) results.created += 1;
      else {
        results.failed += 1;
        results.errors.push({ row: idx, error: r.body.error });
      }
    });
  });
  tx(items);
  res.json(results);
});

router.put('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM expenses WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!existing) return res.status(404).json({ error: 'Expense not found' });
  const body = req.body || {};
  const { errors, amount } = validateExpenseInput({ ...existing, ...body });
  if (errors.length) return res.status(400).json({ error: errors.join('; ') });
  const vendor = resolveVendor(req.user.id, { ...existing, ...body });
  db.prepare(`UPDATE expenses SET vendor_id = ?, vendor_name_snapshot = ?, category = ?,
      payment_date = ?, amount = ?, payment_mode = ?, comments = ?, invoice_number = ?,
      work_description = ?, project_area = ?, verified = ?, attachment_url = ?, tags = ?,
      updated_at = ? WHERE id = ? AND user_id = ?`).run(
    vendor.id, vendor.name,
    (body.category || existing.category).trim(),
    normalizeDate(body.payment_date || existing.payment_date),
    amount,
    (body.payment_mode || existing.payment_mode).trim(),
    body.comments ?? existing.comments,
    body.invoice_number ?? existing.invoice_number,
    body.work_description ?? existing.work_description,
    body.project_area ?? existing.project_area,
    (body.verified ?? existing.verified) ? 1 : 0,
    body.attachment_url ?? existing.attachment_url,
    Array.isArray(body.tags) ? body.tags.join(',') : (body.tags ?? existing.tags),
    Date.now(), req.params.id, req.user.id
  );
  const expense = db.prepare('SELECT * FROM expenses WHERE id = ?').get(req.params.id);
  res.json({ expense: serialize(expense) });
});

router.delete('/:id', (req, res) => {
  const existing = db.prepare('SELECT attachment_url FROM expenses WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!existing) return res.status(404).json({ error: 'Expense not found' });
  db.prepare('DELETE FROM expenses WHERE id = ? AND user_id = ?')
    .run(req.params.id, req.user.id);
  if (existing.attachment_url && existing.attachment_url.startsWith('/uploads/')) {
    const fname = path.basename(existing.attachment_url);
    const p = path.join(UPLOAD_DIR, fname);
    if (fs.existsSync(p)) { try { fs.unlinkSync(p); } catch {} }
  }
  res.json({ ok: true });
});

router.post('/:id/duplicate', (req, res) => {
  const e = db.prepare('SELECT * FROM expenses WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!e) return res.status(404).json({ error: 'Expense not found' });
  const result = createExpense(req.user.id, {
    ...e,
    vendor_name_snapshot: e.vendor_name_snapshot,
    payment_date: new Date().toISOString().slice(0, 10),
    source_type: 'manual',
  });
  res.status(result.status).json(result.body);
});

router.post('/:id/attachment', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const existing = db.prepare('SELECT id FROM expenses WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!existing) {
    try { fs.unlinkSync(req.file.path); } catch {}
    return res.status(404).json({ error: 'Expense not found' });
  }
  const url = `/uploads/${req.file.filename}`;
  db.prepare('UPDATE expenses SET attachment_url = ?, updated_at = ? WHERE id = ?')
    .run(url, Date.now(), req.params.id);
  res.json({ attachment_url: url });
});

module.exports = router;
