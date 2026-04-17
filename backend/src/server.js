require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const path = require('path');

const { db, UPLOAD_DIR } = require('./db');
const authRoutes = require('./routes/auth');
const expenseRoutes = require('./routes/expenses');
const vendorRoutes = require('./routes/vendors');
const budgetRoutes = require('./routes/budgets');
const analyticsRoutes = require('./routes/analytics');
const importRoutes = require('./routes/imports');
const reportRoutes = require('./routes/reports');
const metaRoutes = require('./routes/meta');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors({
  origin: (origin, cb) => cb(null, true),
  credentials: true,
}));
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'home-expense-tracker', time: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/meta', metaRoutes);
app.use('/api/vendors', vendorRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/budgets', budgetRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/imports', importRoutes);
app.use('/api/reports', reportRoutes);

app.use('/uploads', express.static(UPLOAD_DIR));

app.use((err, _req, res, _next) => {
  console.error('[error]', err);
  const status = err.status || 500;
  res.status(status).json({ error: err.message || 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`[home-expense-tracker] listening on port ${PORT}`);
  console.log(`[home-expense-tracker] db ready at ${path.resolve(db.name)}`);
});
