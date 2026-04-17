import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { formatCurrency, formatDate } from '../utils/format.js';
import PageHeader from '../components/PageHeader.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { useToast } from '../components/Toast.jsx';

export default function Vendors() {
  const { user } = useAuth();
  const toast = useToast();
  const currency = user?.currency || 'INR';
  const fmt = (v) => formatCurrency(v, currency);
  const [vendors, setVendors] = useState([]);
  const [q, setQ] = useState('');
  const [defaults, setDefaults] = useState({ categories: [] });
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [toDelete, setToDelete] = useState(null);

  const load = async (query = '') => {
    const res = await api.listVendors(query ? { q: query } : {});
    setVendors(res.vendors);
  };
  useEffect(() => {
    api.defaults().then(setDefaults);
    load();
  }, []);

  const submit = async (values) => {
    try {
      if (editing) {
        await api.updateVendor(editing.id, values);
        toast.push('Vendor updated', 'success');
      } else {
        await api.createVendor(values);
        toast.push('Vendor added', 'success');
      }
      setShowForm(false); setEditing(null);
      load(q);
    } catch (err) { toast.push(err.message, 'error'); }
  };

  const confirmDelete = async () => {
    try {
      await api.deleteVendor(toDelete.id);
      toast.push('Vendor removed', 'success');
      setToDelete(null);
      load(q);
    } catch (err) { toast.push(err.message, 'error'); }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Vendor directory"
        subtitle={`${vendors.length} vendors on file.`}
        actions={<button onClick={() => { setEditing(null); setShowForm(true); }} className="btn-primary">+ Add Vendor</button>}
      />
      <div className="card">
        <div className="card-body">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              className="input sm:flex-1"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by name, phone, or email"
            />
            <button onClick={() => load(q)} className="btn-secondary">Search</button>
          </div>
          {vendors.length === 0 ? (
            <div className="mt-4 rounded-lg bg-slate-50 p-8 text-center text-sm text-slate-500">
              No vendors yet. Add your first one.
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {vendors.map((v) => (
                <div key={v.id} className="rounded-xl border border-slate-200 p-4 hover:border-brand-400 transition">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link to={`/vendors/${v.id}`} className="block truncate text-base font-semibold text-slate-900 hover:text-brand-600">
                        {v.name}
                      </Link>
                      <div className="text-xs text-slate-500">{v.service_type || 'Uncategorised'}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-semibold">{fmt(v.total_paid)}</div>
                      <div className="text-[11px] text-slate-500">{v.expense_count} payments</div>
                    </div>
                  </div>
                  <div className="mt-3 space-y-1 text-xs text-slate-600">
                    {v.contact_phone && <div>📞 {v.contact_phone}</div>}
                    {v.contact_email && <div>✉️ {v.contact_email}</div>}
                    {v.last_payment_date && <div>Last payment · {formatDate(v.last_payment_date)}</div>}
                  </div>
                  <div className="mt-3 flex gap-1">
                    <button onClick={() => { setEditing(v); setShowForm(true); }} className="btn-ghost px-2 py-1 text-xs">Edit</button>
                    <button onClick={() => setToDelete(v)} className="btn-ghost px-2 py-1 text-xs text-rose-600">Delete</button>
                    <Link to={`/vendors/${v.id}`} className="btn-ghost ml-auto px-2 py-1 text-xs">View</Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {showForm && (
        <VendorForm
          vendor={editing}
          categories={defaults.categories}
          onCancel={() => { setShowForm(false); setEditing(null); }}
          onSubmit={submit}
        />
      )}

      <ConfirmDialog
        open={!!toDelete}
        title="Remove vendor"
        message={`Remove ${toDelete?.name}? Existing expenses will keep the vendor name but unlink from this record.`}
        confirmLabel="Remove"
        danger
        onCancel={() => setToDelete(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

function VendorForm({ vendor, categories, onCancel, onSubmit }) {
  const [form, setForm] = useState({
    name: vendor?.name || '',
    service_type: vendor?.service_type || '',
    contact_phone: vendor?.contact_phone || '',
    contact_email: vendor?.contact_email || '',
    address: vendor?.address || '',
    notes: vendor?.notes || '',
  });
  const submit = (e) => { e.preventDefault(); onSubmit(form); };
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4">
      <div className="w-full max-w-lg rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
        <h3 className="mb-4 text-lg font-semibold">{vendor ? 'Edit vendor' : 'New vendor'}</h3>
        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="label">Name *</label>
            <input required className="input" value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className="label">Service type</label>
            <input className="input" list="vendor-cats" value={form.service_type}
              onChange={(e) => setForm({ ...form, service_type: e.target.value })} />
            <datalist id="vendor-cats">
              {categories.map((c) => <option key={c} value={c} />)}
            </datalist>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="label">Phone</label>
              <input className="input" value={form.contact_phone}
                onChange={(e) => setForm({ ...form, contact_phone: e.target.value })} />
            </div>
            <div>
              <label className="label">Email</label>
              <input type="email" className="input" value={form.contact_email}
                onChange={(e) => setForm({ ...form, contact_email: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label">Address</label>
            <input className="input" value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </div>
          <div>
            <label className="label">Notes</label>
            <textarea rows={2} className="textarea" value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onCancel} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">{vendor ? 'Save' : 'Create'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
