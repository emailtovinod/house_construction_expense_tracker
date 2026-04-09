export const VM_PROFILES = [
  { label: 'Custom',                      vcpu: null, ramGiB: null },
  { label: 'Small   —  4 vCPU / 16 GB',  vcpu: 4,   ramGiB: 16  },
  { label: 'Medium  —  8 vCPU / 32 GB',  vcpu: 8,   ramGiB: 32  },
  { label: 'Large   — 16 vCPU / 64 GB',  vcpu: 16,  ramGiB: 64  },
  { label: 'XLarge  — 32 vCPU / 128 GB', vcpu: 32,  ramGiB: 128 },
  { label: 'HiMem   — 16 vCPU / 128 GB', vcpu: 16,  ramGiB: 128 },
  { label: 'Compute — 32 vCPU /  64 GB', vcpu: 32,  ramGiB: 64  },
];

export function calcKubeReservedMemMiB(ramGiB) {
  const mib = ramGiB * 1024;
  let r = Math.min(mib, 4096) * 0.25;
  if (mib > 4096)   r += Math.min(mib - 4096,   4096)   * 0.20;
  if (mib > 8192)   r += Math.min(mib - 8192,   8192)   * 0.10;
  if (mib > 16384)  r += Math.min(mib - 16384, 114688)  * 0.06;
  if (mib > 131072) r += (mib - 131072) * 0.02;
  return Math.round(r);
}

export function calcKubeReservedCPUm(vcpu) {
  let r = Math.min(vcpu, 1) * 60;
  if (vcpu > 1) r += (vcpu - 1) * 10;
  return Math.round(r);
}

export function getQoS(podCPUm, podMemReq, podMemLim) {
  if (!podCPUm && !podMemReq) return 'BestEffort';
  if (podCPUm > 0 && podMemReq > 0 && podMemReq === podMemLim) return 'Guaranteed';
  return 'Burstable';
}

/** Normalize a CPU value to millicores based on its unit */
export function normalizeCPUToMillicores(value, unit) {
  const v = parseFloat(value) || 0;
  return unit === 'cores' ? v * 1000 : v;
}

/** Format a CPU value for display: show both representations */
export function formatCPUDisplay(value, unit) {
  const v = parseFloat(value) || 0;
  if (unit === 'cores') return `${v} cores (${v * 1000}m)`;
  return `${v}m (${(v / 1000).toFixed(3)} cores)`;
}

export function podProfileDefault(name = 'Profile 1') {
  return { name, totalPods: '', podCPUm: '', cpuUnit: 'm', podMemReq: '', podMemLim: '', podEphGiB: '' };
}

// Node type profiles — sets VM size defaults and describes intended workload class
export const NODE_TYPE_PROFILES = [
  {
    id: 'general',
    label: 'General',
    desc: 'Balanced 1:4 CPU:RAM · REST APIs, microservices',
    vmProfileIdx: 2, nodeVCPU: 8, nodeRamGiB: 32,
  },
  {
    id: 'cpu',
    label: 'CPU',
    desc: 'Compute-optimised 1:2 CPU:RAM · ML inference, encoding',
    vmProfileIdx: 6, nodeVCPU: 32, nodeRamGiB: 64,
  },
  {
    id: 'memory',
    label: 'Memory',
    desc: 'Memory-optimised 1:8 CPU:RAM · JVM, Spark, caches',
    vmProfileIdx: 5, nodeVCPU: 16, nodeRamGiB: 128,
  },
  {
    id: 'io',
    label: 'I/O',
    desc: 'Storage-optimised 1:4 + NVMe · databases, Kafka',
    vmProfileIdx: 2, nodeVCPU: 8, nodeRamGiB: 32, rootDiskGiB: 500,
  },
  {
    id: 'batch',
    label: 'Batch',
    desc: 'Batch/job workloads 1:4 · ETL, CI runners',
    vmProfileIdx: 2, nodeVCPU: 8, nodeRamGiB: 32,
  },
];

export const POOL_META = {
  system:          { id: 'system',          label: 'system-pool',           short: 'System',    color: '#185FA5', bg: '#EBF4FF', taint: 'CriticalAddonsOnly=true:NoSchedule',       scaleType: 'Fixed',  cpuRatio: '1:4'      },
  general:         { id: 'general',         label: 'general-pool',          short: 'General',   color: '#0F6E56', bg: '#E1F5EE', taint: 'None — default landing zone',               scaleType: 'Auto',   cpuRatio: '1:4'      },
  cpuIntensive:    { id: 'cpuIntensive',    label: 'cpu-intensive-pool',    short: 'CPU',       color: '#A32D2D', bg: '#FCEBEB', taint: 'workload-type=cpu-intensive:NoSchedule',    scaleType: 'Auto',   cpuRatio: '1:2'      },
  memoryIntensive: { id: 'memoryIntensive', label: 'memory-intensive-pool', short: 'Memory',    color: '#534AB7', bg: '#EEEDFE', taint: 'workload-type=memory-intensive:NoSchedule', scaleType: 'Auto',   cpuRatio: '1:8'      },
  ioIntensive:     { id: 'ioIntensive',     label: 'io-intensive-pool',     short: 'I/O',       color: '#854F0B', bg: '#FAEEDA', taint: 'workload-type=io-intensive:NoSchedule',     scaleType: 'Manual', cpuRatio: '1:4+NVMe' },
  batch:           { id: 'batch',           label: 'batch-pool',            short: 'Batch',     color: '#5F5E5A', bg: '#F1EFE8', taint: 'workload-type=batch:NoSchedule',            scaleType: 'Auto',   cpuRatio: '1:4'      },
};

export const POOL_ORDER = ['system','general','cpuIntensive','memoryIntensive','ioIntensive','batch'];

export function poolDefaults(poolId) {
  const base = {
    enabled: true,
    podProfiles: [podProfileDefault()],
    vmProfileIdx: 2, nodeVCPU: 8, nodeRamGiB: 32, rootDiskGiB: 200,
    imagefsOk: true, maxPodsNode: 110,
    kubeResCPUm: calcKubeReservedCPUm(8),
    kubeResMemMiB: calcKubeReservedMemMiB(32),
    kubeResEphGiB: 1,
    sysResCPUm: 500, sysResMemMiB: 512, sysResEphGiB: 1,
    evictMemMiB: 500, evictDiskPct: 10,
    dsCount: 5, dsAvgCPUm: 100, dsAvgMemMiB: 150,
    azCount: 3, failTolPct: 33, surgePct: 25,
    minNodes: 0, maxNodes: 20,
  };
  const overrides = {
    system: {
      podProfiles: [{ name: 'System pods', totalPods: '', podCPUm: '', cpuUnit: 'm', podMemReq: '', podMemLim: '', podEphGiB: '' }],
      vmProfileIdx: 1, nodeVCPU: 4, nodeRamGiB: 16, rootDiskGiB: 100,
      kubeResCPUm: calcKubeReservedCPUm(4),
      kubeResMemMiB: calcKubeReservedMemMiB(16),
      dsCount: 6, dsAvgCPUm: 120, dsAvgMemMiB: 180,
      failTolPct: 0, surgePct: 0, minNodes: 3, maxNodes: 3,
    },
    general: {
      podProfiles: [{ name: 'General workload', totalPods: '', podCPUm: '', cpuUnit: 'm', podMemReq: '', podMemLim: '', podEphGiB: '' }],
    },
    cpuIntensive: {
      podProfiles: [{ name: 'CPU workload', totalPods: '', podCPUm: '', cpuUnit: 'm', podMemReq: '', podMemLim: '', podEphGiB: '' }],
      vmProfileIdx: 6, nodeVCPU: 32, nodeRamGiB: 64, rootDiskGiB: 200,
      kubeResCPUm: calcKubeReservedCPUm(32),
      kubeResMemMiB: calcKubeReservedMemMiB(64),
      sysResCPUm: 1000, maxPodsNode: 50, minNodes: 2, maxNodes: 15,
    },
    memoryIntensive: {
      podProfiles: [{ name: 'Memory workload', totalPods: '', podCPUm: '', cpuUnit: 'm', podMemReq: '', podMemLim: '', podEphGiB: '' }],
      vmProfileIdx: 5, nodeVCPU: 16, nodeRamGiB: 128, rootDiskGiB: 200,
      kubeResCPUm: calcKubeReservedCPUm(16),
      kubeResMemMiB: calcKubeReservedMemMiB(128),
      maxPodsNode: 30, minNodes: 2, maxNodes: 10,
    },
    ioIntensive: {
      podProfiles: [{ name: 'I/O workload', totalPods: '', podCPUm: '', cpuUnit: 'm', podMemReq: '', podMemLim: '', podEphGiB: '' }],
      vmProfileIdx: 2, nodeVCPU: 8, nodeRamGiB: 32, rootDiskGiB: 500,
      surgePct: 0, minNodes: 3, maxNodes: 9,
    },
    batch: {
      podProfiles: [{ name: 'Batch jobs', totalPods: '', podCPUm: '', cpuUnit: 'm', podMemReq: '', podMemLim: '', podEphGiB: '' }],
      failTolPct: 50, surgePct: 10, minNodes: 0, maxNodes: 30,
    },
  };
  return { ...base, ...(overrides[poolId] || {}) };
}

export function calculate(s) {
  const profiles = s.podProfiles || [];
  const totalPods     = profiles.reduce((sum, p) => sum + (parseFloat(p.totalPods)  || 0), 0);
  const totalCPUReq   = profiles.reduce((sum, p) => {
    const cpuMillicores = normalizeCPUToMillicores(p.podCPUm, p.cpuUnit || 'm');
    return sum + (parseFloat(p.totalPods) || 0) * cpuMillicores;
  }, 0);
  const totalMemReq   = profiles.reduce((sum, p) => sum + (parseFloat(p.totalPods)  || 0) * (parseFloat(p.podMemReq)  || 0), 0);
  const weightedAvgCPUm   = totalPods > 0 ? totalCPUReq  / totalPods : 0;
  const weightedAvgMemReq = totalPods > 0 ? totalMemReq  / totalPods : 0;

  const totalNodeCPUm   = s.nodeVCPU * 1000;
  const totalNodeMemMiB = s.nodeRamGiB * 1024;
  const dsTotalCPUm     = s.dsCount * s.dsAvgCPUm;
  const dsTotalMemMiB   = s.dsCount * s.dsAvgMemMiB;
  const allocCPUm       = totalNodeCPUm   - s.kubeResCPUm  - s.sysResCPUm  - dsTotalCPUm;
  const allocMemMiB     = totalNodeMemMiB - s.kubeResMemMiB - s.sysResMemMiB - s.evictMemMiB - dsTotalMemMiB;
  const podsByCPU       = weightedAvgCPUm   > 0 ? Math.floor(allocCPUm   / weightedAvgCPUm)   : s.maxPodsNode;
  const podsByMem       = weightedAvgMemReq > 0 ? Math.floor(allocMemMiB / weightedAvgMemReq) : s.maxPodsNode;
  const podsPerNode     = Math.max(1, Math.min(podsByCPU, podsByMem, s.maxPodsNode));
  const baseNodes       = totalPods > 0 ? Math.ceil(totalPods / podsPerNode) : 0;
  const az              = Math.max(1, s.azCount);
  const haNodes         = baseNodes * (1 + s.failTolPct / 100) * (1 + s.surgePct / 100);
  const rawFinal        = Math.ceil(haNodes / az) * az;
  const finalNodes      = Math.max(rawFinal, s.minNodes || 0);

  // Worst-case QoS across all profiles
  const qosRank = { BestEffort: 0, Burstable: 1, Guaranteed: 2 };
  const qos = profiles.length > 0
    ? profiles.reduce((worst, p) => {
        const cpuMillicores = normalizeCPUToMillicores(p.podCPUm, p.cpuUnit || 'm');
        const q = getQoS(cpuMillicores, parseFloat(p.podMemReq) || 0, parseFloat(p.podMemLim) || 0);
        return qosRank[q] < qosRank[worst] ? q : worst;
      }, 'Guaranteed')
    : 'BestEffort';

  return {
    totalNodeCPUm, totalNodeMemMiB, dsTotalCPUm, dsTotalMemMiB,
    allocCPUm, allocMemMiB, podsByCPU, podsByMem, podsPerNode,
    bindingConstraint: podsByCPU <= podsByMem ? 'CPU' : 'Memory',
    baseNodes, finalNodes, totalPods,
    totalClusterVCPU:   finalNodes * s.nodeVCPU,
    totalClusterMemGiB: finalNodes * s.nodeRamGiB,
    podAggrCPUm:        totalCPUReq,
    podAggrMemGiB:      +(totalMemReq / 1024).toFixed(1),
    qos,
    isOverReserved: allocCPUm < 0 || allocMemMiB < 0,
    isLowDensity:   podsPerNode < 5 && !(allocCPUm < 0 || allocMemMiB < 0) && totalPods > 0,
  };
}

export function cpSuggested(workerNodes) {
  if (workerNodes < 5)   return { replicas: 1, vcpu: 2,  ramGiB: 8,  etcdDiskGiB: 50  };
  if (workerNodes < 100) return { replicas: 3, vcpu: 2,  ramGiB: 8,  etcdDiskGiB: 100 };
  if (workerNodes < 500) return { replicas: 3, vcpu: 4,  ramGiB: 16, etcdDiskGiB: 200 };
  return                        { replicas: 5, vcpu: 8,  ramGiB: 32, etcdDiskGiB: 500 };
}

export function aggregateCluster(pools, poolResults, cp) {
  let workerNodes = 0, workerVCPU = 0, workerMemGiB = 0;
  let totalPods = 0, totalPodsCPUm = 0, totalPodsMemGiB = 0;
  POOL_ORDER.forEach(id => {
    if (!pools[id].enabled) return;
    const r = poolResults[id];
    if (!r) return;  // skip pools without calculated results
    workerNodes    += r.finalNodes;
    workerVCPU     += r.totalClusterVCPU;
    workerMemGiB   += r.totalClusterMemGiB;
    totalPods      += r.totalPods;
    totalPodsCPUm  += r.podAggrCPUm;
    totalPodsMemGiB += r.podAggrMemGiB;
  });
  return {
    workerNodes, workerVCPU, workerMemGiB,
    cpNodes: cp.replicas, cpVCPU: cp.replicas * cp.vcpu, cpMemGiB: cp.replicas * cp.ramGiB,
    grandTotalNodes: workerNodes + cp.replicas,
    grandTotalVCPU:  workerVCPU  + cp.replicas * cp.vcpu,
    grandTotalMemGiB:workerMemGiB + cp.replicas * cp.ramGiB,
    totalPods, totalPodsCPUm,
    totalPodsMemGiB: +totalPodsMemGiB.toFixed(1),
  };
}

export function generateRecommendations(poolId, s, r) {
  const meta = POOL_META[poolId];
  const recs = [];
  if (r.isOverReserved)
    recs.push({ type: 'danger',  text: `Reservations exceed node capacity on ${meta.label}. Increase VM size or reduce reserved values.` });
  if (r.isLowDensity)
    recs.push({ type: 'warning', text: `Low pod density (${r.podsPerNode}/node) on ${meta.label}. Consider a larger VM or reducing pod resource requests.` });
  if (r.bindingConstraint === 'CPU' && s.nodeVCPU < 16 && poolId !== 'system')
    recs.push({ type: 'info',    text: `${meta.label} is CPU-bound. Consider the cpu-intensive pool or a compute-optimised VM template.` });
  if (r.bindingConstraint === 'Memory' && s.nodeRamGiB < 64 && poolId !== 'system')
    recs.push({ type: 'info',    text: `${meta.label} is memory-bound. Consider the memory-intensive pool or a HiMem VM template.` });
  if (!s.imagefsOk)
    recs.push({ type: 'warning', text: `Separate imagefs disk not configured for ${meta.label}. Mount /var/lib/containerd on a dedicated VMDK.` });
  if (r.qos === 'BestEffort' && poolId !== 'batch')
    recs.push({ type: 'danger',  text: `BestEffort QoS on ${meta.label}. Set CPU and memory requests for all non-batch production pods.` });
  if (s.azCount < 3 && !['system','batch'].includes(poolId))
    recs.push({ type: 'warning', text: `Fewer than 3 zones on ${meta.label}. Production HA requires minimum 3 availability zones.` });
  if (recs.length === 0)
    recs.push({ type: 'success', text: `${meta.label} configuration is within industry-recommended parameters.` });
  return recs;
}
