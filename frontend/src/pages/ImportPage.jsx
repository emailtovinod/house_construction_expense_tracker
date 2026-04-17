import React, { useEffect, useState } from 'react';
import { api, getToken } from '../api.js';
import { useAuth } from '../auth.jsx';
import { formatCurrency, formatDate } from '../utils/format.js';
import PageHeader from '../components/PageHeader.jsx';
import { useToast } from '../components/Toast.jsx';

const FIELD_LABELS = {
  vendor_name_snapshot: 'Vendor name *',
  category: 'Category *',
  payment_date: 'Payment date *',
  amount: 'Amount *',
  payment_mode: 'Payment mode *',
  comments: 'Comments',
  invoice_number: 'Invoice number',
  work_description: 'Work description',
  project_area: 'Project area',
};

export default function ImportPage() {
  const { user } = useAuth();
  const toast = useToast();
  const fmt = (v) => formatCurrency(v, user?.currency || 'INR');
  const [file, setFile] = useState(null);
  const [upload, setUpload] = useState(null);
  const [mapping, setMapping] = useState({});
  const [preview, setPreview] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(false);

  const refreshHistory = async () => {
    try {
      const { jobs } = await api.importHistory();
      setHistory(jobs);
    } catch {}
  };
  useEffect(() => { refreshHistory(); }, []);

  const onUpload = async (e) => {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api.uploadImport(fd);
      setUpload(res);
      setMapping(res.suggested_mapping || {});
      setPreview(null);
      toast.push(`Parsed ${res.total_rows} rows`, 'success');
    } catch (err) {
      toast.push(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const runPreview = async () => {
    setBusy(true);
    try {
      const res = await api.previewImport({ job_id: upload.job_id, mapping });
      setPreview(res);
    } catch (err) { toast.push(err.message, 'error'); }
    finally { setBusy(false); }
  };

  const confirmImport = async () => {
    setConfirming(true);
    try {
      const skip = (preview.rows || []).filter((r) => r.duplicate || !r.valid).map((r) => r.index);
      const res = await api.confirmImport({ job_id: upload.job_id, mapping, skip_indices: skip });
      toast.push(`Imported ${res.imported} · Skipped ${res.skipped} · Failed ${res.failed}`, 'success');
      setUpload(null); setPreview(null); setMapping({}); setFile(null);
      refreshHistory();
    } catch (err) { toast.push(err.message, 'error'); }
    finally { setConfirming(false); }
  };

  const downloadTemplate = async () => {
    const token = getToken();
    const res = await fetch('/api/imports/template', { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) return toast.push('Failed to download template', 'error');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'expense-import-template.xlsx';
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 500);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Import expenses"
        subtitle="Upload .xlsx, .xls, or .csv files, map columns, validate and import in one flow."
        actions={<button onClick={downloadTemplate} className="btn-secondary">Download sample template</button>}
      />

      {!upload && (
        <form onSubmit={onUpload} className="card">
          <div className="card-body space-y-3">
            <h3 className="text-sm font-semibold text-slate-700">1 · Upload your sheet</h3>
            <input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="block w-full text-sm text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-600 file:px-4 file:py-2 file:text-white" />
            <button type="submit" className="btn-primary" disabled={!file || busy}>
              {busy ? 'Uploading…' : 'Parse file'}
            </button>
            <p className="text-xs text-slate-500">Maximum 20 MB. Only .xlsx, .xls, .csv are supported.</p>
          </div>
        </form>
      )}

      {upload && (
        <div className="card">
          <div className="card-body space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-700">2 · Map columns</h3>
              <span className="text-xs text-slate-500">{upload.file_name} · {upload.total_rows} rows</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(FIELD_LABELS).map(([field, label]) => (
                <div key={field}>
                  <label className="label">{label}</label>
                  <select
                    className="select"
                    value={mapping[field] || ''}
                    onChange={(e) => setMapping((m) => ({ ...m, [field]: e.target.value }))}
                  >
                    <option value="">— ignore —</option>
                    {upload.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                </div>
              ))}
            </div>
            <details className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
              <summary className="cursor-pointer font-medium">Preview first 5 rows</summary>
              <div className="mt-2 overflow-x-auto">
                <table className="min-w-full text-xs">
                  <thead>
                    <tr>{upload.headers.map((h) => <th key={h} className="px-2 py-1 text-left">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {upload.sample_rows.map((row, i) => (
                      <tr key={i} className="odd:bg-white">
                        {upload.headers.map((h) => <td key={h} className="px-2 py-1">{String(row[h] ?? '')}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
            <div className="flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => { setUpload(null); setPreview(null); }}>Cancel</button>
              <button className="btn-primary" onClick={runPreview} disabled={busy}>Validate & preview</button>
            </div>
          </div>
        </div>
      )}

      {preview && (
        <div className="card">
          <div className="card-body space-y-3">
            <h3 className="text-sm font-semibold text-slate-700">3 · Review</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Total rows" value={preview.total} />
              <Stat label="Ready to import" value={preview.valid} accent="green" />
              <Stat label="Duplicates" value={preview.duplicates} accent="amber" />
              <Stat label="With errors" value={preview.invalid} accent="rose" />
            </div>
            <div className="max-h-96 overflow-auto rounded-lg border border-slate-200">
              <table className="min-w-full text-xs">
                <thead className="sticky top-0 bg-slate-100">
                  <tr>
                    <th className="px-2 py-1 text-left">#</th>
                    <th className="px-2 py-1 text-left">Status</th>
                    <th className="px-2 py-1 text-left">Vendor</th>
                    <th className="px-2 py-1 text-left">Category</th>
                    <th className="px-2 py-1 text-left">Date</th>
                    <th className="px-2 py-1 text-right">Amount</th>
                    <th className="px-2 py-1 text-left">Mode</th>
                    <th className="px-2 py-1 text-left">Issues</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((r) => (
                    <tr key={r.index} className={r.valid && !r.duplicate ? '' : 'bg-rose-50/50'}>
                      <td className="px-2 py-1 text-slate-500">{r.index + 1}</td>
                      <td className="px-2 py-1">
                        {!r.valid ? <span className="badge-rose">error</span>
                          : r.duplicate ? <span className="badge-amber">duplicate</span>
                          : <span className="badge-green">ok</span>}
                      </td>
                      <td className="px-2 py-1">{r.row.vendor_name_snapshot || '—'}</td>
                      <td className="px-2 py-1">{r.row.category || '—'}</td>
                      <td className="px-2 py-1">{r.row.payment_date || '—'}</td>
                      <td className="px-2 py-1 text-right">{typeof r.row.amount === 'number' ? fmt(r.row.amount) : '—'}</td>
                      <td className="px-2 py-1">{r.row.payment_mode || '—'}</td>
                      <td className="px-2 py-1 text-rose-600">
                        {r.errors?.join('; ') || r.warnings?.join('; ') || ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-slate-500">Duplicates (same vendor + date + amount) and invalid rows are skipped automatically. Fix and re-upload to import them.</p>
            <div className="flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setPreview(null)}>Back</button>
              <button className="btn-primary" onClick={confirmImport} disabled={confirming || preview.valid === 0}>
                {confirming ? 'Importing…' : `Import ${preview.valid} rows`}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-body">
          <h3 className="mb-3 text-sm font-semibold text-slate-700">Import history</h3>
          {history.length === 0 ? (
            <div className="rounded-lg bg-slate-50 p-6 text-center text-sm text-slate-500">No imports yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="text-left text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-2 py-2">Date</th>
                    <th className="px-2 py-2">File</th>
                    <th className="px-2 py-2">Status</th>
                    <th className="px-2 py-2 text-right">Imported</th>
                    <th className="px-2 py-2 text-right">Skipped</th>
                    <th className="px-2 py-2 text-right">Failed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.map((j) => (
                    <tr key={j.id}>
                      <td className="px-2 py-2 text-slate-600">{formatDate(j.created_at)}</td>
                      <td className="px-2 py-2">{j.file_name}</td>
                      <td className="px-2 py-2"><span className="badge-slate">{j.status}</span></td>
                      <td className="px-2 py-2 text-right tabular-nums">{j.imported_rows}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{j.skipped_rows}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{j.failed_rows}</td>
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

function Stat({ label, value, accent = 'slate' }) {
  const col = {
    green: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
    rose: 'bg-rose-50 text-rose-700',
    slate: 'bg-slate-50 text-slate-700',
  }[accent];
  return (
    <div className={`rounded-xl p-3 ${col}`}>
      <div className="text-xs font-semibold uppercase">{label}</div>
      <div className="mt-1 text-xl font-bold tabular-nums">{value}</div>
    </div>
  );
}
