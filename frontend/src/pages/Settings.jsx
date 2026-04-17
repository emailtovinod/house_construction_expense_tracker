import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { formatCurrency } from '../utils/format.js';
import PageHeader from '../components/PageHeader.jsx';
import { useToast } from '../components/Toast.jsx';

export default function Settings() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const currency = user?.currency || 'INR';
  const fmt = (v) => formatCurrency(v, currency);
  const [profile, setProfile] = useState({ name: '', currency: 'INR' });
  const [passwords, setPasswords] = useState({ current_password: '', new_password: '' });
  const [defaults, setDefaults] = useState({ categories: [] });
  const [budgets, setBudgets] = useState(null);
  const [totalInput, setTotalInput] = useState('');
  const [catForm, setCatForm] = useState({ category: '', category_budget: '' });
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.defaults().then(setDefaults); }, []);
  useEffect(() => {
    if (user) setProfile({ name: user.name, currency: user.currency || 'INR' });
  }, [user]);
  const loadBudgets = async () => {
    const b = await api.getBudgets();
    setBudgets(b);
    setTotalInput(b.total_budget ? String(b.total_budget) : '');
  };
  useEffect(() => { loadBudgets(); }, []);

  const saveProfile = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { user: u } = await api.updateMe(profile);
      setUser(u);
      toast.push('Profile updated', 'success');
    } catch (err) { toast.push(err.message, 'error'); }
    finally { setBusy(false); }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.changePassword(passwords);
      setPasswords({ current_password: '', new_password: '' });
      toast.push('Password changed', 'success');
    } catch (err) { toast.push(err.message, 'error'); }
    finally { setBusy(false); }
  };

  const saveTotal = async (e) => {
    e.preventDefault();
    try {
      await api.setTotalBudget({ total_budget: parseFloat(totalInput || '0') });
      toast.push('Total budget saved', 'success');
      loadBudgets();
    } catch (err) { toast.push(err.message, 'error'); }
  };

  const saveCategory = async (e) => {
    e.preventDefault();
    try {
      await api.setCategoryBudget({ category: catForm.category, category_budget: parseFloat(catForm.category_budget || '0') });
      setCatForm({ category: '', category_budget: '' });
      loadBudgets();
    } catch (err) { toast.push(err.message, 'error'); }
  };

  const removeCategory = async (c) => {
    try {
      await api.deleteCategoryBudget(c);
      loadBudgets();
    } catch (err) { toast.push(err.message, 'error'); }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Settings" subtitle="Profile, password, currency and budgets." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <form onSubmit={saveProfile} className="card">
          <div className="card-body space-y-3">
            <h3 className="text-sm font-semibold text-slate-700">Profile</h3>
            <div>
              <label className="label">Name</label>
              <input className="input" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
            </div>
            <div>
              <label className="label">Email</label>
              <input className="input" value={user?.email || ''} disabled />
            </div>
            <div>
              <label className="label">Currency</label>
              <select className="select" value={profile.currency} onChange={(e) => setProfile({ ...profile, currency: e.target.value })}>
                {['INR', 'USD', 'EUR', 'GBP', 'AED', 'AUD', 'CAD', 'SGD'].map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>
          </div>
        </form>

        <form onSubmit={changePassword} className="card">
          <div className="card-body space-y-3">
            <h3 className="text-sm font-semibold text-slate-700">Change password</h3>
            <div>
              <label className="label">Current password</label>
              <input type="password" required className="input"
                value={passwords.current_password}
                onChange={(e) => setPasswords({ ...passwords, current_password: e.target.value })} />
            </div>
            <div>
              <label className="label">New password</label>
              <input type="password" required minLength={8} className="input"
                value={passwords.new_password}
                onChange={(e) => setPasswords({ ...passwords, new_password: e.target.value })} />
            </div>
            <button className="btn-primary" disabled={busy}>Update password</button>
          </div>
        </form>
      </div>

      <form onSubmit={saveTotal} className="card">
        <div className="card-body space-y-3">
          <h3 className="text-sm font-semibold text-slate-700">Total project budget</h3>
          <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label className="label">Total budget</label>
              <input type="number" min="0" step="0.01" className="input"
                value={totalInput} onChange={(e) => setTotalInput(e.target.value)} />
            </div>
            <button className="btn-primary">Save total</button>
          </div>
          {budgets?.total_budget > 0 && (
            <div className="rounded-lg bg-slate-50 p-3 text-sm">
              Spent <strong>{fmt(budgets.total_spent)}</strong> of <strong>{fmt(budgets.total_budget)}</strong>
              {' · '}Remaining <strong>{fmt(Math.max(0, budgets.total_remaining))}</strong>
            </div>
          )}
        </div>
      </form>

      <div className="card">
        <div className="card-body space-y-3">
          <h3 className="text-sm font-semibold text-slate-700">Category budgets</h3>
          <form onSubmit={saveCategory} className="grid grid-cols-1 gap-2 sm:grid-cols-[2fr_1fr_auto]">
            <select className="select" value={catForm.category} onChange={(e) => setCatForm({ ...catForm, category: e.target.value })}>
              <option value="">Select category…</option>
              {defaults.categories.map((c) => <option key={c}>{c}</option>)}
            </select>
            <input type="number" min="0" step="0.01" className="input" placeholder="Budget amount"
              value={catForm.category_budget} onChange={(e) => setCatForm({ ...catForm, category_budget: e.target.value })} />
            <button className="btn-primary" disabled={!catForm.category || !catForm.category_budget}>Save</button>
          </form>

          {budgets?.categories?.length > 0 && (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="text-left text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-2 py-2">Category</th>
                    <th className="px-2 py-2 text-right">Budget</th>
                    <th className="px-2 py-2 text-right">Spent</th>
                    <th className="px-2 py-2 text-right">Remaining</th>
                    <th className="px-2 py-2">Progress</th>
                    <th className="px-2 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {budgets.categories.map((c) => {
                    const over = c.spent > c.category_budget;
                    return (
                      <tr key={c.category}>
                        <td className="px-2 py-2">{c.category}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{fmt(c.category_budget)}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{fmt(c.spent)}</td>
                        <td className={`px-2 py-2 text-right tabular-nums ${over ? 'text-rose-600' : ''}`}>
                          {fmt(Math.max(0, c.remaining))}
                        </td>
                        <td className="px-2 py-2">
                          <div className="h-2 w-24 rounded-full bg-slate-100">
                            <div
                              className={`h-2 rounded-full ${over ? 'bg-rose-500' : 'bg-brand-500'}`}
                              style={{ width: `${Math.min(100, c.percent_used).toFixed(1)}%` }}
                            />
                          </div>
                          <span className="ml-2 text-[10px] text-slate-500 tabular-nums">{c.percent_used.toFixed(0)}%</span>
                        </td>
                        <td className="px-2 py-2 text-right">
                          <button onClick={() => removeCategory(c.category)} className="btn-ghost px-2 py-1 text-xs text-rose-600">Remove</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
