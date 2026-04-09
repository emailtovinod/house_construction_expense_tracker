import { POOL_ORDER, POOL_META } from '../utils/calculations';

const POOL_ICONS = {
  system: '\u2699',          // gear
  general: '\u25A0',         // filled square
  cpuIntensive: '\u26A1',    // lightning
  memoryIntensive: '\u2B22', // hexagon
  ioIntensive: '\u26C1',     // disk
  batch: '\u23F1',           // timer
};

export default function PoolTabs({ pools, activePool, onSelect, onToggle, poolResults }) {
  const activeMeta = POOL_META[activePool];

  return (
    <div className="pool-tabs-wrap">
      <div className="pool-tabs-header">
        <div className="pool-tabs-label">Node Pools</div>
        <div className="pool-tabs-ratio-legend">
          <span className="ratio-legend-title">Classification:</span>
          <span className="ratio-legend-chip ratio-chip-cpu">Mem:CPU \u22642 \u2192 CPU</span>
          <span className="ratio-legend-chip ratio-chip-general">2\u20136 \u2192 General</span>
          <span className="ratio-legend-chip ratio-chip-memory">\u22658 \u2192 Memory</span>
        </div>
      </div>

      <div className="pool-tabs" role="tablist" aria-label="Node pool selection">
        {POOL_ORDER.map(id => {
          const meta     = POOL_META[id];
          const active   = activePool === id;
          const enabled  = pools[id].enabled;
          const r        = poolResults[id];
          const hasWarn  = r && (r.isOverReserved || r.isLowDensity);
          const hasCalc  = !!r;

          return (
            <div key={id}
              className={`pool-tab${active ? ' active' : ''}${!enabled ? ' disabled' : ''}${hasCalc ? ' calculated' : ''}`}
              style={{ '--tab-color': meta.color, '--tab-bg': meta.bg, '--tab-color-20': meta.color + '20' }}>

              {/* Enable/disable toggle */}
              <button
                className="pool-tab-toggle"
                title={enabled ? `Disable ${meta.label}` : `Enable ${meta.label}`}
                onClick={e => { e.stopPropagation(); onToggle(id); }}
                aria-label={enabled ? `Disable ${meta.label}` : `Enable ${meta.label}`}
              >
                <span className="pool-tab-toggle-track" style={enabled ? { background: meta.color } : {}}>
                  <span className="pool-tab-toggle-thumb" />
                </span>
              </button>

              {/* Main tab button */}
              <button className="pool-tab-btn" onClick={() => onSelect(id)}
                aria-selected={active} role="tab" tabIndex={active ? 0 : -1}>
                <div className="pool-tab-icon" style={enabled ? { color: meta.color } : {}}>
                  {POOL_ICONS[id]}
                </div>
                <div className="pool-tab-text">
                  <span className="pool-tab-name">{meta.short}</span>
                  <span className="pool-tab-fullname">{meta.label}</span>
                </div>
                {enabled && (
                  <div className="pool-tab-metrics">
                    <span className="pool-tab-metric">
                      <span className="pool-tab-metric-val">{hasCalc ? r.finalNodes : '\u2014'}</span>
                      <span className="pool-tab-metric-lbl">nodes</span>
                    </span>
                    <span className="pool-tab-metric-divider" />
                    <span className="pool-tab-metric">
                      <span className="pool-tab-metric-val">{hasCalc ? r.podsPerNode : '\u2014'}</span>
                      <span className="pool-tab-metric-lbl">pods/n</span>
                    </span>
                  </div>
                )}
                {!enabled && <span className="pool-tab-disabled-badge">Disabled</span>}
              </button>

              {/* Warning indicator */}
              {enabled && hasWarn && (
                <span className="pool-tab-warn-badge" title="Configuration warning">!</span>
              )}

              {/* Scale badge on active */}
              {enabled && active && (
                <span className="pool-tab-scale" style={{ color: meta.color, borderColor: meta.color + '60' }}>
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
          <div className="pool-desc-icon" style={{ background: activeMeta.bg, color: activeMeta.color }}>
            {POOL_ICONS[activePool]}
          </div>
          <div className="pool-desc-content">
            <div className="pool-desc-name" style={{ color: activeMeta.color }}>{activeMeta.label}</div>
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
