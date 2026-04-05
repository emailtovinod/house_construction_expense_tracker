import { useState, useEffect, useCallback } from 'react';
import {
  calcKubeReservedMemMiB, calcKubeReservedCPUm,
  calculate, aggregateCluster, poolDefaults, cpSuggested,
  podProfileDefault, POOL_ORDER, VM_PROFILES,
} from '../utils/calculations';

function initPools() {
  const pools = {};
  POOL_ORDER.forEach(id => { pools[id] = poolDefaults(id); });
  return pools;
}

const CP_DEFAULTS = {
  replicas: 3, vcpu: 4, ramGiB: 16,
  etcdDiskGiB: 200, etcdSeparate: true,
  rootDiskGiB: 100,
};

const CLUSTER_DEFAULTS = {
  clusterName: 'prod-vsphere-k8s-01',
  environment: 'Production',
  architect: '',
};

export function useCalculator() {
  const [clusterMeta, setClusterMeta] = useState(CLUSTER_DEFAULTS);
  const [pools, setPools]             = useState(initPools);
  const [cp, setCp]                   = useState(CP_DEFAULTS);
  const [activePool, setActivePool]   = useState('general');

  // Track which pool fields have been manually edited (to prevent formula re-override)
  const [kubeEdited, setKubeEdited] = useState({}); // { poolId: { cpu: bool, mem: bool } }

  // ── Pool field setters ──────────────────────────────────────────────────────
  const setPoolField = useCallback((poolId, key, val) => {
    setPools(prev => ({ ...prev, [poolId]: { ...prev[poolId], [key]: val } }));
  }, []);

  const setPoolNum = useCallback((poolId, key, raw) => {
    const n = parseFloat(raw);
    if (!isNaN(n)) setPools(prev => ({ ...prev, [poolId]: { ...prev[poolId], [key]: n } }));
  }, []);

  const togglePool = useCallback((poolId) => {
    setPools(prev => ({
      ...prev,
      [poolId]: { ...prev[poolId], enabled: !prev[poolId].enabled },
    }));
  }, []);

  const applyVmProfile = useCallback((poolId, idx) => {
    const p = VM_PROFILES[idx];
    setPools(prev => ({
      ...prev,
      [poolId]: {
        ...prev[poolId],
        vmProfileIdx: idx,
        ...(p.vcpu !== null ? { nodeVCPU: p.vcpu, nodeRamGiB: p.ramGiB } : {}),
      },
    }));
    if (p.vcpu !== null) {
      setKubeEdited(prev => ({ ...prev, [poolId]: { cpu: false, mem: false } }));
    }
  }, []);

  const resetPool = useCallback((poolId) => {
    setPools(prev => ({ ...prev, [poolId]: poolDefaults(poolId) }));
    setKubeEdited(prev => ({ ...prev, [poolId]: { cpu: false, mem: false } }));
  }, []);

  const resetAll = useCallback(() => {
    setPools(initPools());
    setCp(CP_DEFAULTS);
    setClusterMeta(CLUSTER_DEFAULTS);
    setKubeEdited({});
  }, []);

  // ── Pod profile management ──────────────────────────────────────────────────
  const addPodProfile = useCallback((poolId) => {
    setPools(prev => {
      const profiles = prev[poolId].podProfiles || [];
      const newProfile = podProfileDefault(`Profile ${profiles.length + 1}`);
      return { ...prev, [poolId]: { ...prev[poolId], podProfiles: [...profiles, newProfile] } };
    });
  }, []);

  const removePodProfile = useCallback((poolId, profileIndex) => {
    setPools(prev => {
      const profiles = prev[poolId].podProfiles || [];
      if (profiles.length <= 1) return prev;
      const newProfiles = profiles.filter((_, i) => i !== profileIndex);
      return { ...prev, [poolId]: { ...prev[poolId], podProfiles: newProfiles } };
    });
  }, []);

  const updatePodProfile = useCallback((poolId, profileIndex, key, val) => {
    setPools(prev => {
      const profiles = [...(prev[poolId].podProfiles || [])];
      if (key === 'name') {
        profiles[profileIndex] = { ...profiles[profileIndex], name: val };
      } else {
        const n = parseFloat(val);
        if (isNaN(n)) return prev;
        profiles[profileIndex] = { ...profiles[profileIndex], [key]: n };
      }
      return { ...prev, [poolId]: { ...prev[poolId], podProfiles: profiles } };
    });
  }, []);

  // ── Control plane setters ───────────────────────────────────────────────────
  const setCpField = useCallback((key, val) => setCp(prev => ({ ...prev, [key]: val })), []);
  const setCpNum   = useCallback((key, raw) => {
    const n = parseFloat(raw);
    if (!isNaN(n)) setCp(prev => ({ ...prev, [key]: n }));
  }, []);

  // ── Auto-recalc kube-reserved when node size changes ────────────────────────
  useEffect(() => {
    POOL_ORDER.forEach(id => {
      const edited = kubeEdited[id] || {};
      if (!edited.cpu)
        setPools(prev => ({ ...prev, [id]: { ...prev[id], kubeResCPUm: calcKubeReservedCPUm(prev[id].nodeVCPU) } }));
      if (!edited.mem)
        setPools(prev => ({ ...prev, [id]: { ...prev[id], kubeResMemMiB: calcKubeReservedMemMiB(prev[id].nodeRamGiB) } }));
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    ...POOL_ORDER.map(id => pools[id]?.nodeVCPU),
    ...POOL_ORDER.map(id => pools[id]?.nodeRamGiB),
  ]);

  // ── Compute all pool results ────────────────────────────────────────────────
  const poolResults = {};
  POOL_ORDER.forEach(id => { poolResults[id] = calculate(pools[id]); });

  // ── Cluster aggregate ───────────────────────────────────────────────────────
  const clusterAgg = aggregateCluster(pools, poolResults, cp);

  // ── Suggest control plane size when worker count changes significantly ──────
  const suggestedCp = cpSuggested(clusterAgg.workerNodes);

  return {
    clusterMeta, setClusterMeta,
    pools, setPoolField, setPoolNum, togglePool, applyVmProfile, resetPool, resetAll,
    addPodProfile, removePodProfile, updatePodProfile,
    cp, setCpField, setCpNum,
    activePool, setActivePool,
    poolResults, clusterAgg, suggestedCp,
    setKubeEdited,
  };
}
