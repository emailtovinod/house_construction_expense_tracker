import { useState, useEffect, useRef } from 'react';
import { POOL_ORDER, POOL_META, generateRecommendations } from '../utils/calculations';

const REC = {
  danger:  { bg: '#fff0f0', border: '#E24B4A', icon: '⚠', color: '#991b1b' },
  warning: { bg: '#fffbeb', border: '#EF9F27', icon: '●', color: '#854F0B' },
  info:    { bg: '#eff6ff', border: '#185FA5', icon: '→', color: '#1e3a5f' },
  success: { bg: '#f0fdf4', border: '#1D9E75', icon: '✓', color: '#0F6E56' },
};

function CapBar({ r, s }) {
  if (!r) return null;
  const cpu = r.totalNodeCPUm, mem = r.totalNodeMemMiB;
  const mkBar = (segs, total) => total <= 0 ? null : (
    <div className="cap-bar">
      {segs.map((seg, i) => seg.val > 0 && (
        <div key={i} className="cap-seg"
          title={`${seg.label}: ${seg.val}`}
          style={{ flex: seg.val / total, background: seg.color }} />
      ))}
    </div>
  );
  const cpuSegs = [
    { label: 'kube-reserved',   val: s.kubeResCPUm,          color: '#E24B4A' },
    { label: 'system-reserved', val: s.sysResCPUm,           color: '#EF9F27' },
    { label: 'DaemonSets',      val: r.dsTotalCPUm,          color: '#7F77DD' },
    { label: 'allocatable',     val: Math.max(r.allocCPUm,0),color: '#1D9E75' },
  ];
  const memSegs = [
    { label: 'kube-reserved',   val: s.kubeResMemMiB,           color: '#E24B4A' },
    { label: 'system-reserved', val: s.sysResMemMiB,            color: '#EF9F27' },
    { label: 'eviction',        val: s.evictMemMiB,             color: '#BA7517' },
    { label: 'DaemonSets',      val: r.dsTotalMemMiB,           color: '#7F77DD' },
    { label: 'allocatable',     val: Math.max(r.allocMemMiB,0), color: '#1D9E75' },
  ];
  const legend = [
    { color: '#E24B4A', l: 'kube-reserved' },
    { color: '#EF9F27', l: 'system+eviction' },
    { color: '#7F77DD', l: 'DaemonSets' },
    { color: '#1D9E75', l: 'allocatable' },
  ];
  return (
    <div className="cap-section">
      <div className="cap-title">Active pool — node capacity breakdown</div>
      <div className="cap-row">
        <div className="cap-bar-label">
          <span>CPU ({s.nodeVCPU} vCPU)</span>
          <span style={{ color: '#1D9E75', fontFamily: 'monospace' }}>{Math.max(r.allocCPUm,0)}m alloc</span>
        </div>
        {mkBar(cpuSegs, cpu)}
      </div>
      <div className="cap-row">
        <div className="cap-bar-label">
          <span>Memory ({s.nodeRamGiB} GiB)</span>
          <span style={{ color: '#1D9E75', fontFamily: 'monospace' }}>{(Math.max(r.allocMemMiB,0)/1024).toFixed(1)} GiB alloc</span>
        </div>
        {mkBar(memSegs, mem)}
      </div>
      <div className="cap-legend">
        {legend.map(l => (
          <div key={l.l} className="cap-legend-item">
            <div className="cap-legend-dot" style={{ background: l.color }} />
            <span>{l.l}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function PoolRow({ id, pool, result, active }) {
  const meta = POOL_META[id];
  if (!pool.enabled) return (
    <div className="pool-row-item disabled">
      <div className="pool-row-dot" style={{ background: '#d1d5db' }} />
      <span className="pool-row-name" style={{ color: '#9ca3af' }}>{meta.label}</span>
      <span className="pool-row-off">disabled</span>
    </div>
  );
  const hasResult = !!result;
  const hasMultipleNodePools = hasResult && result.hasMultipleNodePools;
  const exceedsNode = hasResult && result.isPodExceedsNode;
  return (
    <>
      <div className={`pool-row-item${active ? ' active-pool-row' : ''}`} style={active ? { borderLeft: `3px solid ${meta.color}` } : {}}>
        <div className="pool-row-dot" style={{ background: meta.color }} />
        <div className="pool-row-info">
          <span className="pool-row-name">{meta.label}</span>
          <span className="pool-row-scale" style={{ color: meta.color }}>{meta.scaleType}{hasMultipleNodePools ? ` · ${result.nodePoolBreakdown.length} node pools` : ''}</span>
        </div>
        <div className="pool-row-nums">
          <span className="pool-num" title={exceedsNode ? 'Pod exceeds node capacity' : 'Required nodes'} style={exceedsNode ? { color: '#991b1b' } : {}}>{hasResult ? (exceedsNode ? '⚠' : result.finalNodes) : '—'}<span className="pool-num-unit">{exceedsNode ? '' : 'n'}</span></span>
          <span className="pool-num" title="vCPU total">{hasResult ? (exceedsNode ? '⚠' : result.totalClusterVCPU) : '—'}<span className="pool-num-unit">{exceedsNode ? '' : 'c'}</span></span>
          <span className="pool-num" title="Memory GiB">{hasResult ? (exceedsNode ? '⚠' : result.totalClusterMemGiB) : '—'}<span className="pool-num-unit">{exceedsNode ? '' : 'G'}</span></span>
        </div>
      </div>
      {hasMultipleNodePools && result.nodePoolBreakdown.map((group, gi) => (
        <div key={gi} className="pool-row-item pool-row-subgroup" style={{ borderLeftColor: meta.color + '80' }}>
          <div className="pool-row-dot" style={{ background: meta.color + '60', width: 5, height: 5, marginLeft: 8 }} />
          <div className="pool-row-info">
            <span className="pool-row-name" style={{ fontSize: 10, color: 'var(--c-muted)' }}>
              └ {group.hardware.label.replace(/ +— +/, ' ')}
            </span>
          </div>
          <div className="pool-row-nums">
            <span className="pool-num" style={{ fontSize: 10, ...(group.isPodExceedsNode ? { color: '#991b1b' } : {}) }}>{group.isPodExceedsNode ? '⚠' : group.finalNodes}<span className="pool-num-unit">{group.isPodExceedsNode ? '' : 'n'}</span></span>
            <span className="pool-num" style={{ fontSize: 10 }}>{group.isPodExceedsNode ? '⚠' : group.totalClusterVCPU}<span className="pool-num-unit">{group.isPodExceedsNode ? '' : 'c'}</span></span>
            <span className="pool-num" style={{ fontSize: 10 }}>{group.isPodExceedsNode ? '⚠' : group.totalClusterMemGiB}<span className="pool-num-unit">{group.isPodExceedsNode ? '' : 'G'}</span></span>
          </div>
        </div>
      ))}
    </>
  );
}

export default function SummaryPanel({ activePool, pools, poolResults, clusterAgg, cp, onDownloadPDF, loading }) {
  const activeR = poolResults[activePool];
  const activeS = pools[activePool];
  const qosColors = { Guaranteed: '#0F6E56', Burstable: '#854F0B', BestEffort: '#991b1b' };
  const hasAnyResults = Object.keys(poolResults).length > 0;
  const anyPodExceedsNode = Object.values(poolResults).some(r => r.isPodExceedsNode);

  // Flash animation when a new calculation completes
  const prevResultsRef = useRef(poolResults);
  const [flashing, setFlashing] = useState(false);
  useEffect(() => {
    const prevKeys = Object.keys(prevResultsRef.current);
    const currKeys = Object.keys(poolResults);
    const hasNewCalc = currKeys.some(k => !prevResultsRef.current[k]);
    prevResultsRef.current = poolResults;
    if (hasNewCalc || currKeys.length > prevKeys.length) {
      setFlashing(true);
      const t = setTimeout(() => setFlashing(false), 800);
      return () => clearTimeout(t);
    }
  }, [poolResults]);

  // All recommendations across enabled pools that have been calculated
  const allRecs = [];
  POOL_ORDER.forEach(id => {
    if (!pools[id].enabled) return;
    const r = poolResults[id];
    if (!r) return;
    generateRecommendations(id, pools[id], r)
      .filter(r => r.type !== 'success')
      .forEach(r => allRecs.push(r));
  });

  return (
    <aside className={`summary-panel${flashing ? ' summary-flash' : ''}`}>
      <div className="summary-header">
        <span className="summary-title">Cluster summary</span>
        <span className="summary-reactive">Updates on Calculate</span>
      </div>

      {/* Grand total metrics */}
      <div className="metrics-grid">
        <div className="metric-card">
          <div className="metric-label">Total nodes</div>
          <div className="metric-value large" style={{ color: '#185FA5' }}>{hasAnyResults ? clusterAgg.grandTotalNodes : '—'}{anyPodExceedsNode && <span style={{ color: '#991b1b', fontSize: 14, marginLeft: 4 }}>⚠</span>}</div>
          <div className="metric-unit">{hasAnyResults ? (anyPodExceedsNode ? 'some pools excluded — pod exceeds node' : `${clusterAgg.workerNodes} worker + ${clusterAgg.cpNodes} CP`) : '\u00a0'}</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Total vCPU</div>
          <div className="metric-value large">{hasAnyResults ? clusterAgg.grandTotalVCPU : '—'}</div>
          <div className="metric-unit">{hasAnyResults ? `${clusterAgg.workerVCPU}W + ${clusterAgg.cpVCPU}CP` : '\u00a0'}</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Total memory</div>
          <div className="metric-value">{hasAnyResults ? clusterAgg.grandTotalMemGiB : '—'}</div>
          <div className="metric-unit">{hasAnyResults ? 'GiB cluster-wide' : '\u00a0'}</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Total pods</div>
          <div className="metric-value" style={{ color: '#0F6E56' }}>{hasAnyResults ? clusterAgg.totalPods : '—'}</div>
          <div className="metric-unit">{hasAnyResults ? 'across all pools' : '\u00a0'}</div>
        </div>
      </div>

      {/* Pool breakdown table */}
      <div className="pool-breakdown">
        <div className="breakdown-title">Pool breakdown</div>
        <div className="pool-breakdown-header">
          <span style={{ flex: 1 }}>Pool</span>
          <span className="pool-num-hdr">Nodes</span>
          <span className="pool-num-hdr">vCPU</span>
          <span className="pool-num-hdr">GiB</span>
        </div>
        {POOL_ORDER.map(id => (
          <PoolRow key={id} id={id} pool={pools[id]}
            result={poolResults[id]} active={id === activePool} />
        ))}
        <div className="pool-row-item cp-row">
          <div className="pool-row-dot" style={{ background: '#185FA5' }} />
          <div className="pool-row-info">
            <span className="pool-row-name">control-plane</span>
            <span className="pool-row-scale" style={{ color: '#185FA5' }}>Fixed</span>
          </div>
          <div className="pool-row-nums">
            <span className="pool-num">{hasAnyResults ? cp.replicas : '—'}<span className="pool-num-unit">n</span></span>
            <span className="pool-num">{hasAnyResults ? cp.replicas * cp.vcpu : '—'}<span className="pool-num-unit">c</span></span>
            <span className="pool-num">{hasAnyResults ? cp.replicas * cp.ramGiB : '—'}<span className="pool-num-unit">G</span></span>
          </div>
        </div>
        <div className="pool-totals-row">
          <span style={{ flex: 1, fontSize: 11, fontWeight: 700 }}>CLUSTER TOTAL</span>
          <span className="pool-num pool-total">{hasAnyResults ? clusterAgg.grandTotalNodes : '—'}<span className="pool-num-unit">n</span></span>
          <span className="pool-num pool-total">{hasAnyResults ? clusterAgg.grandTotalVCPU : '—'}<span className="pool-num-unit">c</span></span>
          <span className="pool-num pool-total">{hasAnyResults ? clusterAgg.grandTotalMemGiB : '—'}<span className="pool-num-unit">G</span></span>
        </div>
      </div>

      {/* Active pool node capacity bar — only shown after calculation */}
      <CapBar r={activeR} s={activeS} />

      {/* Active pool breakdown */}
      {activeR ? (
        <div className="breakdown-section">
          <div className="breakdown-title">Active pool — reservation breakdown</div>
          <table className="breakdown-table">
            <tbody>
              {[
                ['kube-reserved CPU',   `${activeS.kubeResCPUm}m`],
                ['system-reserved CPU', `${activeS.sysResCPUm}m`],
                ['DaemonSet total CPU', `${activeR.dsTotalCPUm}m`],
                ['Allocatable CPU',     `${Math.max(activeR.allocCPUm,0)}m`, '#0F6E56'],
                [null],
                ['kube-reserved mem',   `${activeS.kubeResMemMiB} MiB`],
                ['system-reserved mem', `${activeS.sysResMemMiB} MiB`],
                ['eviction threshold',  `${activeS.evictMemMiB} MiB`],
                ['DaemonSet total mem', `${activeR.dsTotalMemMiB} MiB`],
                ['Allocatable memory',  `${(Math.max(activeR.allocMemMiB,0)/1024).toFixed(1)} GiB`, '#0F6E56'],
              ].map((row, i) => row[0] === null ? (
                <tr key={i}><td colSpan={2}><div style={{ height: 6 }} /></td></tr>
              ) : (
                <tr key={i}>
                  <td className="bd-key">{row[0]}</td>
                  <td className="bd-val" style={{ color: row[2] || 'inherit' }}>{row[1]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="breakdown-section">
          <div className="breakdown-title">Active pool — reservation breakdown</div>
          <div style={{ fontSize: 12, color: 'var(--c-hint)', padding: '10px 0', textAlign: 'center' }}>
            Click "Calculate Number of Nodes required in the Pool" to see results
          </div>
        </div>
      )}

      {/* Active pool metrics */}
      {activeR ? (
        <div className="agg-section">
          <div className="breakdown-title">Active pool — per-node metrics</div>
          {activeR.isPodExceedsNode ? (
            <div style={{ padding: '10px 0' }}>
              <div style={{ fontSize: 12, color: '#991b1b', fontWeight: 700, marginBottom: 6 }}>
                ⚠ Pod exceeds node capacity
              </div>
              <div style={{ fontSize: 12, color: '#991b1b', marginBottom: 4 }}>
                Pod &quot;{activeR.exceedingProfileName}&quot; cannot be scheduled on the current node hardware.
              </div>
              <div style={{ fontSize: 12, color: '#991b1b' }}>
                Minimum node required: <strong>{activeR.exceedingGroupMinRequiredNodeVCPU} vCPU</strong> / <strong>{activeR.exceedingGroupMinRequiredNodeRamGiB} GiB RAM</strong>
              </div>
            </div>
          ) : (
            <div className="agg-grid">
              {[
                ['Binding constraint', activeR.bindingConstraint, activeR.bindingConstraint === 'CPU' ? 'CPU-bound' : 'Memory-bound'],
                ['Required nodes', activeR.finalNodes, `N+${activeR.failureTolerance ?? 1} + surge`],
                ['Pod CPU total', `${activeR.podAggrCPUm}m`, 'requested'],
                ['Pod mem total', `${activeR.podAggrMemGiB} GiB`, 'requested'],
              ].map(([l, v, u]) => (
                <div key={l} className="agg-cell">
                  <div className="agg-label">{l}</div>
                  <div className="agg-val">{v} <span className="agg-unit">{u}</span></div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* QoS */}
      {activeR && (
        <div className="qos-badge-wrap">
          <span className="qos-label">Active pool QoS:</span>
          <span className="qos-badge" style={{
            background: (qosColors[activeR.qos] || '#555') + '20',
            color: qosColors[activeR.qos] || '#555',
            border: `1px solid ${(qosColors[activeR.qos] || '#555')}40`,
          }}>{activeR.qos}</span>
        </div>
      )}

      {/* Cross-pool recommendations */}
      {allRecs.length > 0 && (
        <div className="recs-section">
          <div className="breakdown-title">Cluster-wide recommendations ({allRecs.length})</div>
          {allRecs.slice(0, 5).map((rec, i) => {
            const st = REC[rec.type];
            return (
              <div key={i} className="rec-item" style={{ background: st.bg, borderLeft: `3px solid ${st.border}` }}>
                <span className="rec-icon" style={{ color: st.color }}>{st.icon}</span>
                <span className="rec-text" style={{ color: st.color }}>{rec.text}</span>
              </div>
            );
          })}
          {allRecs.length > 5 && (
            <div style={{ fontSize: 11, color: '#9ca3af', textAlign: 'center', padding: '4px 0' }}>
              +{allRecs.length - 5} more recommendations in PDF report
            </div>
          )}
        </div>
      )}
      {allRecs.length === 0 && Object.keys(poolResults).length > 0 && (
        <div className="recs-section">
          <div className="rec-item" style={{ background: '#f0fdf4', borderLeft: '3px solid #1D9E75' }}>
            <span className="rec-icon" style={{ color: '#0F6E56' }}>✓</span>
            <span className="rec-text" style={{ color: '#0F6E56' }}>All pool configurations are within industry-recommended parameters.</span>
          </div>
        </div>
      )}

      {/* Download */}
      <button className={`download-btn${loading ? ' loading' : ''}`} onClick={onDownloadPDF} disabled={loading}>
        {loading ? 'Generating PDF...' : '⬇  Download sizing report (PDF)'}
      </button>
    </aside>
  );
}
