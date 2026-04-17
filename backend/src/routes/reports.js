const express = require('express');
const { stringify } = require('csv-stringify/sync');
const xlsx = require('xlsx');
const { db } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { isValidDate, normalizeDate } = require('../utils/validation');

const router = express.Router();
router.use(requireAuth);

function buildFilter(userId, query) {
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

function sendCsv(res, name, rows) {
  const csv = stringify(rows, { header: true });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${name}.csv"`);
  res.send(csv);
}

function sendXlsx(res, name, sheets) {
  const wb = xlsx.utils.book_new();
  for (const [sheetName, rows] of Object.entries(sheets)) {
    const ws = xlsx.utils.json_to_sheet(rows);
    xlsx.utils.book_append_sheet(wb, ws, sheetName.slice(0, 30));
  }
  const buf = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', `attachment; filename="${name}.xlsx"`);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
}

router.get('/register', (req, res) => {
  const format = req.query.format || 'csv';
  const { where, params } = buildFilter(req.user.id, req.query);
  const rows = db.prepare(`SELECT payment_date AS Date, vendor_name_snapshot AS Vendor,
         category AS Category, amount AS Amount, payment_mode AS "Payment Mode",
         invoice_number AS "Invoice", project_area AS "Project Area",
         comments AS Comments, source_type AS Source
         FROM expenses WHERE ${where} ORDER BY payment_date DESC`).all(...params);
  if (format === 'xlsx') return sendXlsx(res, 'expense-register', { Register: rows });
  sendCsv(res, 'expense-register', rows);
});

router.get('/category-summary', (req, res) => {
  const format = req.query.format || 'csv';
  const { where, params } = buildFilter(req.user.id, req.query);
  const rows = db.prepare(`SELECT category AS Category, COUNT(*) AS Count,
                                  ROUND(SUM(amount), 2) AS "Total Spend"
                           FROM expenses WHERE ${where}
                           GROUP BY category ORDER BY "Total Spend" DESC`).all(...params);
  if (format === 'xlsx') return sendXlsx(res, 'category-summary', { CategorySummary: rows });
  sendCsv(res, 'category-summary', rows);
});

router.get('/vendor-ledger', (req, res) => {
  const format = req.query.format || 'csv';
  const { where, params } = buildFilter(req.user.id, req.query);
  const rows = db.prepare(`SELECT vendor_name_snapshot AS Vendor, COUNT(*) AS Count,
                                  ROUND(SUM(amount), 2) AS "Total Paid",
                                  MAX(payment_date) AS "Last Payment"
                           FROM expenses WHERE ${where}
                           GROUP BY vendor_name_snapshot ORDER BY "Total Paid" DESC`).all(...params);
  if (format === 'xlsx') return sendXlsx(res, 'vendor-ledger', { VendorLedger: rows });
  sendCsv(res, 'vendor-ledger', rows);
});

router.get('/monthly', (req, res) => {
  const format = req.query.format || 'csv';
  const { where, params } = buildFilter(req.user.id, req.query);
  const rows = db.prepare(`SELECT substr(payment_date,1,7) AS Month, COUNT(*) AS Count,
                                  ROUND(SUM(amount), 2) AS "Total Spend"
                           FROM expenses WHERE ${where}
                           GROUP BY Month ORDER BY Month`).all(...params);
  if (format === 'xlsx') return sendXlsx(res, 'monthly-report', { Monthly: rows });
  sendCsv(res, 'monthly-report', rows);
});

router.get('/payment-mode', (req, res) => {
  const format = req.query.format || 'csv';
  const { where, params } = buildFilter(req.user.id, req.query);
  const rows = db.prepare(`SELECT payment_mode AS "Payment Mode", COUNT(*) AS Count,
                                  ROUND(SUM(amount), 2) AS "Total Spend"
                           FROM expenses WHERE ${where}
                           GROUP BY payment_mode ORDER BY "Total Spend" DESC`).all(...params);
  if (format === 'xlsx') return sendXlsx(res, 'payment-mode-report', { PaymentMode: rows });
  sendCsv(res, 'payment-mode-report', rows);
});

router.get('/budget-vs-actual', (req, res) => {
  const format = req.query.format || 'csv';
  const budgets = db.prepare(`SELECT category, category_budget FROM budgets
                              WHERE user_id = ? AND category IS NOT NULL`).all(req.user.id);
  const actuals = db.prepare(`SELECT category, SUM(amount) AS spent FROM expenses
                              WHERE user_id = ? GROUP BY category`).all(req.user.id);
  const map = new Map();
  budgets.forEach((b) => map.set(b.category, { Category: b.category, Budget: b.category_budget, Actual: 0 }));
  actuals.forEach((a) => {
    const row = map.get(a.category) || { Category: a.category, Budget: 0, Actual: 0 };
    row.Actual = a.spent;
    map.set(a.category, row);
  });
  const rows = Array.from(map.values()).map((r) => ({
    ...r,
    Variance: (r.Budget || 0) - (r.Actual || 0),
    'Percent Used': r.Budget ? Math.round((r.Actual / r.Budget) * 100) : null,
  }));
  if (format === 'xlsx') return sendXlsx(res, 'budget-vs-actual', { BudgetVsActual: rows });
  sendCsv(res, 'budget-vs-actual', rows);
});

module.exports = router;
