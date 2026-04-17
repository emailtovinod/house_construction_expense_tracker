import React from 'react';

export default function SummaryCard({ label, value, sub, accent = 'brand' }) {
  const accents = {
    brand: 'from-brand-500/10 to-brand-500/0 text-brand-700',
    green: 'from-emerald-500/10 to-emerald-500/0 text-emerald-700',
    amber: 'from-amber-500/10 to-amber-500/0 text-amber-700',
    rose: 'from-rose-500/10 to-rose-500/0 text-rose-700',
    slate: 'from-slate-500/10 to-slate-500/0 text-slate-700',
  };
  return (
    <div className={`card relative overflow-hidden`}>
      <div className={`absolute inset-0 bg-gradient-to-br opacity-70 ${accents[accent] || accents.brand}`} />
      <div className="card-body relative">
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</div>
        <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{value}</div>
        {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
      </div>
    </div>
  );
}
