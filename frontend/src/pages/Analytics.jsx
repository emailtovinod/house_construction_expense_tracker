import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { formatCurrency, formatMonth } from '../utils/format.js';
import PageHeader from '../components/PageHeader.jsx';
import { LineChart, BarChart, PieChart } from '../components/charts/Charts.jsx';

export default function Analytics() {
  const { user } = useAuth();
  const fmt = (v) => formatCurrency(v, user?.currency || 'INR');
  const [defaults, setDefaults] = useState({ categories: [], payment_modes: [] });
  const [filters, setFilters] = useState({ date_from: '', date_to: '', category: '', payment_mode: '', project_area: '' });
  const [summary, setSummary] = useState(null);
  const [monthly, setMonthly] = useState([]);
  const [byCategory, setByCategory] = useState([]);
  const [byVendor, setByVendor] = useState([]);
  const [byMode, setByMode] = useState([]);
  const [byArea, setByArea] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { api.defaults().then(setDefaults); }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      const query = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== ''));
      const [s, m, c, v, pm, pa] = await Promise.all([
        api.analyticsSummary(query),
        api.monthlyTrend(query),
        api.byCategory(query),
        api.byVendor({ ...query, limit: 10 }),
        api.byPaymentMode(query),
        api.byProjectArea(query),
      ]);
      if (!active) return;
      setSummary(s);
      setMonthly(m.data);
      setByCategory(c.data);
      setByVendor(v.data);
      setByMode(pm.data);
      setByArea(pa.data);
      setLoading(false);
    })();
    return () => { active = false; };
  }, [filters]);

  const setF = (patch) => setFilters((f) => ({ ...f, ...patch }));

  const activeFilters = useMemo(
    () => Object.entries(filters).filter(([, v]) => v !== '').map(([k, v]) => `${k}:${v}`).join(', '),
    [filters]
  );

  const drillLink = (extra) => {
    const params = new URLSearchParams({ ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== '')), ...extra });
    return `/expenses?${params}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        subtitle={activeFilters || 'Aggregate view of all your construction spend.'}
      />

      <div className="card">
        <div className="card-body">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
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
            <div>
              <label className="label">Project area</label>
              <input className="input" value={filters.project_area} onChange={(e) => setF({ project_area: e.target.value })} placeholder="e.g. Kitchen" />
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="p-6 text-sm text-slate-500">Crunching numbers…</div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Total (filtered)" value={fmt(summary?.lifetime_total || 0)} sub={`${summary?.expense_count || 0} expenses`} />
            <Stat label="This month" value={fmt(summary?.this_month_total || 0)} />
            <Stat label="Top category" value={summary?.top_category?.category || '—'} sub={summary?.top_category ? fmt(summary.top_category.total) : null} />
            <Stat label="Largest payment" value={summary?.largest_expense ? fmt(summary.largest_expense.amount) : '—'} sub={summary?.largest_expense?.vendor_name_snapshot} />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Chart title="Monthly trend">
              <LineChart data={monthly.map((m) => ({ label: formatMonth(m.month), value: m.total }))} formatter={fmt} />
            </Chart>
            <Chart title="Payment mode mix">
              <PieChart data={byMode.map((r) => ({ label: r.payment_mode, value: r.total }))} formatter={fmt} />
            </Chart>
            <Chart title="Top categories" foot={<Link to={drillLink({})} className="text-xs text-brand-600 hover:underline">View all expenses →</Link>}>
              <BarChart data={byCategory.slice(0, 12).map((r) => ({ label: r.category, value: r.total }))} formatter={fmt} />
            </Chart>
            <Chart title="Top vendors">
              <BarChart data={byVendor.slice(0, 12).map((r) => ({ label: r.vendor, value: r.total }))} formatter={fmt} />
            </Chart>
            <Chart title="Spend by project area" className="lg:col-span-2">
              <BarChart data={byArea.map((r) => ({ label: r.area, value: r.total }))} formatter={fmt} />
            </Chart>
          </div>

          <div className="card">
            <div className="card-body">
              <h3 className="mb-3 text-sm font-semibold text-slate-700">Category drill-down</h3>
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-2 py-2">Category</th>
                      <th className="px-2 py-2 text-right">Expenses</th>
                      <th className="px-2 py-2 text-right">Total</th>
                      <th className="px-2 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {byCategory.map((r) => (
                      <tr key={r.category}>
                        <td className="px-2 py-2">{r.category}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{r.count}</td>
                        <td className="px-2 py-2 text-right font-semibold tabular-nums">{fmt(r.total)}</td>
                        <td className="px-2 py-2 text-right">
                          <Link to={drillLink({ category: r.category })} className="text-xs text-brand-600 hover:underline">View →</Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Chart({ title, children, foot, className = '' }) {
  return (
    <div className={`card ${className}`}>
      <div className="card-body">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-700">{title}</h3>
          {foot}
        </div>
        {children}
      </div>
    </div>
  );
}

function Stat({ label, value, sub }) {
  return (
    <div className="card">
      <div className="card-body">
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</div>
        <div className="mt-1 text-xl font-bold tabular-nums">{value}</div>
        {sub && <div className="mt-1 text-xs text-slate-500 truncate">{sub}</div>}
      </div>
    </div>
  );
}
