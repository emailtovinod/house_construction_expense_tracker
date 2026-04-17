function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function isValidEmail(v) {
  return typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
}

function isValidDate(v) {
  if (typeof v !== 'string') return false;
  const d = new Date(v);
  return !isNaN(d.getTime());
}

function normalizeDate(v) {
  const d = new Date(v);
  if (isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function parseAmount(v) {
  if (typeof v === 'number' && isFinite(v)) return v;
  if (typeof v !== 'string') return NaN;
  const cleaned = v.replace(/[,\s₹$€£]/g, '');
  const n = parseFloat(cleaned);
  return isFinite(n) ? n : NaN;
}

function validateExpenseInput(body) {
  const errors = [];
  if (!isNonEmptyString(body.vendor_name_snapshot) && !isNonEmptyString(body.vendor_name)) {
    errors.push('vendor name is required');
  }
  if (!isNonEmptyString(body.category)) errors.push('category is required');
  if (!isValidDate(body.payment_date)) errors.push('payment date is invalid');
  const amount = parseAmount(body.amount);
  if (!isFinite(amount) || amount <= 0) errors.push('amount must be a positive number');
  if (!isNonEmptyString(body.payment_mode)) errors.push('payment mode is required');
  return { errors, amount };
}

function validatePassword(pw) {
  if (typeof pw !== 'string') return 'password is required';
  if (pw.length < 8) return 'password must be at least 8 characters';
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw))
    return 'password must contain letters and numbers';
  return null;
}

module.exports = {
  isNonEmptyString,
  isValidEmail,
  isValidDate,
  normalizeDate,
  parseAmount,
  validateExpenseInput,
  validatePassword,
};
