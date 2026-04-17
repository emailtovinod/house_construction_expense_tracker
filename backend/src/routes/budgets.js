const express = require('express');
const { v4: uuid } = require('uuid');
const { db } = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const total = db.prepare(`SELECT * FROM budgets WHERE user_id = ? AND category IS NULL ORDER BY updated_at DESC LIMIT 1`)
    .get(req.user.id);
  const categories = db.prepare(`SELECT * FROM budgets WHERE user_id = ? AND category IS NOT NULL ORDER BY category`)
    .all(req.user.id);
  const actuals = db.prepare(`SELECT category, COALESCE(SUM(amount),0) AS spent FROM expenses
                              WHERE user_id = ? GROUP BY category`).all(req.user.id);
  const totalSpent = db.prepare(`SELECT COALESCE(SUM(amount),0) AS total FROM expenses WHERE user_id = ?`)
    .get(req.user.id).total;
  const actualByCat = {};
  actuals.forEach((a) => { actualByCat[a.category] = a.spent; });

  const categoriesWithActuals = categories.map((c) => {
    const spent = actualByCat[c.category] || 0;
    const remaining = (c.category_budget || 0) - spent;
    return {
      ...c,
      spent,
      remaining,
      percent_used: c.category_budget > 0 ? (spent / c.category_budget) * 100 : 0,
    };
  });

  res.json({
    total_budget: total?.total_budget || 0,
    total_spent: totalSpent,
    total_remaining: (total?.total_budget || 0) - totalSpent,
    total_percent: total?.total_budget > 0 ? (totalSpent / total.total_budget) * 100 : 0,
    categories: categoriesWithActuals,
  });
});

router.put('/total', (req, res) => {
  const amount = parseFloat(req.body?.total_budget);
  if (!isFinite(amount) || amount < 0) return res.status(400).json({ error: 'Invalid amount' });
  const existing = db.prepare('SELECT id FROM budgets WHERE user_id = ? AND category IS NULL')
    .get(req.user.id);
  const now = Date.now();
  if (existing) {
    db.prepare('UPDATE budgets SET total_budget = ?, updated_at = ? WHERE id = ?')
      .run(amount, now, existing.id);
  } else {
    db.prepare(`INSERT INTO budgets (id, user_id, total_budget, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?)`)
      .run(uuid(), req.user.id, amount, now, now);
  }
  res.json({ ok: true, total_budget: amount });
});

router.put('/category', (req, res) => {
  const { category, category_budget } = req.body || {};
  if (typeof category !== 'string' || !category.trim())
    return res.status(400).json({ error: 'Category is required' });
  const amount = parseFloat(category_budget);
  if (!isFinite(amount) || amount < 0) return res.status(400).json({ error: 'Invalid amount' });
  const existing = db.prepare('SELECT id FROM budgets WHERE user_id = ? AND category = ?')
    .get(req.user.id, category);
  const now = Date.now();
  if (existing) {
    db.prepare('UPDATE budgets SET category_budget = ?, updated_at = ? WHERE id = ?')
      .run(amount, now, existing.id);
  } else {
    db.prepare(`INSERT INTO budgets (id, user_id, category, category_budget, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)`)
      .run(uuid(), req.user.id, category, amount, now, now);
  }
  res.json({ ok: true });
});

router.delete('/category/:category', (req, res) => {
  db.prepare('DELETE FROM budgets WHERE user_id = ? AND category = ?')
    .run(req.user.id, req.params.category);
  res.json({ ok: true });
});

module.exports = router;
