import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { api } from '../api.js';
import { useToast } from '../components/Toast.jsx';
import PageHeader from '../components/PageHeader.jsx';
import { asInputDate } from '../utils/format.js';

const today = () => new Date().toISOString().slice(0, 10);

export default function ExpenseEdit() {
  const { id } = useParams();
  const isNew = !id || id === 'new';
  const navigate = useNavigate();
  const toast = useToast();
  const [defaults, setDefaults] = useState({ categories: [], payment_modes: [] });
  const [vendors, setVendors] = useState([]);
  const [form, setForm] = useState({
    vendor_id: '',
    vendor_name_snapshot: '',
    category: '',
    payment_date: today(),
    amount: '',
    payment_mode: '',
    comments: '',
    invoice_number: '',
    work_description: '',
    project_area: '',
    verified: false,
  });
  const [attachment, setAttachment] = useState(null);
  const [attachmentFile, setAttachmentFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const [d, v] = await Promise.all([api.defaults(), api.listVendors()]);
      setDefaults(d);
      setVendors(v.vendors);
      if (!isNew) {
        const { expense } = await api.getExpense(id);
        setForm({
          vendor_id: expense.vendor_id || '',
          vendor_name_snapshot: expense.vendor_name_snapshot || '',
          category: expense.category || '',
          payment_date: asInputDate(expense.payment_date) || today(),
          amount: expense.amount || '',
          payment_mode: expense.payment_mode || '',
          comments: expense.comments || '',
          invoice_number: expense.invoice_number || '',
          work_description: expense.work_description || '',
          project_area: expense.project_area || '',
          verified: !!expense.verified,
        });
        setAttachment(expense.attachment_url);
      }
      setLoading(false);
    })();
  }, [id, isNew]);

  const onChange = (field, value) => setForm((f) => ({ ...f, [field]: value }));

  const onVendorChange = (value) => {
    const vendor = vendors.find((v) => v.id === value);
    if (vendor) setForm((f) => ({ ...f, vendor_id: vendor.id, vendor_name_snapshot: vendor.name, category: f.category || vendor.service_type || '' }));
    else setForm((f) => ({ ...f, vendor_id: '' }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      let expense;
      if (isNew) {
        const res = await api.createExpense(form);
        expense = res.expense;
        toast.push('Expense added', 'success');
      } else {
        const res = await api.updateExpense(id, form);
        expense = res.expense;
        toast.push('Expense updated', 'success');
      }
      if (attachmentFile && expense) {
        const fd = new FormData();
        fd.append('file', attachmentFile);
        await api.uploadAttachment(expense.id, fd);
      }
      navigate('/expenses');
    } catch (err) {
      toast.push(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-6 text-sm text-slate-500">Loading…</div>;

  return (
    <div className="space-y-5">
      <PageHeader
        title={isNew ? 'Add expense' : 'Edit expense'}
        subtitle={isNew ? 'Capture a new construction payment.' : 'Update details of this payment record.'}
        actions={<Link to="/expenses" className="btn-secondary">Back to list</Link>}
      />
      <form onSubmit={submit} className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <div className="card-body space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Vendor *</label>
                <input
                  className="input"
                  list="vendor-list"
                  value={form.vendor_name_snapshot}
                  onChange={(e) => {
                    const name = e.target.value;
                    const match = vendors.find((v) => v.name.toLowerCase() === name.toLowerCase());
                    setForm((f) => ({ ...f, vendor_name_snapshot: name, vendor_id: match?.id || '' }));
                  }}
                  placeholder="Type or pick a vendor"
                  required
                />
                <datalist id="vendor-list">
                  {vendors.map((v) => <option key={v.id} value={v.name} />)}
                </datalist>
                <p className="mt-1 text-[11px] text-slate-500">New vendors are saved automatically.</p>
              </div>
              <div>
                <label className="label">Category *</label>
                <input
                  className="input"
                  list="category-list"
                  value={form.category}
                  onChange={(e) => onChange('category', e.target.value)}
                  required
                />
                <datalist id="category-list">
                  {defaults.categories.map((c) => <option key={c} value={c} />)}
                </datalist>
              </div>
              <div>
                <label className="label">Payment date *</label>
                <input type="date" className="input" value={form.payment_date}
                  onChange={(e) => onChange('payment_date', e.target.value)} required />
              </div>
              <div>
                <label className="label">Amount *</label>
                <input type="number" step="0.01" min="0.01" className="input" value={form.amount}
                  onChange={(e) => onChange('amount', e.target.value)} required />
              </div>
              <div>
                <label className="label">Payment mode *</label>
                <select className="select" value={form.payment_mode}
                  onChange={(e) => onChange('payment_mode', e.target.value)} required>
                  <option value="">Select…</option>
                  {defaults.payment_modes.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Invoice number</label>
                <input className="input" value={form.invoice_number}
                  onChange={(e) => onChange('invoice_number', e.target.value)} />
              </div>
              <div>
                <label className="label">Project area / section</label>
                <input className="input" value={form.project_area}
                  onChange={(e) => onChange('project_area', e.target.value)}
                  placeholder="e.g. Ground Floor, Kitchen, Terrace" />
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={form.verified}
                    onChange={(e) => onChange('verified', e.target.checked)} />
                  Mark as verified
                </label>
              </div>
            </div>
            <div>
              <label className="label">Work description</label>
              <input className="input" value={form.work_description}
                onChange={(e) => onChange('work_description', e.target.value)} />
            </div>
            <div>
              <label className="label">Comments / notes</label>
              <textarea rows={3} className="textarea" value={form.comments}
                onChange={(e) => onChange('comments', e.target.value)} />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-body space-y-4">
            <div>
              <label className="label">Bill / receipt attachment</label>
              {attachment && (
                <a href={attachment} target="_blank" rel="noreferrer"
                  className="mb-2 block truncate text-xs text-brand-600 hover:underline">
                  View current attachment
                </a>
              )}
              <input type="file" accept="image/*,application/pdf"
                onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
                className="block w-full text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-600 file:px-3 file:py-1.5 file:text-white" />
              {attachmentFile && <p className="mt-1 text-[11px] text-slate-500">Will be uploaded on save.</p>}
            </div>
            <button type="submit" className="btn-primary w-full" disabled={saving}>
              {saving ? 'Saving…' : isNew ? 'Create expense' : 'Save changes'}
            </button>
            <Link to="/expenses" className="btn-secondary w-full text-center">Cancel</Link>
          </div>
        </div>
      </form>
    </div>
  );
}
