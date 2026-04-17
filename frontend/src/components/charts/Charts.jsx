import React from 'react';
import { formatCurrency } from '../../utils/format.js';

const PALETTE = [
  '#1d4ed8', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444',
  '#8b5cf6', '#ec4899', '#14b8a6', '#f97316', '#6366f1',
  '#22c55e', '#eab308', '#06b6d4', '#a855f7', '#64748b',
];

export function color(i) { return PALETTE[i % PALETTE.length]; }

export function EmptyChart({ message = 'No data to display yet' }) {
  return (
    <div className="flex h-56 w-full items-center justify-center rounded-lg bg-slate-50 text-sm text-slate-400">
      {message}
    </div>
  );
}

export function BarChart({ data = [], xKey = 'label', yKey = 'value', height = 240, formatter = formatCurrency, maxBars = 12 }) {
  const rows = data.slice(0, maxBars);
  if (!rows.length) return <EmptyChart />;
  const max = Math.max(...rows.map((r) => Number(r[yKey]) || 0), 1);
  return (
    <div className="w-full overflow-x-auto">
      <div className="min-w-full" style={{ height }}>
        <div className="flex h-full items-end gap-2 px-2">
          {rows.map((r, i) => {
            const val = Number(r[yKey]) || 0;
            const h = (val / max) * 100;
            return (
              <div key={i} className="flex min-w-[44px] flex-1 flex-col items-center gap-1">
                <div className="text-[10px] font-medium text-slate-500">{formatter(val)}</div>
                <div
                  className="w-full rounded-t-md transition-all"
                  style={{ height: `${h}%`, background: color(i), minHeight: 4 }}
                  title={`${r[xKey]}: ${formatter(val)}`}
                />
                <div className="line-clamp-2 max-h-8 w-full overflow-hidden truncate text-[11px] text-slate-500" title={r[xKey]}>
                  {r[xKey]}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function LineChart({ data = [], xKey = 'label', yKey = 'value', height = 240, formatter = formatCurrency }) {
  if (!data.length) return <EmptyChart />;
  const w = Math.max(480, data.length * 60);
  const pad = { l: 40, r: 12, t: 16, b: 28 };
  const plotW = w - pad.l - pad.r;
  const plotH = height - pad.t - pad.b;
  const max = Math.max(...data.map((d) => Number(d[yKey]) || 0), 1);
  const step = data.length > 1 ? plotW / (data.length - 1) : 0;
  const points = data.map((d, i) => {
    const x = pad.l + i * step;
    const y = pad.t + plotH - ((Number(d[yKey]) || 0) / max) * plotH;
    return [x, y, d];
  });
  const pathD = points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const areaD = `${pathD} L${points[points.length - 1][0].toFixed(1)} ${pad.t + plotH} L${points[0][0].toFixed(1)} ${pad.t + plotH} Z`;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => ({
    y: pad.t + plotH - f * plotH,
    label: formatter(max * f),
  }));
  return (
    <div className="w-full overflow-x-auto">
      <svg width={w} height={height} role="img">
        {yTicks.map((t, i) => (
          <g key={i}>
            <line x1={pad.l} y1={t.y} x2={w - pad.r} y2={t.y} stroke="#e2e8f0" strokeDasharray="2,3" />
            <text x={8} y={t.y + 4} fontSize="10" fill="#94a3b8">{t.label}</text>
          </g>
        ))}
        <path d={areaD} fill="rgba(29, 78, 216, 0.1)" />
        <path d={pathD} fill="none" stroke="#1d4ed8" strokeWidth="2" strokeLinejoin="round" />
        {points.map(([x, y, d], i) => (
          <g key={i}>
            <circle cx={x} cy={y} r={3.5} fill="#1d4ed8" />
            <title>{`${d[xKey]}: ${formatter(Number(d[yKey]) || 0)}`}</title>
          </g>
        ))}
        {points.map(([x], i) => (
          <text key={`l${i}`} x={x} y={height - 8} fontSize="10" textAnchor="middle" fill="#64748b">
            {data[i][xKey]}
          </text>
        ))}
      </svg>
    </div>
  );
}

export function PieChart({ data = [], labelKey = 'label', valueKey = 'value', size = 220, formatter = formatCurrency }) {
  if (!data.length) return <EmptyChart />;
  const total = data.reduce((sum, d) => sum + (Number(d[valueKey]) || 0), 0) || 1;
  const r = size / 2 - 4;
  const cx = size / 2;
  const cy = size / 2;
  let angle = -Math.PI / 2;
  const slices = data.map((d, i) => {
    const v = Number(d[valueKey]) || 0;
    const a = (v / total) * Math.PI * 2;
    const x1 = cx + r * Math.cos(angle);
    const y1 = cy + r * Math.sin(angle);
    const end = angle + a;
    const x2 = cx + r * Math.cos(end);
    const y2 = cy + r * Math.sin(end);
    const large = a > Math.PI ? 1 : 0;
    const path = `M${cx} ${cy} L${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
    angle = end;
    return { path, color: color(i), label: d[labelKey], value: v, pct: ((v / total) * 100).toFixed(1) };
  });
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <svg width={size} height={size} role="img">
        {slices.map((s, i) => (
          <g key={i}>
            <path d={s.path} fill={s.color} stroke="#fff" strokeWidth="2">
              <title>{`${s.label}: ${formatter(s.value)} (${s.pct}%)`}</title>
            </path>
          </g>
        ))}
        <circle cx={cx} cy={cy} r={r * 0.55} fill="#fff" />
        <text x={cx} y={cy - 4} textAnchor="middle" fontSize="11" fill="#64748b">Total</text>
        <text x={cx} y={cy + 14} textAnchor="middle" fontSize="13" fontWeight="600" fill="#0f172a">
          {formatter(total)}
        </text>
      </svg>
      <ul className="grid w-full grid-cols-1 gap-1 text-sm sm:max-w-xs">
        {slices.map((s, i) => (
          <li key={i} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <span className="inline-block h-3 w-3 rounded" style={{ background: s.color }} />
              <span className="truncate" title={s.label}>{s.label}</span>
            </span>
            <span className="text-slate-500 tabular-nums">{s.pct}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
