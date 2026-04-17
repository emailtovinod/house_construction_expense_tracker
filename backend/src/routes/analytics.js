const express = require('express');
const { db } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { isValidDate, normalizeDate } = require('../utils/validation');

const router = express.Router();
router.use(requireAuth);

function buildFilterClause(userId, query) {
  const filters = ['user_id = ?'];
  const params = [userId];
  if (isValidDate(query.date_from)) { filters.push('payment_date >= ?'); params.push(normalizeDate(query.date_from)); }
  if (isValidDate(query.date_to)) { filters.push('payment_date <= ?'); params.push(normalizeDate(query.date_to)); }
  if (query.category) { filters.push('category = ?'); params.push(query.category); }
  if (query.vendor_id) { filters.push('vendor_id = ?'); params.push(query.vendor_id); }
  if (query.payment_mode) { filters.push('payment_mode = ?'); params.push(query.payment_mode); }
  if (query.project_area) { filters.push('project_area = ?'); params.push(query.project_area); }
  return { where: filters.join(' AND '), params };
}

router.get('/summary', (req, res) => {
  const { where, params } = buildFilterClause(req.user.id, req.query);

  const lifetime = db.prepare(`SELECT COALESCE(SUM(amount),0) AS total, COUNT(*) AS count
                               FROM expenses WHERE ${where}`).get(...params);

  const today = new Date();
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().slice(0, 10);
  const weekStart = new Date(today.getTime() - 6 * 24 * 3600 * 1000).toISOString().slice(0, 10);

  const thisMonth = db.prepare(`SELECT COALESCE(SUM(amount),0) AS total FROM expenses
                                WHERE user_id = ? AND payment_date >= ?`)
    .get(req.user.id, monthStart).total;
  const thisWeek = db.prepare(`SELECT COALESCE(SUM(amount),0) AS total FROM expenses
                               WHERE user_id = ? AND payment_date >= ?`)
    .get(req.user.id, weekStart).total;

  const avgMonth = db.prepare(`
    SELECT COALESCE(AVG(month_total),0) AS avg_month FROM (
      SELECT substr(payment_date, 1, 7) AS ym, SUM(amount) AS month_total
      FROM expenses WHERE user_id = ? GROUP BY ym
    )`).get(req.user.id).avg_month;

  const topCategory = db.prepare(`SELECT category, SUM(amount) AS total FROM expenses
    WHERE ${where} GROUP BY category ORDER BY total DESC LIMIT 1`).get(...params);

  const topVendor = db.prepare(`SELECT vendor_name_snapshot AS vendor, SUM(amount) AS total FROM expenses
    WHERE ${where} GROUP BY vendor_name_snapshot ORDER BY total DESC LIMIT 1`).get(...params);

  const largest = db.prepare(`SELECT amount, vendor_name_snapshot, category, payment_date FROM expenses
    WHERE ${where} ORDER BY amount DESC LIMIT 1`).get(...params);

  const vendorCount = db.prepare(`SELECT COUNT(*) AS c FROM vendors WHERE user_id = ?`)
    .get(req.user.id).c;

  const paymentModeBreakdown = db.prepare(`SELECT payment_mode, COUNT(*) AS count,
                                                  COALESCE(SUM(amount),0) AS total
    FROM expenses WHERE ${where} GROUP BY payment_mode`).all(...params);

  res.json({
    lifetime_total: lifetime.total,
    expense_count: lifetime.count,
    this_month_total: thisMonth,
    this_week_total: thisWeek,
    avg_monthly: avgMonth,
    top_category: topCategory || null,
    top_vendor: topVendor || null,
    largest_expense: largest || null,
    vendor_count: vendorCount,
    payment_mode_breakdown: paymentModeBreakdown,
  });
});

router.get('/monthly-trend', (req, res) => {
  const { where, params } = buildFilterClause(req.user.id, req.query);
  const rows = db.prepare(`
    SELECT substr(payment_date, 1, 7) AS month,
           COALESCE(SUM(amount),0) AS total,
           COUNT(*) AS count
      FROM expenses WHERE ${where}
      GROUP BY month ORDER BY month ASC`).all(...params);
  res.json({ data: rows });
});

router.get('/by-category', (req, res) => {
  const { where, params } = buildFilterClause(req.user.id, req.query);
  const rows = db.prepare(`
    SELECT category, COALESCE(SUM(amount),0) AS total, COUNT(*) AS count
      FROM expenses WHERE ${where}
      GROUP BY category ORDER BY total DESC`).all(...params);
  res.json({ data: rows });
});

router.get('/by-vendor', (req, res) => {
  const { where, params } = buildFilterClause(req.user.id, req.query);
  const limit = Math.min(50, parseInt(req.query.limit, 10) || 10);
  const rows = db.prepare(`
    SELECT vendor_name_snapshot AS vendor, vendor_id,
           COALESCE(SUM(amount),0) AS total, COUNT(*) AS count
      FROM expenses WHERE ${where}
      GROUP BY vendor_name_snapshot ORDER BY total DESC LIMIT ?`)
    .all(...params, limit);
  res.json({ data: rows });
});

router.get('/by-payment-mode', (req, res) => {
  const { where, params } = buildFilterClause(req.user.id, req.query);
  const rows = db.prepare(`
    SELECT payment_mode, COALESCE(SUM(amount),0) AS total, COUNT(*) AS count
      FROM expenses WHERE ${where}
      GROUP BY payment_mode ORDER BY total DESC`).all(...params);
  res.json({ data: rows });
});

router.get('/by-project-area', (req, res) => {
  const { where, params } = buildFilterClause(req.user.id, req.query);
  const rows = db.prepare(`
    SELECT COALESCE(project_area, 'Unspecified') AS area,
           COALESCE(SUM(amount),0) AS total, COUNT(*) AS count
      FROM expenses WHERE ${where}
      GROUP BY area ORDER BY total DESC`).all(...params);
  res.json({ data: rows });
});

router.get('/recent', (req, res) => {
  const limit = Math.min(20, parseInt(req.query.limit, 10) || 5);
  const rows = db.prepare(`SELECT * FROM expenses WHERE user_id = ?
                           ORDER BY payment_date DESC, created_at DESC LIMIT ?`)
    .all(req.user.id, limit);
  res.json({ data: rows });
});

module.exports = router;
