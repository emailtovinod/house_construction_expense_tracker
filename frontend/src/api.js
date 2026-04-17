const BASE = '/api';
const TOKEN_KEY = 'buildledger_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body && typeof options.body !== 'string' && !(options.body instanceof FormData)) {
    options.body = JSON.stringify(options.body);
  } else if (options.body instanceof FormData) {
    delete headers['Content-Type'];
  }
  const res = await fetch(BASE + path, { ...options, headers });
  const ct = res.headers.get('content-type') || '';
  const body = ct.includes('application/json') ? await res.json() : await res.text();
  if (!res.ok) {
    const message = (body && body.error) || (typeof body === 'string' ? body : 'Request failed');
    const err = new Error(message);
    err.status = res.status;
    err.body = body;
    throw err;
  }
  return body;
}

export const api = {
  // auth
  register: (body) => request('/auth/register', { method: 'POST', body }),
  login: (body) => request('/auth/login', { method: 'POST', body }),
  me: () => request('/auth/me'),
  updateMe: (body) => request('/auth/me', { method: 'PATCH', body }),
  changePassword: (body) => request('/auth/change-password', { method: 'POST', body }),
  forgotPassword: (body) => request('/auth/forgot-password', { method: 'POST', body }),
  resetPassword: (body) => request('/auth/reset-password', { method: 'POST', body }),

  // meta
  defaults: () => request('/meta/defaults'),

  // vendors
  listVendors: (q = {}) => request('/vendors?' + new URLSearchParams(q)),
  getVendor: (id) => request(`/vendors/${id}`),
  createVendor: (body) => request('/vendors', { method: 'POST', body }),
  updateVendor: (id, body) => request(`/vendors/${id}`, { method: 'PUT', body }),
  deleteVendor: (id) => request(`/vendors/${id}`, { method: 'DELETE' }),

  // expenses
  listExpenses: (q = {}) => request('/expenses?' + new URLSearchParams(q)),
  getExpense: (id) => request(`/expenses/${id}`),
  createExpense: (body) => request('/expenses', { method: 'POST', body }),
  updateExpense: (id, body) => request(`/expenses/${id}`, { method: 'PUT', body }),
  deleteExpense: (id) => request(`/expenses/${id}`, { method: 'DELETE' }),
  duplicateExpense: (id) => request(`/expenses/${id}/duplicate`, { method: 'POST' }),
  uploadAttachment: (id, formData) =>
    request(`/expenses/${id}/attachment`, { method: 'POST', body: formData }),

  // budgets
  getBudgets: () => request('/budgets'),
  setTotalBudget: (body) => request('/budgets/total', { method: 'PUT', body }),
  setCategoryBudget: (body) => request('/budgets/category', { method: 'PUT', body }),
  deleteCategoryBudget: (cat) =>
    request(`/budgets/category/${encodeURIComponent(cat)}`, { method: 'DELETE' }),

  // analytics
  analyticsSummary: (q = {}) => request('/analytics/summary?' + new URLSearchParams(q)),
  monthlyTrend: (q = {}) => request('/analytics/monthly-trend?' + new URLSearchParams(q)),
  byCategory: (q = {}) => request('/analytics/by-category?' + new URLSearchParams(q)),
  byVendor: (q = {}) => request('/analytics/by-vendor?' + new URLSearchParams(q)),
  byPaymentMode: (q = {}) => request('/analytics/by-payment-mode?' + new URLSearchParams(q)),
  byProjectArea: (q = {}) => request('/analytics/by-project-area?' + new URLSearchParams(q)),
  recentExpenses: (limit = 5) => request(`/analytics/recent?limit=${limit}`),

  // imports
  uploadImport: (formData) => request('/imports/upload', { method: 'POST', body: formData }),
  previewImport: (body) => request('/imports/preview', { method: 'POST', body }),
  confirmImport: (body) => request('/imports/confirm', { method: 'POST', body }),
  importHistory: () => request('/imports/history'),

  // reports
  reportUrl: (type, q = {}) => `${BASE}/reports/${type}?${new URLSearchParams(q)}`,
};

export async function downloadReport(type, query = {}) {
  const token = getToken();
  const res = await fetch(api.reportUrl(type, query), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error('Failed to download report');
  const blob = await res.blob();
  const cd = res.headers.get('content-disposition') || '';
  const match = cd.match(/filename="?([^";]+)"?/);
  const filename = match ? match[1] : `${type}.csv`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 1000);
}
