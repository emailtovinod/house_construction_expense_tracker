const express = require('express');
const { v4: uuid } = require('uuid');
const { db } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { isNonEmptyString, isValidEmail } = require('../utils/validation');

const router = express.Router();
router.use(requireAuth);

function serializeVendor(v) {
  if (!v) return null;
  return { ...v, created_at: new Date(v.created_at).toISOString(), updated_at: new Date(v.updated_at).toISOString() };
}

router.get('/', (req, res) => {
  const { q, service_type } = req.query;
  const filters = ['v.user_id = ?'];
  const params = [req.user.id];
  if (isNonEmptyString(q)) {
    filters.push('(v.name LIKE ? OR v.contact_phone LIKE ? OR v.contact_email LIKE ?)');
    const like = `%${q.trim()}%`;
    params.push(like, like, like);
  }
  if (isNonEmptyString(service_type)) {
    filters.push('v.service_type = ?');
    params.push(service_type);
  }
  const rows = db.prepare(`
    SELECT v.*,
           COALESCE(SUM(e.amount), 0) AS total_paid,
           COUNT(e.id) AS expense_count,
           MAX(e.payment_date) AS last_payment_date
      FROM vendors v
      LEFT JOIN expenses e ON e.vendor_id = v.id AND e.user_id = v.user_id
     WHERE ${filters.join(' AND ')}
     GROUP BY v.id
     ORDER BY total_paid DESC, v.name ASC
  `).all(...params);
  res.json({ vendors: rows.map(serializeVendor) });
});

router.get('/:id', (req, res) => {
  const vendor = db.prepare('SELECT * FROM vendors WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!vendor) return res.status(404).json({ error: 'Vendor not found' });
  const agg = db.prepare(`SELECT COALESCE(SUM(amount),0) AS total_paid, COUNT(*) AS expense_count,
                                 MAX(payment_date) AS last_payment_date
                          FROM expenses WHERE user_id = ? AND vendor_id = ?`)
    .get(req.user.id, vendor.id);
  const expenses = db.prepare(`SELECT * FROM expenses WHERE user_id = ? AND vendor_id = ?
                                ORDER BY payment_date DESC, created_at DESC LIMIT 200`)
    .all(req.user.id, vendor.id);
  res.json({ vendor: { ...serializeVendor(vendor), ...agg }, expenses });
});

router.post('/', (req, res) => {
  const { name, service_type, contact_phone, contact_email, address, notes } = req.body || {};
  if (!isNonEmptyString(name)) return res.status(400).json({ error: 'Vendor name is required' });
  if (contact_email && !isValidEmail(contact_email))
    return res.status(400).json({ error: 'Invalid email' });

  const id = uuid();
  const now = Date.now();
  db.prepare(`INSERT INTO vendors (id, user_id, name, service_type, contact_phone, contact_email,
                                    address, notes, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(id, req.user.id, name.trim(), service_type || null, contact_phone || null,
         contact_email || null, address || null, notes || null, now, now);
  const vendor = db.prepare('SELECT * FROM vendors WHERE id = ?').get(id);
  res.status(201).json({ vendor: serializeVendor(vendor) });
});

router.put('/:id', (req, res) => {
  const existing = db.prepare('SELECT id FROM vendors WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!existing) return res.status(404).json({ error: 'Vendor not found' });
  const { name, service_type, contact_phone, contact_email, address, notes } = req.body || {};
  if (!isNonEmptyString(name)) return res.status(400).json({ error: 'Vendor name is required' });
  if (contact_email && !isValidEmail(contact_email))
    return res.status(400).json({ error: 'Invalid email' });
  db.prepare(`UPDATE vendors SET name = ?, service_type = ?, contact_phone = ?, contact_email = ?,
                                  address = ?, notes = ?, updated_at = ?
                           WHERE id = ? AND user_id = ?`)
    .run(name.trim(), service_type || null, contact_phone || null, contact_email || null,
         address || null, notes || null, Date.now(), req.params.id, req.user.id);
  const vendor = db.prepare('SELECT * FROM vendors WHERE id = ?').get(req.params.id);
  res.json({ vendor: serializeVendor(vendor) });
});

router.delete('/:id', (req, res) => {
  const result = db.prepare('DELETE FROM vendors WHERE id = ? AND user_id = ?')
    .run(req.params.id, req.user.id);
  if (!result.changes) return res.status(404).json({ error: 'Vendor not found' });
  res.json({ ok: true });
});

module.exports = router;
