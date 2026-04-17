const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const dbPath = path.join(DATA_DIR, 'app.db');
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const migrations = [
  `CREATE TABLE IF NOT EXISTS users (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     email TEXT NOT NULL UNIQUE COLLATE NOCASE,
     password_hash TEXT NOT NULL,
     currency TEXT NOT NULL DEFAULT 'INR',
     reset_token TEXT,
     reset_token_expires INTEGER,
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS vendors (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     name TEXT NOT NULL,
     service_type TEXT,
     contact_phone TEXT,
     contact_email TEXT,
     address TEXT,
     notes TEXT,
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL,
     FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
   )`,
  `CREATE TABLE IF NOT EXISTS expenses (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     vendor_id TEXT,
     vendor_name_snapshot TEXT NOT NULL,
     category TEXT NOT NULL,
     payment_date TEXT NOT NULL,
     amount REAL NOT NULL,
     payment_mode TEXT NOT NULL,
     comments TEXT,
     invoice_number TEXT,
     work_description TEXT,
     project_area TEXT,
     verified INTEGER NOT NULL DEFAULT 0,
     source_type TEXT NOT NULL DEFAULT 'manual',
     source_file_name TEXT,
     attachment_url TEXT,
     tags TEXT,
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL,
     FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
     FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE SET NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_expenses_user_date ON expenses(user_id, payment_date)`,
  `CREATE INDEX IF NOT EXISTS idx_expenses_user_category ON expenses(user_id, category)`,
  `CREATE INDEX IF NOT EXISTS idx_expenses_user_vendor ON expenses(user_id, vendor_id)`,
  `CREATE TABLE IF NOT EXISTS budgets (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     total_budget REAL,
     category TEXT,
     category_budget REAL,
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL,
     FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
   )`,
  `CREATE TABLE IF NOT EXISTS import_jobs (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     file_name TEXT NOT NULL,
     stored_file TEXT,
     status TEXT NOT NULL,
     total_rows INTEGER NOT NULL DEFAULT 0,
     imported_rows INTEGER NOT NULL DEFAULT 0,
     skipped_rows INTEGER NOT NULL DEFAULT 0,
     failed_rows INTEGER NOT NULL DEFAULT 0,
     mapping_json TEXT,
     error_report_json TEXT,
     created_at INTEGER NOT NULL,
     FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
   )`,
];

for (const sql of migrations) db.exec(sql);

module.exports = { db, DATA_DIR, UPLOAD_DIR };
