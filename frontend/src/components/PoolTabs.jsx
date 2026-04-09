import { POOL_ORDER, POOL_META } from '../utils/calculations';

export default function PoolTabs({ pools, activePool, onSelect, onToggle, poolResults }) {
  const activeMeta = POOL_META[activePool];

  return (
    <div className="pool-tabs-wrap">
      <div className="pool-tabs-header">
        <div className="pool-tabs-label">Node Pools</div>
        <div className="pool-tabs-ratio-legend">
          <span className="ratio-legend-title">Classification:</span>
          <span className="ratio-legend-item" style={{ color: '#A32D2D' }}>Mem:CPU ≤2 → CPU</span>
          <span className="ratio-legend-sep">|</span>
          <span className="ratio-legend-item" style={{ color: '#0F6E56' }}>2–6 → General</span>
          <span className="ratio-legend-sep">|</span>
          <span className="ratio-legend-item" style={{ color: '#534AB7' }}>≥8 → Memory</span>
        </div>
      </div>
      <div className="pool-tabs">
        {POOL_ORDER.map(id => {
          const meta     = POOL_META[id];
          const active   = activePool === id;
          const enabled  = pools[id].enabled;
          const r        = poolResults[id];
          const hasWarn  = r && (r.isOverReserved || r.isLowDensity);
          return (
            <div key={id} className={`pool-tab${active ? ' active' : ''}${!enabled ? ' disabled' : ''}`}
              style={{ '--tab-color': meta.color, '--tab-bg': meta.bg }}>

              {/* Enable/disable toggle dot */}
              <button
                className="pool-tab-dot"
                title={enabled ? `Disable ${meta.label}` : `Enable ${meta.label}`}
                onClick={e => { e.stopPropagation(); onToggle(id); }}
                style={{ background: enabled ? meta.color : '#d1d5db' }}
                aria-label={enabled ? `Disable ${meta.label}` : `Enable ${meta.label}`}
              />

              {/* Tab click area */}
              <button className="pool-tab-btn" onClick={() => onSelect(id)}
                aria-selected={active} role="tab">
                <span className="pool-tab-short">{meta.short}</span>
                <span className="pool-tab-label">{meta.label}</span>
                {enabled && (
                  <div className="pool-tab-stats">
                    <span className="pool-stat">{r ? r.finalNodes : '—'}<span className="pool-stat-unit">n</span></span>
                    <span className="pool-stat-sep">·</span>
                    <span className="pool-stat">{pools[id].totalPods}<span className="pool-stat-unit">p</span></span>
                  </div>
                )}
                {!enabled && <span className="pool-tab-off">off</span>}
                {enabled && hasWarn && <span className="pool-tab-warn">!</span>}
              </button>

              {/* Scale type badge */}
              {enabled && active && (
                <span className="pool-scale-badge" style={{ color: meta.color, background: meta.bg }}>
                  {meta.scaleType}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Active pool description panel */}
      <div className="pool-desc-panel" style={{ borderTopColor: activeMeta.color }}>
        <div className="pool-desc-row">
          <div className="pool-desc-dot" style={{ background: activeMeta.color }} />
          <div className="pool-desc-content">
            <div className="pool-desc-text">{activeMeta.desc}</div>
            <div className="pool-desc-tags">
              <span className="pool-desc-tag" style={{ color: activeMeta.color, borderColor: activeMeta.color + '50', background: activeMeta.bg }}>
                {activeMeta.ratioRule}
              </span>
              <span className="pool-desc-tag" style={{ color: activeMeta.color, borderColor: activeMeta.color + '50', background: activeMeta.bg }}>
                CPU:RAM {activeMeta.cpuRatio}
              </span>
              <span className="pool-desc-tag" style={{ color: activeMeta.color, borderColor: activeMeta.color + '50', background: activeMeta.bg }}>
                {activeMeta.scaleType} scaling
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
