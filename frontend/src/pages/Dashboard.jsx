import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { formatCurrency, formatDate, formatMonth } from '../utils/format.js';
import SummaryCard from '../components/SummaryCard.jsx';
import PageHeader from '../components/PageHeader.jsx';
import { LineChart, BarChart, PieChart } from '../components/charts/Charts.jsx';

export default function Dashboard() {
  const { user } = useAuth();
  const currency = user?.currency || 'INR';
  const fmt = (v) => formatCurrency(v, currency);
  const [summary, setSummary] = useState(null);
  const [monthly, setMonthly] = useState([]);
  const [byCategory, setByCategory] = useState([]);
  const [byVendor, setByVendor] = useState([]);
  const [byMode, setByMode] = useState([]);
  const [recent, setRecent] = useState([]);
  const [budgets, setBudgets] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [s, m, c, v, pm, r, b] = await Promise.all([
          api.analyticsSummary(),
          api.monthlyTrend(),
          api.byCategory(),
          api.byVendor({ limit: 8 }),
          api.byPaymentMode(),
          api.recentExpenses(6),
          api.getBudgets(),
        ]);
        if (!active) return;
        setSummary(s);
        setMonthly(m.data);
        setByCategory(c.data);
        setByVendor(v.data);
        setByMode(pm.data);
        setRecent(r.data);
        setBudgets(b);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  if (loading) return <div className="p-6 text-sm text-slate-500">Loading dashboard…</div>;

  const overBudget = (budgets?.categories || []).filter((c) => c.spent > c.category_budget && c.category_budget > 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Hello, ${user?.name?.split(' ')[0] || 'there'}`}
        subtitle="Here's where your construction project stands today."
        actions={<Link to="/expenses/new" className="btn-primary">+ Add Expense</Link>}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SummaryCard label="Lifetime spend" value={fmt(summary?.lifetime_total || 0)} sub={`${summary?.expense_count || 0} expenses`} />
        <SummaryCard label="This month" value={fmt(summary?.this_month_total || 0)} sub={`Week: ${fmt(summary?.this_week_total || 0)}`} accent="green" />
        <SummaryCard label="Avg / month" value={fmt(summary?.avg_monthly || 0)} accent="amber" />
        <SummaryCard label="Vendors" value={summary?.vendor_count || 0} sub="active in your directory" accent="slate" />
      </div>

      {budgets?.total_budget > 0 && (
        <div className="card">
          <div className="card-body space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-700">Budget vs actual</h2>
              <Link to="/settings" className="text-xs text-brand-600 hover:underline">Manage budgets</Link>
            </div>
            <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <div className="text-xs text-slate-500">Total budget</div>
                <div className="text-xl font-bold">{fmt(budgets.total_budget)}</div>
              </div>
              <div className="text-sm text-slate-600">
                Spent <span className="font-semibold text-slate-900">{fmt(budgets.total_spent)}</span> ·
                Remaining <span className="font-semibold text-emerald-600">{fmt(Math.max(0, budgets.total_remaining))}</span>
              </div>
            </div>
            <div className="h-3 w-full rounded-full bg-slate-100">
              <div
                className={`h-3 rounded-full ${budgets.total_percent > 100 ? 'bg-rose-500' : 'bg-brand-500'}`}
                style={{ width: `${Math.min(100, budgets.total_percent).toFixed(1)}%` }}
              />
            </div>
            {overBudget.length > 0 && (
              <div className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {overBudget.length} categor{overBudget.length > 1 ? 'ies are' : 'y is'} over budget: {overBudget.slice(0, 3).map((c) => c.category).join(', ')}.
              </div>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="card">
          <div className="card-body">
            <h2 className="mb-3 text-sm font-semibold text-slate-700">Monthly spending trend</h2>
            <LineChart
              data={monthly.map((m) => ({ label: formatMonth(m.month), value: m.total }))}
              formatter={fmt}
            />
          </div>
        </div>
        <div className="card">
          <div className="card-body">
            <h2 className="mb-3 text-sm font-semibold text-slate-700">Payment mode mix</h2>
            <PieChart
              data={byMode.map((r) => ({ label: r.payment_mode, value: r.total }))}
              formatter={fmt}
            />
          </div>
        </div>
        <div className="card">
          <div className="card-body">
            <h2 className="mb-3 text-sm font-semibold text-slate-700">Top categories</h2>
            <BarChart
              data={byCategory.slice(0, 10).map((r) => ({ label: r.category, value: r.total }))}
              formatter={fmt}
            />
          </div>
        </div>
        <div className="card">
          <div className="card-body">
            <h2 className="mb-3 text-sm font-semibold text-slate-700">Top vendors</h2>
            <BarChart
              data={byVendor.slice(0, 10).map((r) => ({ label: r.vendor, value: r.total }))}
              formatter={fmt}
            />
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-body">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-700">Recent expenses</h2>
            <Link to="/expenses" className="text-xs text-brand-600 hover:underline">View all</Link>
          </div>
          {recent.length === 0 ? (
            <div className="rounded-lg bg-slate-50 p-6 text-center text-sm text-slate-500">
              No expenses yet. <Link to="/expenses/new" className="text-brand-600 hover:underline">Add your first expense</Link>.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-2 py-2">Date</th>
                    <th className="px-2 py-2">Vendor</th>
                    <th className="px-2 py-2">Category</th>
                    <th className="px-2 py-2">Mode</th>
                    <th className="px-2 py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recent.map((e) => (
                    <tr key={e.id} className="hover:bg-slate-50">
                      <td className="px-2 py-2 text-slate-600">{formatDate(e.payment_date)}</td>
                      <td className="px-2 py-2 font-medium text-slate-800">{e.vendor_name_snapshot}</td>
                      <td className="px-2 py-2"><span className="badge-slate">{e.category}</span></td>
                      <td className="px-2 py-2 text-slate-600">{e.payment_mode}</td>
                      <td className="px-2 py-2 text-right font-semibold tabular-nums">{fmt(e.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
