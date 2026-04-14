import { useState, useEffect, useCallback } from 'react';
import {
  calcKubeReservedMemMiB, calcKubeReservedCPUm,
  calculate, aggregateCluster, poolDefaults, cpSuggested,
  podProfileDefault, POOL_ORDER, VM_PROFILES, NODE_TYPE_PROFILES,
  WORKLOAD_PRESETS,
} from '../utils/calculations';

function initPools() {
  const pools = {};
  POOL_ORDER.forEach(id => { pools[id] = poolDefaults(id); });
  return pools;
}

const CP_DEFAULTS = {
  replicas: 3, vcpu: 8, ramGiB: 16,
  etcdDiskGiB: 100, etcdSeparate: true,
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

  // Incremented on reset to force PoolConfig to remount (clears uncontrolled inputs)
  const [resetKey, setResetKey] = useState(0);

  // Track which pool fields have been manually edited (to prevent formula re-override)
  const [kubeEdited, setKubeEdited] = useState({}); // { poolId: { cpu: bool, mem: bool } }

  // On-demand calculated results — only populated after user clicks "Calculate"
  const [calculatedResults, setCalculatedResults] = useState({});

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

  // Apply a Node Type preset — sets VM profile and hardware defaults
  const applyNodeType = useCallback((poolId, nodeTypeId) => {
    const profile = NODE_TYPE_PROFILES.find(p => p.id === nodeTypeId);
    if (!profile) return;
    setPools(prev => ({
      ...prev,
      [poolId]: {
        ...prev[poolId],
        vmProfileIdx: profile.vmProfileIdx,
        nodeVCPU: profile.nodeVCPU,
        nodeRamGiB: profile.nodeRamGiB,
        ...(profile.rootDiskGiB !== undefined ? { rootDiskGiB: profile.rootDiskGiB } : {}),
      },
    }));
    setKubeEdited(prev => ({ ...prev, [poolId]: { cpu: false, mem: false } }));
  }, []);

  const resetPool = useCallback((poolId) => {
    setPools(prev => ({ ...prev, [poolId]: poolDefaults(poolId) }));
    setKubeEdited(prev => ({ ...prev, [poolId]: { cpu: false, mem: false } }));
    setCalculatedResults(prev => { const next = { ...prev }; delete next[poolId]; return next; });
    setResetKey(k => k + 1);
  }, []);

  const resetAll = useCallback(() => {
    setPools(initPools());
    setCp(CP_DEFAULTS);
    setClusterMeta(CLUSTER_DEFAULTS);
    setKubeEdited({});
    setCalculatedResults({});
    setActivePool('general');
    setResetKey(k => k + 1);
  }, []);

  // ── Pod profile management ──────────────────────────────────────────────────
  const addPodProfile = useCallback((poolId) => {
    setPools(prev => {
      const profiles = prev[poolId].podProfiles || [];
      const newProfile = podProfileDefault(`Profile ${profiles.length + 1}`);
      return { ...prev, [poolId]: { ...prev[poolId], podProfiles: [...profiles, newProfile] } };
    });
    // Clear calculated result so user must re-calculate
    setCalculatedResults(prev => { const next = { ...prev }; delete next[poolId]; return next; });
  }, []);

  const removePodProfile = useCallback((poolId, profileIndex) => {
    setPools(prev => {
      const profiles = prev[poolId].podProfiles || [];
      if (profiles.length <= 1) return prev;
      const newProfiles = profiles.filter((_, i) => i !== profileIndex);
      return { ...prev, [poolId]: { ...prev[poolId], podProfiles: newProfiles } };
    });
    // Clear calculated result so user must re-calculate
    setCalculatedResults(prev => { const next = { ...prev }; delete next[poolId]; return next; });
  }, []);

  const updatePodProfile = useCallback((poolId, profileIndex, key, val) => {
    setPools(prev => {
      const profiles = [...(prev[poolId].podProfiles || [])];
      if (key === 'name' || key === 'cpuUnit' || key === 'memUnit') {
        profiles[profileIndex] = { ...profiles[profileIndex], [key]: val };
      } else if (key === 'nodeProfileIdx') {
        // null/'' = inherit from pool
        // 'recommended' / 'custom' = special string sources
        // number = VM_PROFILES index
        let normalized;
        if (val === null || val === '') normalized = null;
        else if (val === 'recommended' || val === 'custom') normalized = val;
        else normalized = parseInt(val, 10);
        profiles[profileIndex] = { ...profiles[profileIndex], nodeProfileIdx: normalized };
      } else if (key === 'customVCPU' || key === 'customRAM') {
        // Custom hardware — allow empty string to persist
        if (val !== '' && isNaN(parseFloat(val))) return prev;
        profiles[profileIndex] = { ...profiles[profileIndex], [key]: val === '' ? '' : parseFloat(val) };
      } else {
        // Allow empty string to persist so the field shows blank; only convert for calculations
        if (val !== '' && isNaN(parseFloat(val))) return prev;
        profiles[profileIndex] = { ...profiles[profileIndex], [key]: val === '' ? '' : parseFloat(val) };
      }
      return { ...prev, [poolId]: { ...prev[poolId], podProfiles: profiles } };
    });
    // Clear calculated result so user must re-calculate when hardware changes
    if (key === 'nodeProfileIdx' || key === 'customVCPU' || key === 'customRAM') {
      setCalculatedResults(prev => { const next = { ...prev }; delete next[poolId]; return next; });
    }
  }, []);

  // Reset a single pod profile's numeric fields to empty values (preserves name)
  const resetPodProfile = useCallback((poolId, profileIndex) => {
    setPools(prev => {
      const profiles = [...(prev[poolId].podProfiles || [])];
      profiles[profileIndex] = {
        ...profiles[profileIndex],
        totalPods: '', podCPUm: '', cpuUnit: 'm', podMemReq: '', memUnit: 'MiB', podMemLim: '', podEphGiB: '',
        nodeProfileIdx: null, customVCPU: '', customRAM: '',
      };
      return { ...prev, [poolId]: { ...prev[poolId], podProfiles: profiles } };
    });
    // Clear calculated result so user must re-calculate
    setCalculatedResults(prev => { const next = { ...prev }; delete next[poolId]; return next; });
  }, []);

  // Apply a workload preset to a pod profile — auto-fills CPU, memory, ephemeral, and sets memLim=memReq
  const applyWorkloadPreset = useCallback((poolId, profileIndex, preset) => {
    setPools(prev => {
      const profiles = [...(prev[poolId].podProfiles || [])];
      if (preset.id === 'custom') {
        // Just mark workloadPreset, don't change values
        profiles[profileIndex] = { ...profiles[profileIndex], workloadPreset: 'custom' };
      } else {
        profiles[profileIndex] = {
          ...profiles[profileIndex],
          workloadPreset: preset.id,
          podCPUm: preset.podCPUm,
          cpuUnit: preset.cpuUnit,
          podMemReq: preset.podMemReq,
          memUnit: preset.memUnit || 'MiB',
          podMemLim: preset.podMemLim,  // memory limit = memory request by default
          podEphGiB: preset.podEphGiB,
        };
      }
      return { ...prev, [poolId]: { ...prev[poolId], podProfiles: profiles } };
    });
    // Clear calculated result so user must re-calculate
    setCalculatedResults(prev => { const next = { ...prev }; delete next[poolId]; return next; });
  }, []);

  // On-demand pool calculation — triggered by user clicking the Calculate button
  const calculatePool = useCallback((poolId) => {
    setPools(currentPools => {
      const result = calculate(currentPools[poolId]);
      setCalculatedResults(prev => ({ ...prev, [poolId]: result }));
      return currentPools; // no change to pools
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

  // poolResults only contains results for pools that have been explicitly calculated
  const poolResults = calculatedResults;

  // ── Cluster aggregate — only sums pools with calculated results ─────────────
  const clusterAgg = aggregateCluster(pools, poolResults, cp);

  // ── Suggest control plane size when worker count changes significantly ──────
  const suggestedCp = cpSuggested(clusterAgg.workerNodes);

  // ── Environment change handler — updates CP replicas, HA & topology ─────
  const applyEnvironment = useCallback((env) => {
    const presets = {
      Production:  { replicas: 3, azCount: 1, failureTolerance: 1, surgePct: 25 },
      Staging:     { replicas: 3, azCount: 1, failureTolerance: 0, surgePct: 10 },
      Development: { replicas: 1, azCount: 1, failureTolerance: 0, surgePct: 0  },
      DR:          { replicas: 3, azCount: 1, failureTolerance: 1, surgePct: 0  },
    };
    const p = presets[env] || presets.Production;

    // 1. Update environment metadata
    setClusterMeta(prev => ({ ...prev, environment: env }));

    // 2. Update CP replicas to match environment
    setCp(prev => ({ ...prev, replicas: p.replicas }));

    // 3. Update HA & topology for ALL pools (azCount=1 for all environments by default)
    setPools(prev => {
      const next = {};
      POOL_ORDER.forEach(id => {
        // System pool keeps its own fixed HA (0% fail, 0% surge, minNodes=3)
        // but still gets azCount updated
        if (id === 'system') {
          next[id] = { ...prev[id], azCount: p.azCount };
        } else {
          next[id] = { ...prev[id], azCount: p.azCount, failureTolerance: p.failureTolerance, surgePct: p.surgePct };
        }
      });
      return next;
    });

    // 4. Clear calculated results and force UI refresh
    setCalculatedResults({});
    setResetKey(k => k + 1);
  }, []);

  return {
    clusterMeta, setClusterMeta,
    pools, setPoolField, setPoolNum, togglePool, applyVmProfile, applyNodeType, resetPool, resetAll,
    addPodProfile, removePodProfile, updatePodProfile, resetPodProfile, applyWorkloadPreset,
    calculatePool, applyEnvironment,
    cp, setCpField, setCpNum,
    activePool, setActivePool,
    poolResults, clusterAgg, suggestedCp,
    setKubeEdited, resetKey,
  };
}
