import React, { useEffect, useState } from 'react';
import { api, downloadReport } from '../api.js';
import PageHeader from '../components/PageHeader.jsx';
import { useToast } from '../components/Toast.jsx';

const REPORTS = [
  { key: 'register', title: 'Full expense register', desc: 'Every record with all key columns.' },
  { key: 'monthly', title: 'Monthly spend summary', desc: 'Spend totals bucketed by month.' },
  { key: 'category-summary', title: 'Category expense summary', desc: 'Totals by service category.' },
  { key: 'vendor-ledger', title: 'Vendor payment ledger', desc: 'How much each vendor has been paid.' },
  { key: 'payment-mode', title: 'Payment mode summary', desc: 'Split of cash, UPI, bank transfer etc.' },
  { key: 'budget-vs-actual', title: 'Budget vs actual report', desc: 'Compare category budgets with actual spend.' },
];

export default function Reports() {
  const toast = useToast();
  const [defaults, setDefaults] = useState({ categories: [], payment_modes: [] });
  const [filters, setFilters] = useState({ date_from: '', date_to: '', category: '', payment_mode: '' });
  const [busy, setBusy] = useState('');

  useEffect(() => { api.defaults().then(setDefaults); }, []);

  const download = async (key, format) => {
    setBusy(`${key}-${format}`);
    try {
      const query = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== ''));
      query.format = format;
      await downloadReport(key, query);
    } catch (err) {
      toast.push(err.message, 'error');
    } finally {
      setBusy('');
    }
  };

  const setF = (patch) => setFilters((f) => ({ ...f, ...patch }));

  return (
    <div className="space-y-5">
      <PageHeader title="Reports" subtitle="Download CSV or Excel exports of filtered data." />
      <div className="card">
        <div className="card-body">
          <h3 className="mb-3 text-sm font-semibold text-slate-700">Filters applied to every report</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div>
              <label className="label">From</label>
              <input type="date" className="input" value={filters.date_from} onChange={(e) => setF({ date_from: e.target.value })} />
            </div>
            <div>
              <label className="label">To</label>
              <input type="date" className="input" value={filters.date_to} onChange={(e) => setF({ date_to: e.target.value })} />
            </div>
            <div>
              <label className="label">Category</label>
              <select className="select" value={filters.category} onChange={(e) => setF({ category: e.target.value })}>
                <option value="">All</option>
                {defaults.categories.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Payment mode</label>
              <select className="select" value={filters.payment_mode} onChange={(e) => setF({ payment_mode: e.target.value })}>
                <option value="">All</option>
                {defaults.payment_modes.map((m) => <option key={m}>{m}</option>)}
              </select>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {REPORTS.map((r) => (
          <div key={r.key} className="card">
            <div className="card-body flex items-start justify-between gap-4">
              <div>
                <h4 className="font-semibold">{r.title}</h4>
                <p className="mt-1 text-sm text-slate-500">{r.desc}</p>
              </div>
              <div className="flex flex-col gap-2">
                <button className="btn-secondary" onClick={() => download(r.key, 'csv')}
                  disabled={busy === `${r.key}-csv`}>
                  {busy === `${r.key}-csv` ? '…' : 'CSV'}
                </button>
                <button className="btn-primary" onClick={() => download(r.key, 'xlsx')}
                  disabled={busy === `${r.key}-xlsx`}>
                  {busy === `${r.key}-xlsx` ? '…' : 'Excel'}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="card">
        <div className="card-body">
          <h3 className="text-sm font-semibold text-slate-700">Tip</h3>
          <p className="mt-1 text-sm text-slate-600">
            You can print any report by opening the downloaded file and using your spreadsheet's print layout.
            Use the filters above to produce monthly or category-specific statements for quick sharing.
          </p>
        </div>
      </div>
    </div>
  );
}
