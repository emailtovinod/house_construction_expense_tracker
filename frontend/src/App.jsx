import { useState } from 'react';
import { useCalculator } from './hooks/useCalculator';
import PoolTabs from './components/PoolTabs';
import PoolConfig from './components/PoolConfig';
import ControlPlane from './components/ControlPlane';
import SummaryPanel from './components/SummaryPanel';
import './index.css';

export default function App() {
  const {
    clusterMeta, setClusterMeta,
    pools, setPoolField, setPoolNum, togglePool, applyVmProfile, applyNodeType, resetPool, resetAll,
    addPodProfile, removePodProfile, updatePodProfile, resetPodProfile,
    calculatePool,
    cp, setCpField, setCpNum,
    activePool, setActivePool,
    poolResults, clusterAgg, suggestedCp,
    setKubeEdited,
  } = useCalculator();

  const [cpOpen, setCpOpen] = useState(true);
  const [pdfLoading, setPdfLoading] = useState(false);

  const handleDownloadPDF = async () => {
    setPdfLoading(true);
    try {
      const payload = { state: { clusterMeta, pools, cp }, results: { poolResults, clusterAgg } };
      const res = await fetch('/api/report/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('PDF generation failed');
      const blob = await res.blob();
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href     = url;
      a.download = `k8s-sizing-${clusterMeta.clusterName}-${new Date().toISOString().slice(0,10)}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      alert('PDF generation failed: ' + e.message);
    } finally {
      setPdfLoading(false);
    }
  };

  return (
    <div className="app">

      {/* ── Header ── */}
      <header className="app-header">
        <div className="header-brand">
          <div className="header-logo">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <rect x="1" y="1" width="8" height="8" rx="2" fill="#1D9E75"/>
              <rect x="11" y="1" width="8" height="8" rx="2" fill="#5DCAA5"/>
              <rect x="1" y="11" width="8" height="8" rx="2" fill="#5DCAA5"/>
              <rect x="11" y="11" width="8" height="8" rx="2" fill="#9FE1CB"/>
            </svg>
          </div>
          <div>
            <div className="header-title">Kubernetes Node Sizing Calculator</div>
            <div className="header-sub">Phase 2 · vSphere / VCF · 6 Node Pools · Control Plane</div>
          </div>
        </div>

        <div className="header-meta">
          <div className="meta-field">
            <label>Cluster name</label>
            <input value={clusterMeta.clusterName}
              onChange={e => setClusterMeta(p => ({ ...p, clusterName: e.target.value }))}
              className="meta-input" />
          </div>
          <div className="meta-field">
            <label>Environment</label>
            <select value={clusterMeta.environment}
              onChange={e => setClusterMeta(p => ({ ...p, environment: e.target.value }))}
              className="meta-select">
              {['Production','Staging','Development','DR'].map(e => <option key={e}>{e}</option>)}
            </select>
          </div>
          <div className="meta-field">
            <label>Architect</label>
            <input value={clusterMeta.architect} placeholder="Your name"
              onChange={e => setClusterMeta(p => ({ ...p, architect: e.target.value }))}
              className="meta-input" />
          </div>

          {/* Cluster-wide quick stats in header */}
          <div className="header-stats">
            <div className="hstat"><span className="hstat-val">{clusterAgg.grandTotalNodes}</span><span className="hstat-lbl">nodes</span></div>
            <div className="hstat"><span className="hstat-val">{clusterAgg.grandTotalVCPU}</span><span className="hstat-lbl">vCPU</span></div>
            <div className="hstat"><span className="hstat-val">{clusterAgg.grandTotalMemGiB}</span><span className="hstat-lbl">GiB RAM</span></div>
            <div className="hstat"><span className="hstat-val">{clusterAgg.totalPods}</span><span className="hstat-lbl">pods</span></div>
          </div>

          <button className="reset-btn" onClick={resetAll} title="Reset all pools to defaults">↺ Reset all</button>
        </div>
      </header>

      {/* ── Main Layout ── */}
      <div className="main-layout">

        {/* Left: Pool Tabs + Active Pool Config + Control Plane */}
        <div className="input-col">

          {/* Pool Tabs */}
          <PoolTabs
            pools={pools}
            activePool={activePool}
            onSelect={setActivePool}
            onToggle={togglePool}
            poolResults={poolResults}
          />

          {/* Active Pool Configuration */}
          <PoolConfig
            key={activePool}
            poolId={activePool}
            s={pools[activePool]}
            r={poolResults[activePool]}
            onField={(k, v) => setPoolField(activePool, k, v)}
            onNum={(k, v)   => setPoolNum(activePool, k, v)}
            onVmProfile={(idx) => applyVmProfile(activePool, idx)}
            onNodeType={(id) => applyNodeType(activePool, id)}
            onReset={() => resetPool(activePool)}
            onCalculate={() => calculatePool(activePool)}
            setKubeEdited={setKubeEdited}
            onAddProfile={() => addPodProfile(activePool)}
            onRemoveProfile={(idx) => removePodProfile(activePool, idx)}
            onUpdateProfile={(idx, k, v) => updatePodProfile(activePool, idx, k, v)}
            onResetProfile={(idx) => resetPodProfile(activePool, idx)}
          />

          {/* Control Plane */}
          <ControlPlane
            cp={cp}
            setCpField={setCpField}
            setCpNum={setCpNum}
            open={cpOpen}
            onToggle={() => setCpOpen(p => !p)}
            workerNodes={clusterAgg.workerNodes}
            suggested={suggestedCp}
          />

        </div>

        {/* Right: Sticky Summary Panel */}
        <SummaryPanel
          activePool={activePool}
          pools={pools}
          poolResults={poolResults}
          clusterAgg={clusterAgg}
          cp={cp}
          onDownloadPDF={handleDownloadPDF}
          loading={pdfLoading}
        />

      </div>
    </div>
  );
}
