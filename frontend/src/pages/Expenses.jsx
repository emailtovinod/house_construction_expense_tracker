import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, downloadReport } from '../api.js';
import { useAuth } from '../auth.jsx';
import { formatCurrency, formatDate, asInputDate } from '../utils/format.js';
import PageHeader from '../components/PageHeader.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { useToast } from '../components/Toast.jsx';

export default function Expenses() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const currency = user?.currency || 'INR';
  const fmt = (v) => formatCurrency(v, currency);
  const [defaults, setDefaults] = useState({ categories: [], payment_modes: [] });
  const [vendors, setVendors] = useState([]);
  const [filters, setFilters] = useState({
    q: '',
    date_from: '',
    date_to: '',
    amount_min: '',
    amount_max: '',
    category: '',
    vendor_id: '',
    payment_mode: '',
    verified: '',
    source_type: '',
    sort: 'date_desc',
    page: 1,
    page_size: 25,
  });
  const [data, setData] = useState({ expenses: [], pagination: { total: 0, total_pages: 1 }, total_amount: 0 });
  const [loading, setLoading] = useState(true);
  const [toDelete, setToDelete] = useState(null);

  useEffect(() => {
    (async () => {
      const [d, v] = await Promise.all([api.defaults(), api.listVendors()]);
      setDefaults(d);
      setVendors(v.vendors);
    })();
  }, []);

  const load = useCallback(async (f = filters) => {
    setLoading(true);
    try {
      const query = Object.fromEntries(Object.entries(f).filter(([, val]) => val !== '' && val !== null));
      const res = await api.listExpenses(query);
      setData(res);
    } catch (err) {
      toast.push(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [filters, toast]);

  useEffect(() => { load(filters); }, [filters, load]);

  const setFilter = (patch) => setFilters((f) => ({ ...f, page: 1, ...patch }));
  const resetFilters = () => setFilters({
    q: '', date_from: '', date_to: '', amount_min: '', amount_max: '',
    category: '', vendor_id: '', payment_mode: '', verified: '', source_type: '',
    sort: 'date_desc', page: 1, page_size: filters.page_size,
  });

  const onExport = async (format) => {
    try {
      const query = Object.fromEntries(Object.entries(filters).filter(([, val]) => val !== '' && val !== null));
      query.format = format;
      await downloadReport('register', query);
    } catch (err) {
      toast.push(err.message, 'error');
    }
  };

  const confirmDelete = async () => {
    try {
      await api.deleteExpense(toDelete.id);
      toast.push('Expense deleted', 'success');
      setToDelete(null);
      load();
    } catch (err) { toast.push(err.message, 'error'); }
  };

  const duplicate = async (id) => {
    try {
      await api.duplicateExpense(id);
      toast.push('Expense duplicated for today', 'success');
      load();
    } catch (err) { toast.push(err.message, 'error'); }
  };

  const toggleVerify = async (e) => {
    try {
      await api.updateExpense(e.id, { verified: !e.verified });
      load();
    } catch (err) { toast.push(err.message, 'error'); }
  };

  const totalPages = data.pagination?.total_pages || 1;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Expenses"
        subtitle={`${data.pagination?.total || 0} records · Total ${fmt(data.total_amount)}`}
        actions={
          <>
            <button onClick={() => onExport('csv')} className="btn-secondary">Export CSV</button>
            <button onClick={() => onExport('xlsx')} className="btn-secondary">Export XLSX</button>
            <Link to="/expenses/new" className="btn-primary">+ Add Expense</Link>
          </>
        }
      />

      <div className="card">
        <div className="card-body space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              className="input sm:flex-1"
              placeholder="Search by vendor, note, invoice, category…"
              value={filters.q}
              onChange={(e) => setFilter({ q: e.target.value })}
            />
            <select className="select sm:w-48" value={filters.sort} onChange={(e) => setFilter({ sort: e.target.value })}>
              <option value="date_desc">Newest first</option>
              <option value="date_asc">Oldest first</option>
              <option value="amount_desc">Highest amount</option>
              <option value="amount_asc">Lowest amount</option>
              <option value="vendor_asc">Vendor A–Z</option>
              <option value="category_asc">Category A–Z</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            <select className="select" value={filters.category} onChange={(e) => setFilter({ category: e.target.value })}>
              <option value="">All categories</option>
              {defaults.categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select className="select" value={filters.vendor_id} onChange={(e) => setFilter({ vendor_id: e.target.value })}>
              <option value="">All vendors</option>
              {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
            <select className="select" value={filters.payment_mode} onChange={(e) => setFilter({ payment_mode: e.target.value })}>
              <option value="">All modes</option>
              {defaults.payment_modes.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            <select className="select" value={filters.verified} onChange={(e) => setFilter({ verified: e.target.value })}>
              <option value="">Verified (any)</option>
              <option value="true">Verified</option>
              <option value="false">Unverified</option>
            </select>
            <select className="select" value={filters.source_type} onChange={(e) => setFilter({ source_type: e.target.value })}>
              <option value="">Source (any)</option>
              <option value="manual">Manual</option>
              <option value="imported">Imported</option>
            </select>
            <button onClick={resetFilters} className="btn-ghost">Reset</button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div>
              <label className="label">From</label>
              <input type="date" className="input" value={filters.date_from} onChange={(e) => setFilter({ date_from: e.target.value })} />
            </div>
            <div>
              <label className="label">To</label>
              <input type="date" className="input" value={filters.date_to} onChange={(e) => setFilter({ date_to: e.target.value })} />
            </div>
            <div>
              <label className="label">Min amount</label>
              <input type="number" className="input" value={filters.amount_min} onChange={(e) => setFilter({ amount_min: e.target.value })} />
            </div>
            <div>
              <label className="label">Max amount</label>
              <input type="number" className="input" value={filters.amount_max} onChange={(e) => setFilter({ amount_max: e.target.value })} />
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-body">
          {loading ? (
            <div className="p-6 text-sm text-slate-500">Loading…</div>
          ) : data.expenses.length === 0 ? (
            <div className="rounded-lg bg-slate-50 p-8 text-center text-sm text-slate-500">
              No expenses match these filters.
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="min-w-full text-sm">
                  <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-2 py-2">Date</th>
                      <th className="px-2 py-2">Vendor</th>
                      <th className="px-2 py-2">Category</th>
                      <th className="px-2 py-2">Mode</th>
                      <th className="px-2 py-2">Invoice</th>
                      <th className="px-2 py-2">Verified</th>
                      <th className="px-2 py-2 text-right">Amount</th>
                      <th className="px-2 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.expenses.map((e) => (
                      <tr key={e.id} className="hover:bg-slate-50">
                        <td className="px-2 py-2 text-slate-600 whitespace-nowrap">{formatDate(e.payment_date)}</td>
                        <td className="px-2 py-2 font-medium">
                          <Link to={`/expenses/${e.id}`} className="hover:text-brand-600">{e.vendor_name_snapshot}</Link>
                          {e.source_type === 'imported' && <span className="ml-2 badge-amber">imported</span>}
                        </td>
                        <td className="px-2 py-2"><span className="badge-slate">{e.category}</span></td>
                        <td className="px-2 py-2">{e.payment_mode}</td>
                        <td className="px-2 py-2 text-slate-500">{e.invoice_number || '—'}</td>
                        <td className="px-2 py-2">
                          <button onClick={() => toggleVerify(e)} className={e.verified ? 'badge-green' : 'badge-slate'}>
                            {e.verified ? '✓ Verified' : 'Mark verified'}
                          </button>
                        </td>
                        <td className="px-2 py-2 text-right font-semibold tabular-nums">{fmt(e.amount)}</td>
                        <td className="px-2 py-2 text-right">
                          <div className="flex justify-end gap-1">
                            <Link to={`/expenses/${e.id}`} className="btn-ghost px-2 py-1 text-xs">Edit</Link>
                            <button onClick={() => duplicate(e.id)} className="btn-ghost px-2 py-1 text-xs">Duplicate</button>
                            <button onClick={() => setToDelete(e)} className="btn-ghost px-2 py-1 text-xs text-rose-600">Delete</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-2 md:hidden">
                {data.expenses.map((e) => (
                  <div key={e.id} className="rounded-xl border border-slate-200 p-3">
                    <div className="flex justify-between">
                      <div className="min-w-0">
                        <Link to={`/expenses/${e.id}`} className="block truncate font-semibold">{e.vendor_name_snapshot}</Link>
                        <div className="text-xs text-slate-500">{formatDate(e.payment_date)} · {e.payment_mode}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-semibold">{fmt(e.amount)}</div>
                        <span className="badge-slate mt-1 inline-block">{e.category}</span>
                      </div>
                    </div>
                    {e.comments && <div className="mt-2 line-clamp-2 text-xs text-slate-500">{e.comments}</div>}
                    <div className="mt-2 flex flex-wrap gap-1">
                      <Link to={`/expenses/${e.id}`} className="btn-ghost px-2 py-1 text-xs">Edit</Link>
                      <button onClick={() => duplicate(e.id)} className="btn-ghost px-2 py-1 text-xs">Duplicate</button>
                      <button onClick={() => setToDelete(e)} className="btn-ghost px-2 py-1 text-xs text-rose-600">Delete</button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex items-center justify-between text-sm">
                <div className="text-slate-500">
                  Page {data.pagination?.page} of {totalPages}
                </div>
                <div className="flex gap-2">
                  <button
                    className="btn-secondary"
                    disabled={filters.page <= 1}
                    onClick={() => setFilters((f) => ({ ...f, page: Math.max(1, f.page - 1) }))}
                  >Prev</button>
                  <button
                    className="btn-secondary"
                    disabled={filters.page >= totalPages}
                    onClick={() => setFilters((f) => ({ ...f, page: Math.min(totalPages, f.page + 1) }))}
                  >Next</button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={!!toDelete}
        title="Delete expense"
        message={`Delete ${toDelete?.vendor_name_snapshot}'s payment of ${fmt(toDelete?.amount || 0)}? This cannot be undone.`}
        confirmLabel="Delete"
        danger
        onCancel={() => setToDelete(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
