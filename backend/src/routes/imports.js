const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuid } = require('uuid');
const { db, UPLOAD_DIR } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { parseFile, autoDetectMapping, applyMapping, validateRow } = require('../services/importParser');

const router = express.Router();
router.use(requireAuth);

const IMPORT_DIR = path.join(UPLOAD_DIR, 'imports');
if (!fs.existsSync(IMPORT_DIR)) fs.mkdirSync(IMPORT_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, IMPORT_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.xlsx';
    cb(null, `${uuid()}${ext}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = /\.(xlsx|xls|csv)$/i.test(file.originalname);
    if (!ok) return cb(new Error('Only .xlsx, .xls, .csv are supported'));
    cb(null, true);
  },
});

router.post('/upload', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  try {
    const { headers, rows } = parseFile(req.file.path);
    if (!headers.length) {
      return res.status(400).json({ error: 'Could not read sheet contents or sheet is empty' });
    }
    const mapping = autoDetectMapping(headers);
    const jobId = uuid();
    db.prepare(`INSERT INTO import_jobs (id, user_id, file_name, stored_file, status, total_rows, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
      jobId, req.user.id, req.file.originalname, req.file.filename, 'pending', rows.length, Date.now()
    );
    res.json({
      job_id: jobId,
      file_name: req.file.originalname,
      headers,
      sample_rows: rows.slice(0, 5),
      total_rows: rows.length,
      suggested_mapping: mapping,
    });
  } catch (err) {
    try { fs.unlinkSync(req.file.path); } catch {}
    res.status(400).json({ error: `Failed to parse file: ${err.message}` });
  }
});

router.post('/preview', (req, res) => {
  const { job_id, mapping } = req.body || {};
  if (!job_id || !mapping) return res.status(400).json({ error: 'job_id and mapping required' });
  const job = db.prepare('SELECT * FROM import_jobs WHERE id = ? AND user_id = ?')
    .get(job_id, req.user.id);
  if (!job) return res.status(404).json({ error: 'Import job not found' });
  const full = path.join(IMPORT_DIR, job.stored_file);
  if (!fs.existsSync(full)) return res.status(410).json({ error: 'Import file no longer available' });

  const { rows } = parseFile(full);
  const mapped = applyMapping(rows, mapping);

  const seen = new Set();
  const results = mapped.map((row, idx) => {
    const v = validateRow(row);
    const key = `${(v.row.vendor_name_snapshot || '').toLowerCase()}|${v.row.payment_date}|${v.row.amount}`;
    const duplicate = v.valid && seen.has(key);
    if (v.valid) seen.add(key);
    return { index: idx, ...v, duplicate };
  });

  const valid = results.filter((r) => r.valid && !r.duplicate).length;
  const invalid = results.filter((r) => !r.valid).length;
  const duplicates = results.filter((r) => r.duplicate).length;

  db.prepare('UPDATE import_jobs SET mapping_json = ?, status = ? WHERE id = ?')
    .run(JSON.stringify(mapping), 'previewed', job_id);

  res.json({ job_id, total: results.length, valid, invalid, duplicates, rows: results });
});

router.post('/confirm', (req, res) => {
  const { job_id, mapping, skip_indices = [] } = req.body || {};
  if (!job_id || !mapping) return res.status(400).json({ error: 'job_id and mapping required' });
  const job = db.prepare('SELECT * FROM import_jobs WHERE id = ? AND user_id = ?')
    .get(job_id, req.user.id);
  if (!job) return res.status(404).json({ error: 'Import job not found' });
  const full = path.join(IMPORT_DIR, job.stored_file);
  if (!fs.existsSync(full)) return res.status(410).json({ error: 'Import file no longer available' });

  const { rows } = parseFile(full);
  const mapped = applyMapping(rows, mapping);
  const skipSet = new Set(skip_indices.map((n) => parseInt(n, 10)));

  let imported = 0;
  let skipped = 0;
  let failed = 0;
  const errors = [];
  const seen = new Set();

  const insert = db.prepare(`INSERT INTO expenses (
      id, user_id, vendor_id, vendor_name_snapshot, category, payment_date, amount,
      payment_mode, comments, invoice_number, work_description, project_area,
      verified, source_type, source_file_name, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

  const findVendor = db.prepare('SELECT id FROM vendors WHERE user_id = ? AND LOWER(name) = LOWER(?)');
  const insertVendor = db.prepare(`INSERT INTO vendors (id, user_id, name, service_type, created_at, updated_at)
                                   VALUES (?, ?, ?, ?, ?, ?)`);

  const tx = db.transaction(() => {
    mapped.forEach((row, idx) => {
      if (skipSet.has(idx)) { skipped += 1; return; }
      const v = validateRow(row);
      if (!v.valid) { failed += 1; errors.push({ index: idx, errors: v.errors }); return; }
      const key = `${v.row.vendor_name_snapshot.toLowerCase()}|${v.row.payment_date}|${v.row.amount}`;
      if (seen.has(key)) { skipped += 1; return; }
      seen.add(key);

      let vendorRow = findVendor.get(req.user.id, v.row.vendor_name_snapshot);
      let vendorId = vendorRow?.id;
      if (!vendorId) {
        vendorId = uuid();
        const now = Date.now();
        insertVendor.run(vendorId, req.user.id, v.row.vendor_name_snapshot, v.row.category, now, now);
      }
      const now = Date.now();
      insert.run(
        uuid(), req.user.id, vendorId, v.row.vendor_name_snapshot, v.row.category,
        v.row.payment_date, v.row.amount, v.row.payment_mode,
        v.row.comments || null, v.row.invoice_number || null,
        v.row.work_description || null, v.row.project_area || null,
        0, 'imported', job.file_name, now, now
      );
      imported += 1;
    });
    db.prepare(`UPDATE import_jobs SET status = ?, imported_rows = ?, skipped_rows = ?,
                                       failed_rows = ?, error_report_json = ?
                WHERE id = ?`).run('completed', imported, skipped, failed, JSON.stringify(errors), job_id);
  });
  tx();

  res.json({ job_id, imported, skipped, failed, errors });
});

router.get('/history', (req, res) => {
  const rows = db.prepare(`SELECT id, file_name, status, total_rows, imported_rows, skipped_rows,
                                  failed_rows, created_at FROM import_jobs
                            WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`).all(req.user.id);
  res.json({ jobs: rows.map((r) => ({ ...r, created_at: new Date(r.created_at).toISOString() })) });
});

router.get('/template', (_req, res) => {
  const xlsx = require('xlsx');
  const ws = xlsx.utils.aoa_to_sheet([
    ['Vendor', 'Category', 'Date', 'Amount', 'Payment Mode', 'Invoice Number', 'Comments', 'Project Area'],
    ['Sharma Tiles', 'Tiles / Flooring', '2026-01-15', 42500, 'UPI', 'INV-1201', 'Living room tiles', 'Ground Floor'],
    ['Raj Electrical', 'Electrical', '2026-01-20', 18900, 'Bank Transfer', 'INV-56', 'Wiring phase 1', 'First Floor'],
  ]);
  const wb = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(wb, ws, 'Expenses');
  const buf = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', 'attachment; filename=\"expense-import-template.xlsx\"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
});

module.exports = router;
