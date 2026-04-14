import { useState } from 'react';
import { VM_PROFILES, POOL_META, NODE_TYPE_PROFILES, WORKLOAD_PRESETS, generateRecommendations, normalizeCPUToMillicores, normalizeMemoryToMiB, classifyByMemCpuRatio, computeRecommendedHardware } from "../utils/calculations";
import { Field, CpuField, MemoryField, ToggleField, SubSection, SectionCard } from './Field';


export default function PoolConfig({ poolId, s, r, onField, onNum, onVmProfile, onNodeType, onReset, onCalculate, setKubeEdited, onAddProfile, onRemoveProfile, onUpdateProfile, onResetProfile, onApplyWorkloadPreset }) {
  const meta = POOL_META[poolId];
  const [open, setOpen] = useState({ pod: true, node: true, res: false, ha: false });
  const [formulaOpen, setFormulaOpen] = useState(false);
  const tog = key => setOpen(p => ({ ...p, [key]: !p[key] }));

  const recs = generateRecommendations(poolId, s, r || {});
  const profiles = s.podProfiles || [];
  const hasResult = !!r;
  const totalPods = hasResult ? r.totalPods : profiles.reduce((sum, p) => sum + (parseFloat(p.totalPods) || 0), 0);
  const podSectionTag = `Pod-level · ${profiles.length} profile${profiles.length !== 1 ? 's' : ''} · ${totalPods} total pods`;

  /** Compute pool recommendation for a profile based on mem:cpu ratio */
  function getPoolSuggestion(profile) {
    const cpuM = normalizeCPUToMillicores(profile.podCPUm, profile.cpuUnit || 'm');
    const memMiB = normalizeMemoryToMiB(profile.podMemReq, profile.memUnit || 'MiB');
    if (!cpuM || !memMiB) return null;
    return classifyByMemCpuRatio(memMiB, cpuM);
  }

  return (
    <div className="pool-config">

      {/* Pool info bar */}
      <div className="pool-info-bar" style={{ borderColor: meta.color, background: meta.bg + '60' }}>
        <div className="pool-info-left">
          <div className="pool-info-dot" style={{ background: meta.color }} />
          <div>
            <div className="pool-info-name" style={{ color: meta.color }}>{meta.label}</div>
            <div className="pool-info-meta">
              <span>CPU:RAM ratio {meta.cpuRatio}</span>
              <span className="sep">·</span>
              <span>Scale: {meta.scaleType}</span>
              <span className="sep">·</span>
              <span className="taint-chip">Taint: {meta.taint}</span>
            </div>
          </div>
        </div>
        <div className="pool-info-right">
          <div className="pool-kpi">
            <span className="kpi-val" style={{ color: r?.isPodExceedsNode ? '#991b1b' : meta.color }}>{hasResult ? (r.isPodExceedsNode ? '⚠' : r.finalNodes) : '—'}</span>
            <span className="kpi-lbl">nodes</span>
          </div>
          <div className="pool-kpi">
            <span className="kpi-val">{hasResult ? r.podsPerNode : '—'}</span>
            <span className="kpi-lbl">pods/node</span>
          </div>
          <div className="pool-kpi">
            <span className="kpi-val">{hasResult ? `${Math.max(r.allocCPUm, 0)}m` : '—'}</span>
            <span className="kpi-lbl">alloc CPU</span>
          </div>
          <div className="pool-kpi">
            <span className="kpi-val">{hasResult ? (Math.max(r.allocMemMiB, 0) / 1024).toFixed(1) : '—'}</span>
            <span className="kpi-lbl">alloc GiB</span>
          </div>
          <button className="reset-pool-btn" onClick={onReset}>↺ Reset pool</button>
        </div>
      </div>

      {/* Recommendations inline */}
      {hasResult && recs.some(r => r.type !== 'success') && (
        <div className="pool-recs-inline">
          {recs.filter(r => r.type !== 'success').map((rec, i) => {
            const cls = { danger: 'rec-d', warning: 'rec-w', info: 'rec-i' }[rec.type];
            return (
              <div key={i} className={`rec-inline ${cls}`}>
                <span className="rec-inline-icon">{rec.type === 'danger' ? '⚠' : rec.type === 'warning' ? '●' : '→'}</span>
                <span>{rec.text}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Section 1: Pod Workload ── */}
      <SectionCard id={`${poolId}-pod`} title="Pod workload inputs" tag={podSectionTag}
        accent={meta.color} open={open.pod} onToggle={() => tog('pod')}>

        {/* Pod profiles */}
        {profiles.map((profile, idx) => {
          const suggestion = getPoolSuggestion(profile);
          const isCorrectPool = !suggestion || suggestion.pool === poolId || poolId === 'system' || poolId === 'ioIntensive' || poolId === 'batch';

          return (
            <div key={idx} className="pod-profile-card">
              <div className="pod-profile-header">
                <div className="pod-profile-badge" style={{ background: meta.color + '20', color: meta.color }}>
                  Profile {idx + 1}
                </div>
                <input
                  className="pod-profile-name-input"
                  value={profile.name}
                  onChange={e => onUpdateProfile(idx, 'name', e.target.value)}
                  placeholder={`Profile ${idx + 1}`}
                />
                <button
                  className="pod-profile-reset-btn"
                  onClick={() => onResetProfile(idx)}
                  title="Reset this profile to empty values"
                >↺</button>
                {profiles.length > 1 && (
                  <button
                    className="pod-profile-remove-btn"
                    onClick={() => onRemoveProfile(idx)}
                    title="Remove this pod profile"
                  >✕</button>
                )}
              </div>

              {/* Workload Type Preset dropdown */}
              <div className="workload-preset-row">
                <div className="field-label-row">
                  <span className="field-label">Workload type</span>
                  <span className="info-icon" title="Select a workload type to auto-fill CPU, memory, and storage values. You can still override individual values.">?</span>
                </div>
                <select
                  value={profile.workloadPreset || 'custom'}
                  onChange={e => {
                    const preset = WORKLOAD_PRESETS.find(p => p.id === e.target.value);
                    if (preset) onApplyWorkloadPreset(idx, preset);
                  }}
                  className="workload-preset-select"
                  aria-label={`Workload type for profile ${idx + 1}`}
                >
                  {WORKLOAD_PRESETS.map(p => (
                    <option key={p.id} value={p.id}>{p.label}{p.id !== 'custom' ? ` — ${p.desc}` : ''}</option>
                  ))}
                </select>
              </div>

              {/* Node Hardware selection — one per pod profile, enables Node Pool-wise calculation */}
              {(() => {
                const recommended = computeRecommendedHardware(profile);
                const currentIdx = profile.nodeProfileIdx;
                const isRecommended = currentIdx === 'recommended';
                const isCustom = currentIdx === 'custom';
                const selectValue =
                  currentIdx === null || currentIdx === undefined ? '' :
                  currentIdx === 'recommended' ? 'recommended' :
                  currentIdx === 'custom' ? 'custom' :
                  String(currentIdx);
                return (
                  <>
                    <div className="workload-preset-row">
                      <div className="field-label-row">
                        <span className="field-label">Node hardware configuration</span>
                        <span className="info-icon" title="Select the node VM size for this pod profile. Choose Recommended (auto from Mem:CPU ratio), a Pre-defined profile, or Custom (specify your own vCPU/RAM). Profiles sharing the same node hardware are grouped into one Node Pool.">?</span>
                      </div>
                      <select
                        value={selectValue}
                        onChange={e => {
                          const v = e.target.value;
                          onUpdateProfile(idx, 'nodeProfileIdx', v === '' ? null : v);
                        }}
                        className="workload-preset-select"
                        aria-label={`Node hardware for profile ${idx + 1}`}
                      >
                        <option value="">Inherit from pool ({s.nodeVCPU} vCPU / {s.nodeRamGiB} GiB)</option>
                        <optgroup label="Recommended (auto)">
                          <option value="recommended">
                            {recommended
                              ? `Recommended \u2192 ${recommended.vmLabel} (${recommended.category}, Mem:CPU=${recommended.ratio})`
                              : 'Recommended (enter CPU & memory first)'}
                          </option>
                        </optgroup>
                        <optgroup label="Pre-defined VM profiles">
                          {VM_PROFILES.map((p, i) => (
                            p.vcpu !== null && (
                              <option key={i} value={i}>{p.label}</option>
                            )
                          ))}
                        </optgroup>
                        <optgroup label="Custom">
                          <option value="custom">Custom \u2014 specify your own vCPU / RAM</option>
                        </optgroup>
                      </select>
                    </div>

                    {/* Recommended preview banner */}
                    {isRecommended && recommended && (
                      <div className="node-hw-recommended-banner">
                        <span className="node-hw-rec-icon">\u2728</span>
                        <span className="node-hw-rec-text">
                          Auto-recommended: <strong>{recommended.vmLabel}</strong>
                          <span className="node-hw-rec-category" data-cat={recommended.categoryShort}> \u00b7 {recommended.category}</span>
                          <br />
                          <span className="node-hw-rec-reason">
                            Mem:CPU ratio = {recommended.ratio}
                            {recommended.ratio <= 2 && ' (\u2264 2 \u2192 CPU Intensive)'}
                            {recommended.ratio > 2 && recommended.ratio < 8 && ' (2\u20136 \u2192 General Purpose)'}
                            {recommended.ratio >= 8 && ' (\u2265 8 \u2192 Memory Intensive)'}
                          </span>
                        </span>
                      </div>
                    )}
                    {isRecommended && !recommended && (
                      <div className="node-hw-recommended-banner node-hw-recommended-warning">
                        <span className="node-hw-rec-icon">\u26A0</span>
                        <span className="node-hw-rec-text">
                          Enter CPU request and memory request below to compute the recommendation.
                        </span>
                      </div>
                    )}

                    {/* Custom vCPU / RAM inputs */}
                    {isCustom && (
                      <div className="node-hw-custom-row">
                        <Field
                          label="Custom vCPU"
                          desc="User-defined vCPU count for this pod profile's node hardware."
                          value={profile.customVCPU}
                          onChange={v => onUpdateProfile(idx, 'customVCPU', v)}
                          unit="cores"
                        />
                        <Field
                          label="Custom RAM"
                          desc="User-defined RAM size for this pod profile's node hardware."
                          value={profile.customRAM}
                          onChange={v => onUpdateProfile(idx, 'customRAM', v)}
                          unit="GiB"
                        />
                      </div>
                    )}
                  </>
                );
              })()}

              <div className="field-grid-3" style={{ marginTop: 10 }}>
                <Field label="Total pods" desc="Total pods to schedule across all nodes in this pool for this profile." value={profile.totalPods} onChange={v => onUpdateProfile(idx, 'totalPods', v)} unit="pods" />
                <CpuField
                  label="CPU request / pod"
                  desc="CPU request per pod. Enter in millicores (e.g. 250m) or absolute cores (e.g. 0.25). The Kubernetes scheduler uses this to determine which node can accept the pod."
                  value={profile.podCPUm}
                  onChange={v => onUpdateProfile(idx, 'podCPUm', v)}
                  cpuUnit={profile.cpuUnit || 'm'}
                  onUnitChange={u => onUpdateProfile(idx, 'cpuUnit', u)}
                />
                <MemoryField
                  label="Memory request / pod"
                  desc="Memory per pod. Non-compressible — pods are OOM-killed when usage exceeds the limit. Enter in MiB or GiB. Memory limit is auto-set to match (Guaranteed QoS)."
                  value={profile.podMemReq}
                  onChange={v => {
                    onUpdateProfile(idx, 'podMemReq', v);
                    // Auto-set memory limit = memory request for Guaranteed QoS
                    onUpdateProfile(idx, 'podMemLim', v);
                  }}
                  memUnit={profile.memUnit || 'MiB'}
                  onUnitChange={u => onUpdateProfile(idx, 'memUnit', u)}
                />
              </div>
              <div className="field-grid-2" style={{ marginTop: 10 }}>
                <MemoryField
                  label="Memory limit / pod"
                  desc="Hard memory ceiling. Defaults to match memory request (Guaranteed QoS). Increase for Burstable QoS. Equal to request = Guaranteed (evicted last)."
                  value={profile.podMemLim}
                  onChange={v => onUpdateProfile(idx, 'podMemLim', v)}
                  memUnit={profile.memUnit || 'MiB'}
                  onUnitChange={u => onUpdateProfile(idx, 'memUnit', u)}
                />
                <Field label="Ephemeral storage / pod" desc="Log and emptyDir space per pod. Pods exceeding this are evicted immediately with no grace period." value={profile.podEphGiB} onChange={v => onUpdateProfile(idx, 'podEphGiB', v)} unit="GiB" />
              </div>

              {/* Pool recommendation based on Mem:CPU ratio */}
              {suggestion && !r?.isPodExceedsNode && (
                <div className={`pool-suggestion-banner ${isCorrectPool ? 'pool-suggestion-match' : 'pool-suggestion-mismatch'}`}
                     role="status"
                     aria-label={isCorrectPool ? 'Workload matches current pool classification' : 'Workload may be better suited for a different pool'}>
                  <div className="pool-suggestion-icon-wrap">
                    <span className={`pool-suggestion-icon ${isCorrectPool ? 'match' : 'mismatch'}`}>
                      {isCorrectPool ? '✓' : '⚠'}
                    </span>
                  </div>
                  <div className="pool-suggestion-body">
                    <div className="pool-suggestion-headline">
                      {isCorrectPool ? 'Classification Match' : 'Pool Mismatch Detected'}
                    </div>
                    <div className="pool-suggestion-text">
                      Memory-to-CPU ratio = <strong className="pool-suggestion-ratio">{suggestion.ratio}</strong> GiB/vCPU
                      {isCorrectPool
                        ? <> — correctly placed in <strong>{POOL_META[poolId].label}</strong> ({suggestion.label})</>
                        : <> — this workload profile is classified as </>}
                    </div>
                    {!isCorrectPool && (
                      <div className="pool-suggestion-action">
                        <span className="pool-suggestion-arrow" aria-hidden="true">→</span>
                        <span>Recommended pool: </span>
                        <span className="pool-suggestion-pool" style={{ color: POOL_META[suggestion.pool].color }}>
                          {POOL_META[suggestion.pool].label}
                        </span>
                        <span className="pool-suggestion-class-badge" style={{
                          background: POOL_META[suggestion.pool].color + '15',
                          color: POOL_META[suggestion.pool].color,
                          border: `1px solid ${POOL_META[suggestion.pool].color}40`
                        }}>
                          {suggestion.label}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {/* Add Another Pod Profile button */}
        <button className="add-profile-btn" onClick={onAddProfile}>
          <span className="add-profile-icon">+</span>
          Add Another Pod Profile
        </button>

        {/* Max pods / node — pool-level setting */}
        <div className="field-grid-1" style={{ marginTop: 14 }}>
          <Field label="Max pods / node" desc="kubelet hard cap per node. Default: 110. Tune to 250 with /24 pod CIDR. Affects required node count directly." value={s.maxPodsNode} onChange={v => onNum('maxPodsNode', v)} unit="pods" />
        </div>

        {/* Calculate button */}
        <button className="calculate-nodes-btn" onClick={onCalculate}>
          Calculate Number of Nodes required in the Pool
        </button>

        {/* Pod density indicator — only shown after calculation */}
        {hasResult ? (
          <div className="binding-row">
            <span className="binding-label">Binding constraint:</span>
            {r.isPodExceedsNode ? (
              <span className="binding-detail" style={{ color: '#991b1b', fontWeight: 600 }}>
                ⚠ Pod &quot;{r.exceedingProfileName}&quot; exceeds node allocatable capacity —
                minimum node required: <strong>{r.exceedingGroupMinRequiredNodeVCPU} vCPU</strong> / <strong>{r.exceedingGroupMinRequiredNodeRamGiB} GiB RAM</strong>
              </span>
            ) : (
              <>
                <span className={`binding-chip ${r.bindingConstraint?.toLowerCase()}`}>
                  {r.bindingConstraint}
                </span>
                <span className="binding-detail">
                  nodes by CPU: {r.nodes_needed_cpu ?? '—'} · nodes by memory: {r.nodes_needed_memory ?? '—'} · base N: {r.baseNodes}
                </span>
              </>
            )}
          </div>
        ) : (
          <div className="binding-row binding-row-empty">
            <span className="binding-label">Binding constraint:</span>
            <span className="binding-detail" style={{ color: 'var(--c-hint)' }}>Click Calculate to see results</span>
          </div>
        )}

        {/* Node Pool-wise breakdown — shows required worker nodes per node hardware group */}
        {hasResult && r.nodePoolBreakdown && r.nodePoolBreakdown.length > 0 && (
          <div className="node-pool-breakdown" style={{ borderColor: meta.color + '40' }}>
            <div className="node-pool-breakdown-header">
              <div className="node-pool-breakdown-title" style={{ color: r.isPodExceedsNode ? '#991b1b' : meta.color }}>
                {r.isPodExceedsNode ? '⚠ Pod Exceeds Node Capacity — Minimum Node Hardware Required' : 'Required Worker Nodes — Node Pool Breakdown'}
              </div>
              <div className="node-pool-breakdown-subtitle">
                {r.isPodExceedsNode ? (
                  <span style={{ color: '#991b1b' }}>
                    Pod &quot;{r.exceedingProfileName}&quot; cannot be scheduled on the current node hardware.
                    Minimum node size needed: <strong>{r.exceedingGroupMinRequiredNodeVCPU} vCPU</strong> / <strong>{r.exceedingGroupMinRequiredNodeRamGiB} GiB RAM</strong>
                  </span>
                ) : (
                  <>
                    {r.nodePoolBreakdown.length} node pool{r.nodePoolBreakdown.length !== 1 ? 's' : ''} in {meta.label} · Total: <strong style={{ color: meta.color }}>{r.finalNodes} nodes</strong>
                    {' '}(sum of all node pool groups)
                  </>
                )}
              </div>
            </div>
            <div className="node-pool-breakdown-table">
              <div className="np-row np-header">
                <span className="np-cell np-hw">Node Hardware</span>
                <span className="np-cell np-selection">Selection</span>
                <span className="np-cell np-profiles">Profiles</span>
                <span className="np-cell np-pods">Pods</span>
                <span className="np-cell np-nodes">{r.isPodExceedsNode ? 'Min vCPU' : 'Nodes'}</span>
                <span className="np-cell np-resources">{r.isPodExceedsNode ? 'Min RAM' : 'vCPU / RAM'}</span>
              </div>
              {r.nodePoolBreakdown.map((group, gi) => {
                const src = group.hardware.source || 'inherit';
                const srcLabel = {
                  inherit: 'Inherit',
                  recommended: 'Recommended',
                  'recommended-fallback': 'Recommended*',
                  predefined: 'Pre-defined',
                  custom: 'Custom',
                }[src] || src;
                return (
                  <div key={gi} className="np-row" style={{ borderLeftColor: group.isPodExceedsNode ? '#991b1b' : meta.color }}>
                    <span className="np-cell np-hw">
                      <strong>{group.hardware.label}</strong>
                      <span className="np-hw-spec">{group.nodeVCPU} vCPU / {group.nodeRamGiB} GiB</span>
                    </span>
                    <span className="np-cell np-selection">
                      <span className={`np-src-badge np-src-${src.replace('-', '')}`}>{srcLabel}</span>
                      {group.hardware.reason && (
                        <span className="np-selection-reason">{group.hardware.reason}</span>
                      )}
                    </span>
                    <span className="np-cell np-profiles" title={group.profileNames.join(', ')}>
                      {group.profileCount}
                    </span>
                    <span className="np-cell np-pods">{group.totalPods}</span>
                    {group.isPodExceedsNode ? (
                      <>
                        <span className="np-cell np-nodes" style={{ color: '#991b1b' }}>
                          <strong>≥{group.minRequiredNodeVCPU}c</strong>
                        </span>
                        <span className="np-cell np-resources" style={{ color: '#991b1b' }}>
                          ≥{group.minRequiredNodeRamGiB} GiB
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="np-cell np-nodes" style={{ color: meta.color }}>
                          <strong>{group.finalNodes}</strong>
                        </span>
                        <span className="np-cell np-resources">
                          {group.totalClusterVCPU}c · {group.totalClusterMemGiB}G
                        </span>
                      </>
                    )}
                  </div>
                );
              })}
              <div className="np-row np-total" style={{ background: meta.bg + '80', borderLeftColor: r.isPodExceedsNode ? '#991b1b' : meta.color }}>
                <span className="np-cell np-hw"><strong>{r.isPodExceedsNode ? 'MIN REQUIRED' : 'POOL TOTAL'}</strong></span>
                <span className="np-cell np-selection">—</span>
                <span className="np-cell np-profiles">—</span>
                <span className="np-cell np-pods"><strong>{r.totalPods}</strong></span>
                {r.isPodExceedsNode ? (
                  <>
                    <span className="np-cell np-nodes" style={{ color: '#991b1b' }}>
                      <strong>≥{r.exceedingGroupMinRequiredNodeVCPU}c</strong>
                    </span>
                    <span className="np-cell np-resources" style={{ color: '#991b1b' }}>
                      <strong>≥{r.exceedingGroupMinRequiredNodeRamGiB} GiB RAM</strong>
                    </span>
                  </>
                ) : (
                  <>
                    <span className="np-cell np-nodes" style={{ color: meta.color }}>
                      <strong>{r.finalNodes}</strong>
                    </span>
                    <span className="np-cell np-resources">
                      <strong>{r.totalClusterVCPU}c · {r.totalClusterMemGiB}G</strong>
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Selection Logic description — explains the breakup and selection reasoning */}
            <div className="node-pool-selection-logic">
              <div className="selection-logic-title" style={{ color: r.isPodExceedsNode ? '#991b1b' : meta.color }}>
                {r.isPodExceedsNode ? 'Node Hardware Sizing Guidance' : 'Node Pool Selection Logic'}
              </div>
              {r.isPodExceedsNode ? (
                <>
                  <div className="selection-logic-summary">
                    Pod <strong>&quot;{r.exceedingProfileName}&quot;</strong> requests more CPU or memory than the current node&#39;s allocatable capacity.
                    To schedule this pod, the node hardware must be upgraded to at least:
                  </div>
                  <ul className="selection-logic-list">
                    <li>Minimum <strong>{r.exceedingGroupMinRequiredNodeVCPU} vCPU</strong> (pod CPU request + kube-reserved + system-reserved + DaemonSet overhead)</li>
                    <li>Minimum <strong>{r.exceedingGroupMinRequiredNodeRamGiB} GiB RAM</strong> (pod memory request + kube-reserved + system-reserved + eviction threshold + DaemonSet overhead)</li>
                  </ul>
                </>
              ) : (
                <>
                  <div className="selection-logic-summary">
                    This pool has <strong>{r.nodePoolBreakdown.length} node pool{r.nodePoolBreakdown.length !== 1 ? 's' : ''}</strong>,
                    hosting <strong>{r.totalPods}</strong> pods on a total of <strong style={{ color: meta.color }}>{r.finalNodes} worker nodes</strong>.
                    Each node pool is formed by grouping pod profiles that share the same node hardware configuration.
                  </div>
                  <ul className="selection-logic-list">
                    {r.nodePoolBreakdown.map((group, gi) => (
                      <li key={gi}>
                        <strong>Node Pool {gi + 1}</strong> \u2014 <em>{group.hardware.label}</em> ({group.nodeVCPU} vCPU / {group.nodeRamGiB} GiB):
                        {' '}<strong>{group.finalNodes} nodes</strong> serving{' '}
                        {group.profileNames.filter(n => n).length > 0
                          ? <>profile{group.profileNames.length !== 1 ? 's' : ''} <em>{group.profileNames.filter(n => n).join(', ')}</em></>
                          : <>{group.profileCount} profile{group.profileCount !== 1 ? 's' : ''}</>}.
                        {' '}<span className="selection-logic-reason">Selection: {group.hardware.reason || 'Pool default'}.</span>
                      </li>
                    ))}
                  </ul>
                  <div className="selection-logic-formula">
                    <strong>Total worker nodes in {meta.label}</strong> ={' '}
                    {r.nodePoolBreakdown.map((g, i) => (
                      <span key={i}>
                        {i > 0 && ' + '}
                        {g.finalNodes}
                      </span>
                    ))}
                    {' = '}
                    <strong style={{ color: meta.color }}>{r.finalNodes} nodes</strong>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </SectionCard>

      {/* ── Section 2: Node Hardware ── */}
      <SectionCard id={`${poolId}-node`} title="Node hardware configuration" tag="vSphere VM template"
        accent={meta.color} open={open.node} onToggle={() => tog('node')}>

        {/* Node Type dropdown */}
        <div className="field-wrap wide" style={{ marginBottom: 12 }}>
          <div className="field-label-row"><span className="field-label">Node Type</span></div>
          <select
            defaultValue=""
            onChange={e => { if (e.target.value) onNodeType(e.target.value); }}
            className="profile-select">
            <option value="" disabled>Select a node type to apply defaults…</option>
            {NODE_TYPE_PROFILES.map(p => (
              <option key={p.id} value={p.id}>{p.label} — {p.desc}</option>
            ))}
          </select>
          <span className="field-hint">Selecting a node type sets VM size defaults for that workload class. You can still override individual values below.</span>
        </div>

        <div className="field-wrap wide" style={{ marginBottom: 12 }}>
          <div className="field-label-row"><span className="field-label">vSphere VM profile</span></div>
          <select value={s.vmProfileIdx}
            onChange={e => onVmProfile(+e.target.value)}
            className="profile-select">
            {VM_PROFILES.map((p, i) => <option key={i} value={i}>{p.label}</option>)}
          </select>
          <span className="field-hint">Selecting a profile auto-fills vCPU and RAM and resets kube-reserved formula values.</span>
        </div>
        <div className="field-grid-3">
          <Field label="Node vCPU" desc="Total logical CPUs on the VM. Auto-recalculates kube-reserved CPU on change." value={s.nodeVCPU} onChange={v => { onNum('nodeVCPU', v); onVmProfile(0); }} unit="cores" />
          <Field label="Node memory" desc="Total VM RAM. Auto-recalculates kube-reserved memory using GKE tiered formula." value={s.nodeRamGiB} onChange={v => { onNum('nodeRamGiB', v); onVmProfile(0); }} unit="GiB" />
          <Field label="Root disk (VMDK)" desc="OS disk. Hosts kernel, kubelet scratch, container logs, and emptyDir volumes." value={s.rootDiskGiB} onChange={v => onNum('rootDiskGiB', v)} unit="GiB" />
        </div>
        <div className="field-grid-2" style={{ marginTop: 12 }}>
          <ToggleField label="Separate imagefs disk" desc="Mount /var/lib/containerd on a dedicated VMDK on a separate vSphere datastore. Prevents image churn from exhausting the OS root disk. Strongly recommended." value={s.imagefsOk} onChange={v => onField('imagefsOk', v)} />
          <div className="field-wrap">
            <div className="field-label-row"><span className="field-label">Scale type</span></div>
            <span className="field-hint" style={{ marginTop: 6 }}>
              This pool uses <strong>{meta.scaleType}</strong> scaling.
              {meta.scaleType === 'Fixed'  && ' Node count is fixed — no autoscaler. Always 3 nodes (one per AZ).'}
              {meta.scaleType === 'Auto'   && ' Cluster Autoscaler manages node count between min/max bounds.'}
              {meta.scaleType === 'Manual' && ' Stateful pool — scale manually. Avoid autoscaler on stateful workloads.'}
            </span>
          </div>
        </div>
        <div className="field-grid-3" style={{ marginTop: 12 }}>
          <Field label="Min nodes" desc="Minimum node count for this pool. System pool is fixed at 3 (1/AZ). Batch pool can scale to 0." value={s.minNodes} onChange={v => onNum('minNodes', v)} unit="nodes" min={0} />
          <Field label="Max nodes" desc="Maximum node count this pool can scale to. Applied as a ceiling on the autoscaler." value={s.maxNodes} onChange={v => onNum('maxNodes', v)} unit="nodes" min={0} />
          <div className="field-wrap">
            <div className="field-label-row"><span className="field-label">Effective range</span></div>
            <span className="field-hint" style={{ marginTop: 6 }}>
              <strong>{s.minNodes}</strong> — <strong>{s.maxNodes}</strong> nodes. Current calculation: <strong style={{ color: meta.color }}>{hasResult ? `${r.finalNodes} nodes` : '—'}</strong>.
            </span>
          </div>
        </div>
      </SectionCard>

      {/* ── Section 3: Resource Reservations ── */}
      <SectionCard id={`${poolId}-res`} title="Resource reservations" tag="Auto-populated · GKE tiered formula · Editable"
        accent={meta.color} open={open.res} onToggle={() => tog('res')}>

        <SubSection accent="#E24B4A" title="kube-reserved" subtitle="— kubelet · kube-proxy · containerd" />
        <div className="field-grid-3" style={{ marginBottom: 14 }}>
          <Field label="CPU" desc="Auto: 6% of first vCPU + 1% each additional. Enforced via cgroup /kubelet.slice." value={s.kubeResCPUm} onChange={v => { onNum('kubeResCPUm', v); setKubeEdited(p => ({ ...p, [poolId]: { ...p[poolId], cpu: true } })); }} unit="m" />
          <Field label="Memory" desc="Auto: 25% first 4GiB + 20% next 4GiB + 10% next 8GiB + 6% up to 128GiB + 2% above." value={s.kubeResMemMiB} onChange={v => { onNum('kubeResMemMiB', v); setKubeEdited(p => ({ ...p, [poolId]: { ...p[poolId], mem: true } })); }} unit="MiB" />
          <Field label="Ephemeral" desc="kubelet scratch space and container log buffer. Default: 1GiB." value={s.kubeResEphGiB} onChange={v => onNum('kubeResEphGiB', v)} unit="GiB" />
        </div>

        {/* Formula description panel */}
        <div className="formula-panel">
          <p className="formula-why">
            Resource reservations ensure the kubelet, system daemons, and DaemonSets have guaranteed CPU and memory.
            Without them, workload pods could starve critical node processes, leading to node instability.
          </p>
          <button className="formula-toggle-btn" onClick={() => setFormulaOpen(p => !p)}>
            {formulaOpen ? 'Hide formulas ▾' : 'Show formulas ▸'}
          </button>
          {formulaOpen && (
            <div className="formula-box">
              <div className="formula-box-title">How reservations are calculated</div>

              <div className="formula-section-title">kube-reserved CPU formula</div>
              <code className="formula-code">
                {`kube_cpu = 6% × first 1 vCPU + 1% × each additional vCPU\nExample: For ${s.nodeVCPU} vCPU → 60m + (${s.nodeVCPU} - 1) × 10m = ${s.kubeResCPUm}m`}
              </code>

              <div className="formula-section-title" style={{ marginTop: 12 }}>kube-reserved Memory formula (GKE tiered)</div>
              <code className="formula-code">
                {`kube_mem = 25% of first 4 GiB\n         + 20% of next 4 GiB   (4–8 GiB)\n         + 10% of next 8 GiB   (8–16 GiB)\n         + 6%  of next 112 GiB  (16–128 GiB)\n         + 2%  above 128 GiB\nExample: For ${s.nodeRamGiB} GiB → ${s.kubeResMemMiB} MiB`}
              </code>

              <div className="formula-section-title" style={{ marginTop: 12 }}>Allocatable capacity formula</div>
              <code className="formula-code">
                {(() => {
                  const allocCPU = s.nodeVCPU * 1000 - s.kubeResCPUm - s.sysResCPUm - s.dsCount * s.dsAvgCPUm;
                  const allocMem = s.nodeRamGiB * 1024 - s.kubeResMemMiB - s.sysResMemMiB - s.evictMemMiB - s.dsCount * s.dsAvgMemMiB;
                  return `allocatable_cpu = total_node_cpu − kube_reserved_cpu − system_reserved_cpu − daemonset_cpu\n             = ${s.nodeVCPU * 1000}m − ${s.kubeResCPUm}m − ${s.sysResCPUm}m − ${s.dsCount * s.dsAvgCPUm}m\n             = ${allocCPU}m\nallocatable_mem = total_node_mem − kube_reserved_mem − system_reserved_mem − eviction_threshold − daemonset_mem\n             = ${s.nodeRamGiB * 1024} MiB − ${s.kubeResMemMiB} MiB − ${s.sysResMemMiB} MiB − ${s.evictMemMiB} MiB − ${s.dsCount * s.dsAvgMemMiB} MiB\n             = ${allocMem} MiB (${(allocMem / 1024).toFixed(1)} GiB)`;
                })()}
              </code>
            </div>
          )}
        </div>

        <SubSection accent="#EF9F27" title="system-reserved" subtitle="— OS kernel · sshd · journald · systemd" />
        <div className="field-grid-3" style={{ marginBottom: 14 }}>
          <Field label="CPU" desc="OS baseline: Ubuntu 500m, RHEL 600m. Without this, the kernel competes with kubelet for CPU." value={s.sysResCPUm} onChange={v => onNum('sysResCPUm', v)} unit="m" />
          <Field label="Memory" desc="OS baseline: Ubuntu 512MiB, RHEL 768MiB. OOM-killing sshd renders the node unrecoverable remotely." value={s.sysResMemMiB} onChange={v => onNum('sysResMemMiB', v)} unit="MiB" />
          <Field label="Ephemeral" desc="OS log directory, /tmp, and swap space. Default: 1GiB." value={s.sysResEphGiB} onChange={v => onNum('sysResEphGiB', v)} unit="GiB" />
        </div>

        <SubSection accent="#BA7517" title="Eviction thresholds" subtitle="— hard floor before kubelet evicts pods" />
        <div className="field-grid-2" style={{ marginBottom: 14 }}>
          <Field label="Memory floor" desc="Kubelet evicts pods immediately when node available memory falls below this. Excluded from schedulable capacity." value={s.evictMemMiB} onChange={v => onNum('evictMemMiB', v)} unit="MiB" />
          <Field label="Nodefs threshold" desc="Pod eviction triggers when root filesystem free space drops below this %. Also set inode threshold to 5% in kubelet config separately." value={s.evictDiskPct} onChange={v => onNum('evictDiskPct', v)} unit="%" />
        </div>

        <SubSection accent="#7F77DD" title="DaemonSet overhead" subtitle="— one pod per node on every node" />
        <div className="field-grid-3">
          <Field label="DaemonSet count" desc="Total cluster-wide DaemonSets. Typical production: CNI(1) + CSI(1-2) + node-exporter(1) + Fluentbit(1) + Falco(1) = 5-7." value={s.dsCount} onChange={v => onNum('dsCount', v)} unit="sets" />
          <Field label="Avg CPU / DaemonSet" desc="Average CPU request per DaemonSet pod. CNI: 50-200m. node-exporter: 50m. Fluentbit: 100m. Falco: 200-500m." value={s.dsAvgCPUm} onChange={v => onNum('dsAvgCPUm', v)} unit="m" />
          <Field label="Avg memory / DaemonSet" desc="Average memory per DaemonSet pod. Full stack typically totals 500MiB–1.5GiB per node." value={s.dsAvgMemMiB} onChange={v => onNum('dsAvgMemMiB', v)} unit="MiB" />
        </div>
        <div className="ds-summary">
          <span>Total DaemonSet CPU: <strong>{s.dsCount * s.dsAvgCPUm}m</strong></span>
          <span>Total DaemonSet memory: <strong>{s.dsCount * s.dsAvgMemMiB} MiB</strong></span>
          <span>Pod slots consumed: <strong>{s.dsCount}</strong></span>
        </div>
      </SectionCard>

      {/* ── Section 4: HA & Topology ── */}
      <SectionCard id={`${poolId}-ha`} title="HA & topology" tag="vSphere clusters / datacenters"
        accent={meta.color} open={open.ha} onToggle={() => tog('ha')}>
        <div className="field-grid-3">
          <Field label="Availability zones" desc="vSphere clusters/DCs. Node count rounds up to AZ multiple for even distribution. Production minimum: 3." value={s.azCount} onChange={v => onNum('azCount', v)} unit="zones" min={1} />
          <div className="field-wrap">
            <div className="field-label-row">
              <span className="field-label">Failure tolerance</span>
              <span className="info-icon" title="Number of additional nodes beyond base demand for fault tolerance. N = no extra nodes, N+1 = one spare, N+2 = two spares.">?</span>
            </div>
            <select
              value={s.failureTolerance !== undefined ? s.failureTolerance : 1}
              onChange={e => onNum('failureTolerance', e.target.value)}
              className="profile-select"
              aria-label="Failure tolerance"
            >
              <option value={0}>N — No additional nodes</option>
              <option value={1}>N+1 — One additional node for failover</option>
              <option value={2}>N+2 — Two additional nodes for failover</option>
            </select>
            <span className="field-hint">
              Base (N) = max(⌈workload_cpu/alloc_cpu⌉, ⌈workload_mem/alloc_mem⌉). Total = N + {s.failureTolerance !== undefined ? s.failureTolerance : 1}.
            </span>
          </div>
          <Field label="Surge capacity" desc="Rolling upgrade headroom. Allows draining nodes without pod disruption. GKE/EKS default: 25%. Applied as final multiplier." value={s.surgePct} onChange={v => onNum('surgePct', v)} unit="%" min={0} />
        </div>
        {hasResult && (
          <div className="derivation-box" style={{ marginTop: 12 }}>
            <div className="derivation-box-title" style={{ color: meta.color }}>Node count derivation — {meta.label}</div>
            <code style={{ color: meta.color + 'cc' }}>
              base (N) = max(⌈{r.podAggrCPUm}m÷{Math.max(r.allocCPUm,0)}m⌉, ⌈{(r.podAggrMemGiB*1024).toFixed(0)}MiB÷{Math.max(r.allocMemMiB,0)}MiB⌉){'\n'}
              = max({r.nodes_needed_cpu ?? '—'} cpu-nodes, {r.nodes_needed_memory ?? '—'} mem-nodes) = {r.baseNodes} nodes{'\n'}
              + failure tolerance (N+{s.failureTolerance !== undefined ? s.failureTolerance : 1}) + surge ({s.surgePct}%){'\n'}
              = {Math.ceil((r.baseNodes + (s.failureTolerance !== undefined ? s.failureTolerance : 1)) * (1 + s.surgePct/100))} nodes → min({s.minNodes}) applied{'\n'}
              rounded to {s.azCount}-zone multiple → <strong>{r.finalNodes} nodes</strong>
            </code>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
