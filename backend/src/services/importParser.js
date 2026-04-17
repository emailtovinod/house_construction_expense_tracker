const xlsx = require('xlsx');
const fs = require('fs');
const path = require('path');

const FIELD_ALIASES = {
  vendor_name_snapshot: ['vendor', 'vendor name', 'vendor_name', 'supplier', 'payee', 'contractor', 'shop', 'party'],
  category: ['category', 'service', 'service type', 'service_type', 'type', 'header', 'item'],
  payment_date: ['date', 'payment date', 'payment_date', 'paid on', 'paid_on', 'txn date'],
  amount: ['amount', 'total', 'rs', 'inr', 'value', 'price', 'paid', 'cost'],
  payment_mode: ['mode', 'payment mode', 'payment_mode', 'paid via', 'method'],
  comments: ['comments', 'note', 'notes', 'remarks', 'description'],
  invoice_number: ['invoice', 'invoice number', 'invoice_no', 'bill no', 'bill number'],
  work_description: ['work', 'work description', 'work_description', 'detail'],
  project_area: ['area', 'section', 'location', 'room', 'project area'],
  contact_phone: ['phone', 'mobile', 'contact'],
};

function normalizeHeader(h) {
  return String(h || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function autoDetectMapping(headers) {
  const mapping = {};
  const normalized = headers.map(normalizeHeader);
  for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
    for (let i = 0; i < normalized.length; i += 1) {
      const h = normalized[i];
      if (aliases.includes(h) || aliases.some((a) => h.includes(a))) {
        if (!Object.values(mapping).includes(headers[i])) {
          mapping[field] = headers[i];
          break;
        }
      }
    }
  }
  return mapping;
}

function excelDateToISO(value) {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date && !isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  if (typeof value === 'number') {
    const parsed = xlsx.SSF.parse_date_code(value);
    if (parsed) {
      const d = new Date(Date.UTC(parsed.y, parsed.m - 1, parsed.d));
      if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
    }
  }
  const s = String(value).trim();
  const tryFormats = [s, s.replace(/\./g, '-'), s.replace(/\//g, '-')];
  for (const f of tryFormats) {
    const d = new Date(f);
    if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  const m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (m) {
    const day = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10);
    let yr = parseInt(m[3], 10);
    if (yr < 100) yr += 2000;
    const d = new Date(Date.UTC(yr, mo - 1, day));
    if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  return null;
}

function parseFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const buf = fs.readFileSync(filePath);
  const wb = xlsx.read(buf, { type: 'buffer', cellDates: true });
  const sheetName = wb.SheetNames[0];
  const sheet = wb.Sheets[sheetName];
  const rows = xlsx.utils.sheet_to_json(sheet, { defval: null, raw: true });
  if (!rows.length) return { headers: [], rows: [] };
  const headers = Object.keys(rows[0]);
  return { headers, rows, ext };
}

function applyMapping(rows, mapping) {
  return rows.map((row) => {
    const result = {};
    for (const [field, sourceCol] of Object.entries(mapping)) {
      if (!sourceCol) continue;
      const val = row[sourceCol];
      result[field] = val === null || val === undefined ? null : val;
    }
    return result;
  });
}

function validateRow(row) {
  const errors = [];
  const warnings = [];
  const out = { ...row };

  if (!row.vendor_name_snapshot || String(row.vendor_name_snapshot).trim() === '') {
    errors.push('vendor name missing');
  } else {
    out.vendor_name_snapshot = String(row.vendor_name_snapshot).trim();
  }

  if (!row.category || String(row.category).trim() === '') {
    warnings.push('category missing, defaulting to Miscellaneous');
    out.category = 'Miscellaneous';
  } else {
    out.category = String(row.category).trim();
  }

  const iso = excelDateToISO(row.payment_date);
  if (!iso) errors.push('invalid or missing payment date');
  else out.payment_date = iso;

  const raw = row.amount;
  let amount = NaN;
  if (typeof raw === 'number') amount = raw;
  else if (raw !== null && raw !== undefined) {
    amount = parseFloat(String(raw).replace(/[,\s₹$€£]/g, ''));
  }
  if (!isFinite(amount) || amount <= 0) errors.push('invalid or missing amount');
  else out.amount = amount;

  if (!row.payment_mode || String(row.payment_mode).trim() === '') {
    warnings.push('payment mode missing, defaulting to Other');
    out.payment_mode = 'Other';
  } else {
    out.payment_mode = String(row.payment_mode).trim();
  }

  ['comments', 'invoice_number', 'work_description', 'project_area'].forEach((k) => {
    if (row[k] !== null && row[k] !== undefined) out[k] = String(row[k]).trim();
  });

  return { valid: errors.length === 0, errors, warnings, row: out };
}

module.exports = { autoDetectMapping, parseFile, applyMapping, validateRow, FIELD_ALIASES };
