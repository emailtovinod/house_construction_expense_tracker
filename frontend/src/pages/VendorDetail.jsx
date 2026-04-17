import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { formatCurrency, formatDate } from '../utils/format.js';
import PageHeader from '../components/PageHeader.jsx';

export default function VendorDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const fmt = (v) => formatCurrency(v, user?.currency || 'INR');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await api.getVendor(id);
        setData(res);
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  if (loading) return <div className="p-6 text-sm text-slate-500">Loading vendor…</div>;
  if (!data?.vendor) return <div className="p-6 text-sm">Vendor not found.</div>;

  const v = data.vendor;

  return (
    <div className="space-y-5">
      <PageHeader
        title={v.name}
        subtitle={v.service_type}
        actions={<Link to="/vendors" className="btn-secondary">Back</Link>}
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="card">
          <div className="card-body">
            <h3 className="text-sm font-semibold text-slate-700">Contact</h3>
            <dl className="mt-3 space-y-2 text-sm">
              <div><dt className="text-slate-500">Phone</dt><dd>{v.contact_phone || '—'}</dd></div>
              <div><dt className="text-slate-500">Email</dt><dd>{v.contact_email || '—'}</dd></div>
              <div><dt className="text-slate-500">Address</dt><dd>{v.address || '—'}</dd></div>
              <div><dt className="text-slate-500">Notes</dt><dd className="whitespace-pre-wrap">{v.notes || '—'}</dd></div>
            </dl>
          </div>
        </div>
        <div className="card lg:col-span-2">
          <div className="card-body space-y-4">
            <h3 className="text-sm font-semibold text-slate-700">Summary</h3>
            <div className="grid grid-cols-3 gap-3">
              <Stat label="Total paid" value={fmt(v.total_paid)} />
              <Stat label="Payments" value={v.expense_count} />
              <Stat label="Last payment" value={v.last_payment_date ? formatDate(v.last_payment_date) : '—'} />
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-body">
          <h3 className="mb-3 text-sm font-semibold text-slate-700">Payment history</h3>
          {data.expenses?.length === 0 ? (
            <div className="rounded-lg bg-slate-50 p-8 text-center text-sm text-slate-500">No payments yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-2 py-2">Date</th>
                    <th className="px-2 py-2">Category</th>
                    <th className="px-2 py-2">Mode</th>
                    <th className="px-2 py-2">Invoice</th>
                    <th className="px-2 py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.expenses.map((e) => (
                    <tr key={e.id}>
                      <td className="px-2 py-2">
                        <Link to={`/expenses/${e.id}`} className="hover:text-brand-600">{formatDate(e.payment_date)}</Link>
                      </td>
                      <td className="px-2 py-2"><span className="badge-slate">{e.category}</span></td>
                      <td className="px-2 py-2">{e.payment_mode}</td>
                      <td className="px-2 py-2 text-slate-500">{e.invoice_number || '—'}</td>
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

function Stat({ label, value }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
    </div>
  );
}
