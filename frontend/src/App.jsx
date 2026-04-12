import { useState, useEffect } from 'react';
import { useCalculator } from './hooks/useCalculator';
import PoolTabs from './components/PoolTabs';
import PoolConfig from './components/PoolConfig';
import ControlPlane from './components/ControlPlane';
import SummaryPanel from './components/SummaryPanel';
import './index.css';

function Toast({ message, type, onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 4000);
    return () => clearTimeout(t);
  }, [onClose]);
  return (
    <div className={`toast toast-${type}`} role="alert">
      <span className="toast-icon">{type === 'success' ? '\u2713' : '\u2717'}</span>
      <span className="toast-msg">{message}</span>
      <button className="toast-close" onClick={onClose}>\u00d7</button>
    </div>
  );
}

export default function App() {
  const {
    clusterMeta, setClusterMeta,
    pools, setPoolField, setPoolNum, togglePool, applyVmProfile, applyNodeType, resetPool, resetAll,
    addPodProfile, removePodProfile, updatePodProfile, resetPodProfile, applyWorkloadPreset,
    calculatePool, applyEnvironment,
    cp, setCpField, setCpNum,
    activePool, setActivePool,
    poolResults, clusterAgg, suggestedCp,
    setKubeEdited, resetKey,
  } = useCalculator();

  const [cpOpen, setCpOpen] = useState(true);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('k8s-planner-theme');
      if (saved) return saved === 'dark';
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
    localStorage.setItem('k8s-planner-theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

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
      setToast({ message: 'PDF report downloaded successfully', type: 'success' });
    } catch (e) {
      setToast({ message: 'PDF generation failed: ' + e.message, type: 'error' });
    } finally {
      setPdfLoading(false);
    }
  };

  const calculatedPoolCount = Object.keys(poolResults).length;
  const enabledPoolCount = Object.values(pools).filter(p => p.enabled).length;
  const hasAnyResults = calculatedPoolCount > 0;

  return (
    <div className="app">

      {/* ── Toast Notifications ── */}
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      {/* ── Skip to main content (accessibility) ── */}
      <a href="#main-content" className="skip-link">Skip to main content</a>

      {/* ── Header ── */}
      <header className="app-header" role="banner">
        <div className="header-brand">
          <div className="header-logo" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <rect x="1" y="1" width="8" height="8" rx="2" fill="#1D9E75"/>
              <rect x="11" y="1" width="8" height="8" rx="2" fill="#5DCAA5"/>
              <rect x="1" y="11" width="8" height="8" rx="2" fill="#5DCAA5"/>
              <rect x="11" y="11" width="8" height="8" rx="2" fill="#9FE1CB"/>
            </svg>
          </div>
          <div>
            <h1 className="header-title">Kubernetes Capacity Planner</h1>
            <div className="header-sub">Enterprise Edition · vSphere / VCF · Multi-Pool Architecture</div>
          </div>
        </div>

        <div className="header-meta">
          <div className="meta-field">
            <label htmlFor="cluster-name">Cluster name</label>
            <input id="cluster-name" value={clusterMeta.clusterName}
              onChange={e => setClusterMeta(p => ({ ...p, clusterName: e.target.value }))}
              className="meta-input" aria-label="Cluster name" />
          </div>
          <div className="meta-field">
            <label htmlFor="environment">Environment</label>
            <select id="environment" value={clusterMeta.environment}
              onChange={e => applyEnvironment(e.target.value)}
              className="meta-select" aria-label="Environment">
              {['Production','Staging','Development','DR'].map(e => <option key={e}>{e}</option>)}
            </select>
          </div>
          <div className="meta-field">
            <label htmlFor="architect">Architect</label>
            <input id="architect" value={clusterMeta.architect} placeholder="Your name"
              onChange={e => setClusterMeta(p => ({ ...p, architect: e.target.value }))}
              className="meta-input" aria-label="Architect name" />
          </div>

          {/* Cluster-wide quick stats in header */}
          <div className="header-stats" role="status" aria-label="Cluster summary statistics">
            <div className="hstat"><span className="hstat-val">{hasAnyResults ? clusterAgg.grandTotalNodes : '—'}</span><span className="hstat-lbl">nodes</span></div>
            <div className="hstat"><span className="hstat-val">{hasAnyResults ? clusterAgg.grandTotalVCPU : '—'}</span><span className="hstat-lbl">vCPU</span></div>
            <div className="hstat"><span className="hstat-val">{hasAnyResults ? clusterAgg.grandTotalMemGiB : '—'}</span><span className="hstat-lbl">GiB RAM</span></div>
            <div className="hstat"><span className="hstat-val">{hasAnyResults ? clusterAgg.totalPods : '—'}</span><span className="hstat-lbl">pods</span></div>
          </div>

          <button className="theme-toggle-btn" onClick={() => setDarkMode(d => !d)}
            title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}>
            {darkMode ? '\u2600' : '\u263E'}
            <span className="theme-toggle-label">{darkMode ? 'Light' : 'Dark'}</span>
          </button>
          <button className="reset-btn" onClick={resetAll} title="Reset all pools to defaults" aria-label="Reset all pools to defaults">↺ Reset all</button>
        </div>
      </header>

      {/* ── Progress Indicator ── */}
      <div className="progress-bar-wrap" role="progressbar"
           aria-valuenow={calculatedPoolCount} aria-valuemin={0} aria-valuemax={enabledPoolCount}
           aria-label={`${calculatedPoolCount} of ${enabledPoolCount} pools calculated`}>
        <div className="progress-bar-track">
          <div className="progress-bar-fill"
               style={{ width: enabledPoolCount > 0 ? `${(calculatedPoolCount / enabledPoolCount) * 100}%` : '0%' }} />
        </div>
        <span className="progress-bar-label">{calculatedPoolCount} of {enabledPoolCount} pools calculated</span>
      </div>

      {/* ── Main Layout ── */}
      <main className="main-layout" id="main-content" role="main">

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
            key={`${activePool}-${resetKey}`}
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
            onApplyWorkloadPreset={(idx, preset) => applyWorkloadPreset(activePool, idx, preset)}
          />

          {/* Control Plane — keyed by resetKey so environment / reset changes force remount */}
          <ControlPlane
            key={`cp-${resetKey}`}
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

      </main>

      {/* ── Footer ── */}
      <footer className="app-footer" role="contentinfo">
        <div className="footer-content">
          <div className="footer-left">
            <span className="footer-brand">Kubernetes Capacity Planner</span>
            <span className="footer-sep">·</span>
            <span className="footer-version">Enterprise Edition v2.0</span>
          </div>
          <div className="footer-right">
            <span className="footer-note">Designed for large-scale enterprise Kubernetes deployments on VMware vSphere / VCF</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
