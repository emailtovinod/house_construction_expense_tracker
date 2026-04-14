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
  const m = vcpu * 1000;
  let r = Math.min(m, 1000) * 0.06;
  if (m > 1000) r += Math.min(m - 1000, 1000) * 0.01;
  if (m > 2000) r += Math.min(m - 2000, 2000) * 0.005;
  if (m > 4000) r += (m - 4000) * 0.0025;
  return Math.round(r);
}

/**
 * Calculate the number of nodes required in a node pool.
 *
 * @param {Object} params
 * @param {number} params.instance_cpu      - Total node capacity in milliCPU
 * @param {number} params.instance_memory   - Total node capacity in MiB
 * @param {number} params.total_workload_cpu - Sum of all pod CPU requests in milliCPU
 * @param {number} params.total_workload_memory - Sum of all pod memory requests in MiB
 * @param {Object} params.daemonset_overhead - { cpu: milliCPU, memory: MiB } per node
 * @param {number} params.failure_tolerance - Integer: 0=N, 1=N+1, 2=N+2
 * @returns {Object} - Detailed breakdown of the calculation
 *
 * Sample verification (4 vCPU / 16 GiB node):
 *   CPU reserved: min(4000,1000)*0.06 + min(3000,1000)*0.01 + min(2000,2000)*0.005 = 60+10+10 = 80m
 *   Mem reserved: (4096*0.25) + (4096*0.20) + (8192*0.10) = 1024 + 819 + 819 = 2662 MiB
 *   With 5 DS × 100m/150MiB and 10000m/40960MiB workload:
 *     allocCPU = 4000-80-500 = 3420m, allocMem = 16384-2662-100-750 = 12872 MiB
 *     nodes_cpu = ceil(10000/3420) = 3, nodes_mem = ceil(40960/12872) = 4
 *     base (N) = max(3,4) = 4, total (N+1) = 4+1 = 5 nodes
 */
export function calculateNodePoolNodes({ instance_cpu, instance_memory, total_workload_cpu, total_workload_memory, daemonset_overhead, failure_tolerance }) {
  const reserved_cpu = calcKubeReservedCPUm(instance_cpu / 1000);
  const reserved_memory = calcKubeReservedMemMiB(instance_memory / 1024);

  const eviction_threshold = 100; // MiB
  const ds_cpu = daemonset_overhead?.cpu || 0;
  const ds_memory = daemonset_overhead?.memory || 0;

  const allocatable_cpu = instance_cpu - reserved_cpu - ds_cpu;
  const allocatable_memory = instance_memory - reserved_memory - eviction_threshold - ds_memory;

  if (allocatable_cpu <= 0 || allocatable_memory <= 0) {
    return {
      error: 'Node allocatable capacity is zero or negative. Reservations + overhead exceed node capacity.',
      reserved_cpu, reserved_memory, eviction_threshold,
      ds_cpu, ds_memory,
      allocatable_cpu, allocatable_memory,
      nodes_needed_cpu: Infinity, nodes_needed_memory: Infinity,
      base_nodes: Infinity, total_nodes: Infinity,
      binding_constraint: 'OverReserved',
    };
  }

  const nodes_needed_cpu = total_workload_cpu > 0 ? Math.ceil(total_workload_cpu / allocatable_cpu) : 0;
  const nodes_needed_memory = total_workload_memory > 0 ? Math.ceil(total_workload_memory / allocatable_memory) : 0;
  const base_nodes = Math.max(nodes_needed_cpu, nodes_needed_memory);
  const total_nodes = base_nodes + (failure_tolerance || 0);
  const binding_constraint = nodes_needed_cpu >= nodes_needed_memory ? 'CPU' : 'Memory';

  return {
    reserved_cpu, reserved_memory, eviction_threshold,
    ds_cpu, ds_memory,
    allocatable_cpu, allocatable_memory,
    nodes_needed_cpu, nodes_needed_memory,
    base_nodes, total_nodes,
    binding_constraint,
    failure_tolerance: failure_tolerance || 0,
  };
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

/** Normalize a memory value to MiB based on its unit */
export function normalizeMemoryToMiB(value, unit) {
  const v = parseFloat(value) || 0;
  return unit === 'GiB' ? v * 1024 : v;
}

/** Format a CPU value for display: show both representations */
export function formatCPUDisplay(value, unit) {
  const v = parseFloat(value) || 0;
  if (unit === 'cores') return `${v} cores (${v * 1000}m)`;
  return `${v}m (${(v / 1000).toFixed(3)} cores)`;
}

export function podProfileDefault(name = 'Profile 1') {
  return { name, totalPods: '', podCPUm: '', cpuUnit: 'm', podMemReq: '', memUnit: 'MiB', podMemLim: '', podEphGiB: '', nodeProfileIdx: null, customVCPU: '', customRAM: '' };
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
  system:          { id: 'system',          label: 'system-pool',           short: 'System',    color: '#185FA5', bg: '#EBF4FF', taint: 'CriticalAddonsOnly=true:NoSchedule',       scaleType: 'Fixed',  cpuRatio: '1:4',
    desc: 'Cluster infrastructure services: CoreDNS, metrics-server, ingress controllers, cert-manager. Fixed 3-node pool (one per AZ).',
    ratioRule: 'N/A — system services only',
  },
  general:         { id: 'general',         label: 'general-pool',          short: 'General',   color: '#0F6E56', bg: '#E1F5EE', taint: 'None — default landing zone',               scaleType: 'Auto',   cpuRatio: '1:4',
    desc: 'Default landing zone for balanced workloads. REST APIs, microservices, web backends. Memory-to-CPU ratio between 2 and 6.',
    ratioRule: 'Mem:CPU ratio 2\u20136 \u2192 General Purpose',
  },
  cpuIntensive:    { id: 'cpuIntensive',    label: 'cpu-intensive-pool',    short: 'CPU',       color: '#A32D2D', bg: '#FCEBEB', taint: 'workload-type=cpu-intensive:NoSchedule',    scaleType: 'Auto',   cpuRatio: '1:2',
    desc: 'Compute-bound workloads: ML inference, video encoding, cryptographic operations, data compression. Low memory relative to CPU.',
    ratioRule: 'Mem:CPU ratio \u2264 2 \u2192 CPU Intensive',
  },
  memoryIntensive: { id: 'memoryIntensive', label: 'memory-intensive-pool', short: 'Memory',    color: '#534AB7', bg: '#EEEDFE', taint: 'workload-type=memory-intensive:NoSchedule', scaleType: 'Auto',   cpuRatio: '1:8',
    desc: 'Memory-bound workloads: JVM applications, in-memory caches (Redis, Memcached), Spark/Flink, large heaps. High memory relative to CPU.',
    ratioRule: 'Mem:CPU ratio \u2265 8 \u2192 Memory Intensive',
  },
  ioIntensive:     { id: 'ioIntensive',     label: 'io-intensive-pool',     short: 'I/O',       color: '#854F0B', bg: '#FAEEDA', taint: 'workload-type=io-intensive:NoSchedule',     scaleType: 'Manual', cpuRatio: '1:4+NVMe',
    desc: 'Storage-intensive workloads: databases (PostgreSQL, MySQL), message queues (Kafka, RabbitMQ), Elasticsearch. Requires NVMe-backed storage.',
    ratioRule: 'Storage-bound — selected by I/O requirements',
  },
  batch:           { id: 'batch',           label: 'batch-pool',            short: 'Batch',     color: '#5F5E5A', bg: '#F1EFE8', taint: 'workload-type=batch:NoSchedule',            scaleType: 'Auto',   cpuRatio: '1:4',
    desc: 'Short-lived and scheduled workloads: ETL pipelines, CI/CD runners, cron jobs, data processing. Can scale to zero when idle.',
    ratioRule: 'Ephemeral jobs — selected by workload lifecycle',
  },
};

export const POOL_ORDER = ['system','general','cpuIntensive','memoryIntensive','ioIntensive','batch'];

/**
 * Classify workload into a pool based on Memory-to-CPU ratio.
 * ratio = container_memory_request (GiB) / container_cpu_request (vCPU)
 *   ratio ≤ 2   → CPU Intensive
 *   2 < ratio < 8 → General Purpose
 *   ratio ≥ 8   → Memory Intensive
 */
export function classifyByMemCpuRatio(memMiB, cpuMillicores) {
  if (!cpuMillicores || cpuMillicores <= 0) return null;
  const memGiB = memMiB / 1024;
  const cpuCores = cpuMillicores / 1000;
  const ratio = memGiB / cpuCores;
  if (ratio <= 0) return null;
  if (ratio <= 2) return { pool: 'cpuIntensive', ratio: ratio.toFixed(1), label: 'CPU Intensive' };
  if (ratio >= 8) return { pool: 'memoryIntensive', ratio: ratio.toFixed(1), label: 'Memory Intensive' };
  return { pool: 'general', ratio: ratio.toFixed(1), label: 'General Purpose' };
}

/** Workload presets for pod profiles — selectable from a dropdown */
export const WORKLOAD_PRESETS = [
  { id: 'custom',       label: 'Custom',                         desc: 'Enter values manually',                                                          podCPUm: '',   cpuUnit: 'm',     podMemReq: '',   memUnit: 'MiB', podMemLim: '',   podEphGiB: '' },
  { id: 'web-api',      label: 'Web API / REST Service',         desc: 'Lightweight HTTP service — 250m CPU, 512 MiB RAM',                               podCPUm: 250,  cpuUnit: 'm',     podMemReq: 512,  memUnit: 'MiB', podMemLim: 512,  podEphGiB: 1 },
  { id: 'microservice', label: 'Microservice (Java/Go)',         desc: 'Typical microservice — 500m CPU, 1 GiB RAM',                                     podCPUm: 500,  cpuUnit: 'm',     podMemReq: 1024, memUnit: 'MiB', podMemLim: 1024, podEphGiB: 1 },
  { id: 'jvm-app',      label: 'JVM Application (Spring Boot)',  desc: 'Java app with heap — 1 core CPU, 2 GiB RAM',                                    podCPUm: 1,    cpuUnit: 'cores', podMemReq: 2048, memUnit: 'MiB', podMemLim: 2048, podEphGiB: 2 },
  { id: 'nodejs',       label: 'Node.js Service',                desc: 'Single-threaded event loop — 250m CPU, 256 MiB RAM',                             podCPUm: 250,  cpuUnit: 'm',     podMemReq: 256,  memUnit: 'MiB', podMemLim: 256,  podEphGiB: 1 },
  { id: 'python-api',   label: 'Python API (FastAPI/Flask)',     desc: 'Python web service — 500m CPU, 512 MiB RAM',                                     podCPUm: 500,  cpuUnit: 'm',     podMemReq: 512,  memUnit: 'MiB', podMemLim: 512,  podEphGiB: 1 },
  { id: 'ml-inference', label: 'ML Inference',                   desc: 'Model serving, compute-heavy — 2 cores CPU, 2 GiB RAM',                          podCPUm: 2,    cpuUnit: 'cores', podMemReq: 2048, memUnit: 'MiB', podMemLim: 2048, podEphGiB: 2 },
  { id: 'redis',        label: 'Redis / In-Memory Cache',        desc: 'Memory-heavy cache — 500m CPU, 4 GiB RAM',                                       podCPUm: 500,  cpuUnit: 'm',     podMemReq: 4096, memUnit: 'MiB', podMemLim: 4096, podEphGiB: 1 },
  { id: 'postgres',     label: 'PostgreSQL / MySQL',             desc: 'Relational database — 1 core CPU, 2 GiB RAM, I/O intensive',                     podCPUm: 1,    cpuUnit: 'cores', podMemReq: 2048, memUnit: 'MiB', podMemLim: 2048, podEphGiB: 10 },
  { id: 'kafka',        label: 'Kafka Broker',                   desc: 'Message broker — 1 core CPU, 4 GiB RAM, high I/O',                               podCPUm: 1,    cpuUnit: 'cores', podMemReq: 4096, memUnit: 'MiB', podMemLim: 4096, podEphGiB: 20 },
  { id: 'elasticsearch',label: 'Elasticsearch Node',             desc: 'Search/analytics — 2 cores CPU, 8 GiB RAM',                                      podCPUm: 2,    cpuUnit: 'cores', podMemReq: 8192, memUnit: 'MiB', podMemLim: 8192, podEphGiB: 10 },
  { id: 'spark-exec',   label: 'Spark Executor',                 desc: 'Big data processing — 2 cores CPU, 8 GiB RAM',                                   podCPUm: 2,    cpuUnit: 'cores', podMemReq: 8192, memUnit: 'MiB', podMemLim: 8192, podEphGiB: 5 },
  { id: 'etl-job',      label: 'ETL / Batch Job',                desc: 'Data pipeline job — 500m CPU, 1 GiB RAM, ephemeral',                             podCPUm: 500,  cpuUnit: 'm',     podMemReq: 1024, memUnit: 'MiB', podMemLim: 1024, podEphGiB: 5 },
  { id: 'ci-runner',    label: 'CI/CD Runner',                   desc: 'Build agent — 1 core CPU, 2 GiB RAM, high ephemeral',                            podCPUm: 1,    cpuUnit: 'cores', podMemReq: 2048, memUnit: 'MiB', podMemLim: 2048, podEphGiB: 20 },
  { id: 'nginx-proxy',  label: 'Nginx / Envoy Proxy',            desc: 'Reverse proxy / sidecar — 100m CPU, 128 MiB RAM',                               podCPUm: 100,  cpuUnit: 'm',     podMemReq: 128,  memUnit: 'MiB', podMemLim: 128,  podEphGiB: 1 },
];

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
    evictMemMiB: 100, evictDiskPct: 10,
    dsCount: 5, dsAvgCPUm: 100, dsAvgMemMiB: 150,
    azCount: 1, failureTolerance: 1, surgePct: 25,
    minNodes: 0, maxNodes: 20,
  };
  const overrides = {
    system: {
      podProfiles: [{ name: 'System pods', totalPods: '', podCPUm: '', cpuUnit: 'm', podMemReq: '', memUnit: 'MiB', podMemLim: '', podEphGiB: '', nodeProfileIdx: null, customVCPU: '', customRAM: '' }],
      vmProfileIdx: 1, nodeVCPU: 4, nodeRamGiB: 16, rootDiskGiB: 100,
      kubeResCPUm: calcKubeReservedCPUm(4),
      kubeResMemMiB: calcKubeReservedMemMiB(16),
      dsCount: 6, dsAvgCPUm: 120, dsAvgMemMiB: 180,
      failureTolerance: 0, surgePct: 0, minNodes: 3, maxNodes: 3,
    },
    general: {
      podProfiles: [{ name: 'General workload', totalPods: '', podCPUm: '', cpuUnit: 'm', podMemReq: '', memUnit: 'MiB', podMemLim: '', podEphGiB: '', nodeProfileIdx: null, customVCPU: '', customRAM: '' }],
    },
    cpuIntensive: {
      podProfiles: [{ name: 'CPU workload', totalPods: '', podCPUm: '', cpuUnit: 'm', podMemReq: '', memUnit: 'MiB', podMemLim: '', podEphGiB: '', nodeProfileIdx: null, customVCPU: '', customRAM: '' }],
      vmProfileIdx: 6, nodeVCPU: 32, nodeRamGiB: 64, rootDiskGiB: 200,
      kubeResCPUm: calcKubeReservedCPUm(32),
      kubeResMemMiB: calcKubeReservedMemMiB(64),
      sysResCPUm: 1000, maxPodsNode: 50, minNodes: 2, maxNodes: 15,
    },
    memoryIntensive: {
      podProfiles: [{ name: 'Memory workload', totalPods: '', podCPUm: '', cpuUnit: 'm', podMemReq: '', memUnit: 'MiB', podMemLim: '', podEphGiB: '', nodeProfileIdx: null, customVCPU: '', customRAM: '' }],
      vmProfileIdx: 5, nodeVCPU: 16, nodeRamGiB: 128, rootDiskGiB: 200,
      kubeResCPUm: calcKubeReservedCPUm(16),
      kubeResMemMiB: calcKubeReservedMemMiB(128),
      maxPodsNode: 30, minNodes: 2, maxNodes: 10,
    },
    ioIntensive: {
      podProfiles: [{ name: 'I/O workload', totalPods: '', podCPUm: '', cpuUnit: 'm', podMemReq: '', memUnit: 'MiB', podMemLim: '', podEphGiB: '', nodeProfileIdx: null, customVCPU: '', customRAM: '' }],
      vmProfileIdx: 2, nodeVCPU: 8, nodeRamGiB: 32, rootDiskGiB: 500,
      surgePct: 0, minNodes: 3, maxNodes: 9,
    },
    batch: {
      podProfiles: [{ name: 'Batch jobs', totalPods: '', podCPUm: '', cpuUnit: 'm', podMemReq: '', memUnit: 'MiB', podMemLim: '', podEphGiB: '', nodeProfileIdx: null, customVCPU: '', customRAM: '' }],
      failureTolerance: 2, surgePct: 10, minNodes: 0, maxNodes: 30,
    },
  };
  return { ...base, ...(overrides[poolId] || {}) };
}

/**
 * Compute the recommended node hardware for a pod profile based on the
 * Memory-to-CPU ratio of its workload requirements.
 *   ratio ≤ 2   → CPU Intensive  → Compute profile (32 vCPU / 64 GiB)
 *   2 < ratio < 8 → General      → Medium profile  (8 vCPU  / 32 GiB)
 *   ratio ≥ 8   → Memory Intensive → HiMem profile (16 vCPU / 128 GiB)
 * Returns null when the profile does not have enough data to classify.
 */
export function computeRecommendedHardware(profile) {
  const cpuM = normalizeCPUToMillicores(profile.podCPUm, profile.cpuUnit || 'm');
  const memMiB = normalizeMemoryToMiB(profile.podMemReq, profile.memUnit || 'MiB');
  if (!cpuM || !memMiB) return null;

  const memGiB = memMiB / 1024;
  const cpuCores = cpuM / 1000;
  const ratio = memGiB / cpuCores;

  let vmProfileIdx, category, categoryShort;
  if (ratio <= 2) {
    vmProfileIdx = 6; // Compute — 32 vCPU / 64 GiB
    category = 'CPU Intensive';
    categoryShort = 'CPU';
  } else if (ratio >= 8) {
    vmProfileIdx = 5; // HiMem — 16 vCPU / 128 GiB
    category = 'Memory Intensive';
    categoryShort = 'Memory';
  } else {
    vmProfileIdx = 2; // Medium — 8 vCPU / 32 GiB
    category = 'General Purpose';
    categoryShort = 'General';
  }

  const vm = VM_PROFILES[vmProfileIdx];
  return {
    vmProfileIdx,
    vmLabel: vm.label,
    nodeVCPU: vm.vcpu,
    nodeRamGiB: vm.ramGiB,
    ratio: +ratio.toFixed(2),
    category,
    categoryShort,
  };
}

/**
 * Resolve the effective node hardware (vCPU, RAM, label, source) for a
 * pod profile. The source can be 'inherit', 'recommended', 'predefined',
 * or 'custom'. Each source produces a hardware object that the calculation
 * uses to build the Node Pool.
 */
function resolveNodeHardware(profile, poolState) {
  const idx = profile.nodeProfileIdx;

  // Recommended (auto-compute from Mem:CPU ratio)
  if (idx === 'recommended') {
    const rec = computeRecommendedHardware(profile);
    if (rec) {
      return {
        key: `rec-${rec.nodeVCPU}-${rec.nodeRamGiB}`,
        nodeVCPU: rec.nodeVCPU,
        nodeRamGiB: rec.nodeRamGiB,
        label: `${rec.vmLabel}`,
        source: 'recommended',
        reason: `Mem:CPU ratio = ${rec.ratio} \u2192 ${rec.category}`,
        category: rec.category,
        categoryShort: rec.categoryShort,
        ratio: rec.ratio,
        isPoolDefault: false,
      };
    }
    // Fall through to pool default if insufficient data
    return {
      key: `pool-${poolState.nodeVCPU}-${poolState.nodeRamGiB}`,
      nodeVCPU: poolState.nodeVCPU,
      nodeRamGiB: poolState.nodeRamGiB,
      label: `Pool default (${poolState.nodeVCPU} vCPU / ${poolState.nodeRamGiB} GiB)`,
      source: 'recommended-fallback',
      reason: 'Insufficient pod data to compute recommendation \u2014 using pool default',
      isPoolDefault: true,
    };
  }

  // Custom (user-specified vCPU / RAM)
  if (idx === 'custom') {
    const vcpu = parseFloat(profile.customVCPU) || poolState.nodeVCPU;
    const ram = parseFloat(profile.customRAM) || poolState.nodeRamGiB;
    return {
      key: `custom-${vcpu}-${ram}`,
      nodeVCPU: vcpu,
      nodeRamGiB: ram,
      label: `Custom (${vcpu} vCPU / ${ram} GiB)`,
      source: 'custom',
      reason: `User-defined: ${vcpu} vCPU / ${ram} GiB RAM`,
      isPoolDefault: false,
    };
  }

  // Inherit from pool (null, undefined, or empty)
  if (idx === null || idx === undefined || idx === '') {
    return {
      key: `pool-${poolState.nodeVCPU}-${poolState.nodeRamGiB}`,
      nodeVCPU: poolState.nodeVCPU,
      nodeRamGiB: poolState.nodeRamGiB,
      label: `Pool default (${poolState.nodeVCPU} vCPU / ${poolState.nodeRamGiB} GiB)`,
      source: 'inherit',
      reason: 'Inherits the pool-level node hardware configuration',
      isPoolDefault: true,
    };
  }

  // Pre-defined VM profile (numeric index)
  const numIdx = typeof idx === 'number' ? idx : parseInt(idx, 10);
  const vm = VM_PROFILES[numIdx];
  if (!vm || vm.vcpu === null) {
    return {
      key: `pool-${poolState.nodeVCPU}-${poolState.nodeRamGiB}`,
      nodeVCPU: poolState.nodeVCPU,
      nodeRamGiB: poolState.nodeRamGiB,
      label: `Pool default (${poolState.nodeVCPU} vCPU / ${poolState.nodeRamGiB} GiB)`,
      source: 'inherit',
      reason: 'Inherits the pool-level node hardware configuration',
      isPoolDefault: true,
    };
  }
  return {
    key: `vm-${numIdx}-${vm.vcpu}-${vm.ramGiB}`,
    nodeVCPU: vm.vcpu,
    nodeRamGiB: vm.ramGiB,
    label: vm.label,
    source: 'predefined',
    reason: `Pre-defined profile: ${vm.label}`,
    profileIdx: numIdx,
    isPoolDefault: false,
  };
}

/**
 * Calculate node requirements for a single "node pool group" — a set of
 * pod profiles that share the same node hardware configuration.
 */
function calculateGroup(groupProfiles, hardware, poolState) {
  const s = poolState;
  const totalPods = groupProfiles.reduce((sum, p) => sum + (parseFloat(p.totalPods) || 0), 0);
  const totalCPUReq = groupProfiles.reduce((sum, p) => {
    const cpuMillicores = normalizeCPUToMillicores(p.podCPUm, p.cpuUnit || 'm');
    return sum + (parseFloat(p.totalPods) || 0) * cpuMillicores;
  }, 0);
  const totalMemReq = groupProfiles.reduce((sum, p) => sum + (parseFloat(p.totalPods) || 0) * normalizeMemoryToMiB(p.podMemReq, p.memUnit || 'MiB'), 0);
  const weightedAvgCPUm = totalPods > 0 ? totalCPUReq / totalPods : 0;
  const weightedAvgMemReq = totalPods > 0 ? totalMemReq / totalPods : 0;

  // Use hardware-specific vCPU/RAM, recompute kube-reserved for this node size
  const nodeVCPU = hardware.nodeVCPU;
  const nodeRamGiB = hardware.nodeRamGiB;
  const kubeResCPUm = hardware.isPoolDefault ? s.kubeResCPUm : calcKubeReservedCPUm(nodeVCPU);
  const kubeResMemMiB = hardware.isPoolDefault ? s.kubeResMemMiB : calcKubeReservedMemMiB(nodeRamGiB);

  const totalNodeCPUm = nodeVCPU * 1000;
  const totalNodeMemMiB = nodeRamGiB * 1024;
  const dsTotalCPUm = s.dsCount * s.dsAvgCPUm;
  const dsTotalMemMiB = s.dsCount * s.dsAvgMemMiB;
  const allocCPUm = totalNodeCPUm - kubeResCPUm - s.sysResCPUm - dsTotalCPUm;
  const allocMemMiB = totalNodeMemMiB - kubeResMemMiB - s.sysResMemMiB - s.evictMemMiB - dsTotalMemMiB;
  const podsByCPU = weightedAvgCPUm > 0 ? Math.floor(allocCPUm / weightedAvgCPUm) : s.maxPodsNode;
  const podsByMem = weightedAvgMemReq > 0 ? Math.floor(allocMemMiB / weightedAvgMemReq) : s.maxPodsNode;
  const effectiveMaxPods = Math.max(1, s.maxPodsNode - s.dsCount);
  const podsPerNode = Math.max(1, Math.min(effectiveMaxPods, podsByCPU, podsByMem));
  const resourceUnderCapacity = (weightedAvgCPUm > 0 || weightedAvgMemReq > 0) &&
    (podsByCPU < effectiveMaxPods || podsByMem < effectiveMaxPods);

  // Demand-based node count: driven by total workload CPU and memory demand
  const nodes_needed_cpu = totalCPUReq > 0 && allocCPUm > 0 ? Math.ceil(totalCPUReq / allocCPUm) : 0;
  const nodes_needed_memory = totalMemReq > 0 && allocMemMiB > 0 ? Math.ceil(totalMemReq / allocMemMiB) : 0;
  const baseNodes = Math.max(nodes_needed_cpu, nodes_needed_memory);
  const failureTolerance = s.failureTolerance || 0;
  const az = Math.max(1, s.azCount);
  const haNodes = (baseNodes + failureTolerance) * (1 + s.surgePct / 100);
  const rawFinal = Math.ceil(haNodes / az) * az;
  const finalNodes = Math.max(rawFinal, s.minNodes || 0);

  // Derived pods-per-node (display metric)
  const podsPerNodeFinal = totalPods > 0 && finalNodes > 0 ? Math.ceil(totalPods / finalNodes) : podsPerNode;

  // Edge case: single pod larger than node allocatable
  const _exceedingProfile = groupProfiles.find(p => {
    const cpuM = normalizeCPUToMillicores(p.podCPUm, p.cpuUnit || 'm');
    const memMiB = normalizeMemoryToMiB(p.podMemReq, p.memUnit || 'MiB');
    return (cpuM > 0 && cpuM > allocCPUm) || (memMiB > 0 && memMiB > allocMemMiB);
  }) || null;
  const edgeCaseWarning = _exceedingProfile?.name || null;
  const isPodExceedsNode = _exceedingProfile !== null;
  const exceedingProfileName = _exceedingProfile?.name || null;
  const exceedingProfileCPUm = isPodExceedsNode
    ? normalizeCPUToMillicores(_exceedingProfile.podCPUm, _exceedingProfile.cpuUnit || 'm')
    : 0;
  const exceedingProfileMemMiB = isPodExceedsNode
    ? normalizeMemoryToMiB(_exceedingProfile.podMemReq, _exceedingProfile.memUnit || 'MiB')
    : 0;
  // Minimum node hardware needed for the exceeding pod to be schedulable
  const minRequiredNodeCPUm = isPodExceedsNode
    ? exceedingProfileCPUm + kubeResCPUm + s.sysResCPUm + dsTotalCPUm
    : 0;
  const minRequiredNodeMemMiB = isPodExceedsNode
    ? exceedingProfileMemMiB + kubeResMemMiB + s.sysResMemMiB + s.evictMemMiB + dsTotalMemMiB
    : 0;
  const minRequiredNodeVCPU = isPodExceedsNode ? Math.ceil(minRequiredNodeCPUm / 1000) : 0;
  const minRequiredNodeRamGiB = isPodExceedsNode ? Math.ceil(minRequiredNodeMemMiB / 1024) : 0;
  // Binding constraint: which dimension drives the node count
  const demandBindingConstraint = nodes_needed_cpu >= nodes_needed_memory ? 'CPU' : 'Memory';

  return {
    hardware,
    nodeVCPU, nodeRamGiB,
    kubeResCPUm, kubeResMemMiB,
    totalNodeCPUm, totalNodeMemMiB,
    dsTotalCPUm, dsTotalMemMiB,
    allocCPUm, allocMemMiB,
    podsByCPU, podsByMem, effectiveMaxPods, podsPerNode: podsPerNodeFinal,
    resourceUnderCapacity: !isPodExceedsNode && resourceUnderCapacity,
    nodes_needed_cpu, nodes_needed_memory,
    failureTolerance,
    edgeCaseWarning,
    isPodExceedsNode,
    exceedingProfileName,
    exceedingProfileCPUm,
    exceedingProfileMemMiB,
    minRequiredCPUm: exceedingProfileCPUm,
    minRequiredMemMiB: exceedingProfileMemMiB,
    minRequiredNodeCPUm,
    minRequiredNodeMemMiB,
    minRequiredNodeVCPU,
    minRequiredNodeRamGiB,
    bindingConstraint: demandBindingConstraint,
    baseNodes, finalNodes: isPodExceedsNode ? 0 : finalNodes, totalPods,
    totalClusterVCPU: isPodExceedsNode ? 0 : finalNodes * nodeVCPU,
    totalClusterMemGiB: isPodExceedsNode ? 0 : finalNodes * nodeRamGiB,
    podAggrCPUm: totalCPUReq,
    podAggrMemGiB: +(totalMemReq / 1024).toFixed(1),
    profileCount: groupProfiles.length,
    profileNames: groupProfiles.map(p => p.name),
    isOverReserved: allocCPUm < 0 || allocMemMiB < 0,
    isLowDensity: !isPodExceedsNode && podsPerNodeFinal < 5 && !(allocCPUm < 0 || allocMemMiB < 0) && totalPods > 0,
  };
}

export function calculate(s) {
  const profiles = s.podProfiles || [];

  // Group pod profiles by their selected node hardware. Each unique hardware
  // configuration becomes a sub-pool ("node pool") within the pool.
  const groups = new Map();
  profiles.forEach(p => {
    const hw = resolveNodeHardware(p, s);
    if (!groups.has(hw.key)) {
      groups.set(hw.key, { hardware: hw, profiles: [] });
    }
    groups.get(hw.key).profiles.push(p);
  });

  // Calculate each node pool group
  const nodePoolBreakdown = [];
  groups.forEach(({ hardware, profiles: groupProfiles }) => {
    nodePoolBreakdown.push(calculateGroup(groupProfiles, hardware, s));
  });

  // Sort breakdown: pool default first, then by node size
  nodePoolBreakdown.sort((a, b) => {
    if (a.hardware.isPoolDefault && !b.hardware.isPoolDefault) return -1;
    if (!a.hardware.isPoolDefault && b.hardware.isPoolDefault) return 1;
    return a.nodeVCPU - b.nodeVCPU;
  });

  // Aggregate pool-level totals from all groups
  const poolTotalNodes = nodePoolBreakdown.reduce((sum, g) => sum + g.finalNodes, 0);
  const poolTotalVCPU = nodePoolBreakdown.reduce((sum, g) => sum + g.totalClusterVCPU, 0);
  const poolTotalMemGiB = nodePoolBreakdown.reduce((sum, g) => sum + g.totalClusterMemGiB, 0);
  const poolTotalPods = nodePoolBreakdown.reduce((sum, g) => sum + g.totalPods, 0);
  const poolAggrCPUm = nodePoolBreakdown.reduce((sum, g) => sum + g.podAggrCPUm, 0);
  const poolAggrMemGiB = +nodePoolBreakdown.reduce((sum, g) => sum + g.podAggrMemGiB, 0).toFixed(1);

  // Worst-case QoS across all profiles
  const qosRank = { BestEffort: 0, Burstable: 1, Guaranteed: 2 };
  const qos = profiles.length > 0
    ? profiles.reduce((worst, p) => {
        const cpuMillicores = normalizeCPUToMillicores(p.podCPUm, p.cpuUnit || 'm');
        const memReqMiB = normalizeMemoryToMiB(p.podMemReq, p.memUnit || 'MiB');
        const memLimMiB = normalizeMemoryToMiB(p.podMemLim, p.memUnit || 'MiB');
        const q = getQoS(cpuMillicores, memReqMiB, memLimMiB);
        return qosRank[q] < qosRank[worst] ? q : worst;
      }, 'Guaranteed')
    : 'BestEffort';

  // For legacy single-group fields (used by existing UI for active pool display),
  // surface the values from the FIRST (primary) group
  const primary = nodePoolBreakdown[0] || {};

  // Find the first group where a pod exceeds the node's allocatable capacity
  const exceedingGroup = nodePoolBreakdown.find(g => g.isPodExceedsNode) || null;

  // Find the smallest VM profile that can accommodate the exceeding pod
  let suggestedVmLabel = null, suggestedVmVCPU = null, suggestedVmRamGiB = null;
  if (exceedingGroup) {
    const dsTotalCPUm = s.dsCount * s.dsAvgCPUm;
    const dsTotalMemMiB = s.dsCount * s.dsAvgMemMiB;
    const suggestedVm = VM_PROFILES.find(vm => {
      if (vm.vcpu === null) return false;
      const vmAllocCPUm = vm.vcpu * 1000 - calcKubeReservedCPUm(vm.vcpu) - s.sysResCPUm - dsTotalCPUm;
      const vmAllocMemMiB = vm.ramGiB * 1024 - calcKubeReservedMemMiB(vm.ramGiB) - s.sysResMemMiB - s.evictMemMiB - dsTotalMemMiB;
      return vmAllocCPUm >= exceedingGroup.minRequiredCPUm && vmAllocMemMiB >= exceedingGroup.minRequiredMemMiB;
    }) || null;
    if (suggestedVm) {
      suggestedVmLabel = suggestedVm.label;
      suggestedVmVCPU = suggestedVm.vcpu;
      suggestedVmRamGiB = suggestedVm.ramGiB;
    }
  }

  return {
    // Legacy single-group fields (backward compatible display)
    totalNodeCPUm: primary.totalNodeCPUm,
    totalNodeMemMiB: primary.totalNodeMemMiB,
    dsTotalCPUm: primary.dsTotalCPUm,
    dsTotalMemMiB: primary.dsTotalMemMiB,
    allocCPUm: primary.allocCPUm,
    allocMemMiB: primary.allocMemMiB,
    podsByCPU: primary.podsByCPU,
    podsByMem: primary.podsByMem,
    effectiveMaxPods: primary.effectiveMaxPods,
    podsPerNode: primary.podsPerNode,
    bindingConstraint: primary.bindingConstraint,
    resourceUnderCapacity: primary.resourceUnderCapacity,
    baseNodes: primary.baseNodes,
    nodes_needed_cpu: primary.nodes_needed_cpu,
    nodes_needed_memory: primary.nodes_needed_memory,
    failureTolerance: primary.failureTolerance,
    edgeCaseWarning: primary.edgeCaseWarning,

    // Pool-level aggregate (sum across all node pool groups)
    finalNodes: poolTotalNodes,
    totalPods: poolTotalPods,
    totalClusterVCPU: poolTotalVCPU,
    totalClusterMemGiB: poolTotalMemGiB,
    podAggrCPUm: poolAggrCPUm,
    podAggrMemGiB: poolAggrMemGiB,
    qos,
    isOverReserved: nodePoolBreakdown.some(g => g.isOverReserved),
    isLowDensity: nodePoolBreakdown.some(g => g.isLowDensity),

    // Pod-exceeds-node detection
    isPodExceedsNode: nodePoolBreakdown.some(g => g.isPodExceedsNode),
    exceedingProfileName: exceedingGroup?.exceedingProfileName || null,
    exceedingProfileCPUm: exceedingGroup?.exceedingProfileCPUm || 0,
    exceedingProfileMemMiB: exceedingGroup?.exceedingProfileMemMiB || 0,
    minRequiredCPUm: exceedingGroup?.minRequiredCPUm || 0,
    minRequiredMemMiB: exceedingGroup?.minRequiredMemMiB || 0,
    exceedingGroupNodeVCPU: exceedingGroup?.nodeVCPU ?? null,
    exceedingGroupNodeRamGiB: exceedingGroup?.nodeRamGiB ?? null,
    exceedingGroupAllocCPUm: exceedingGroup?.allocCPUm ?? null,
    exceedingGroupAllocMemMiB: exceedingGroup?.allocMemMiB ?? null,
    exceedingGroupMinRequiredNodeVCPU: exceedingGroup?.minRequiredNodeVCPU ?? null,
    exceedingGroupMinRequiredNodeRamGiB: exceedingGroup?.minRequiredNodeRamGiB ?? null,
    suggestedVmLabel,
    suggestedVmVCPU,
    suggestedVmRamGiB,

    // New: per-node-pool breakdown
    nodePoolBreakdown,
    hasMultipleNodePools: nodePoolBreakdown.length > 1,
  };
}

export function cpSuggested(workerNodes) {
  if (workerNodes <= 5)   return { replicas: 1, vcpu: 2,  ramGiB: 4,   etcdDiskGiB: 20  };
  if (workerNodes <= 20)  return { replicas: 3, vcpu: 4,  ramGiB: 8,   etcdDiskGiB: 40  };
  if (workerNodes <= 100) return { replicas: 3, vcpu: 8,  ramGiB: 16,  etcdDiskGiB: 100 };
  if (workerNodes <= 250) return { replicas: 3, vcpu: 16, ramGiB: 32,  etcdDiskGiB: 200 };
  return                         { replicas: 5, vcpu: 32, ramGiB: 64,  etcdDiskGiB: 300 };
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
  // Only include CP contribution in grand totals when at least one pool
  // has been calculated.  Before any calculation (or after Reset All)
  // the cluster summary should show a clean-slate 0 / 0 / 0 / 0.
  const hasResults = Object.keys(poolResults).length > 0;
  const cpNodes  = hasResults ? cp.replicas              : 0;
  const cpVCPU   = hasResults ? cp.replicas * cp.vcpu    : 0;
  const cpMemGiB = hasResults ? cp.replicas * cp.ramGiB  : 0;
  return {
    workerNodes, workerVCPU, workerMemGiB,
    cpNodes, cpVCPU, cpMemGiB,
    grandTotalNodes:  workerNodes  + cpNodes,
    grandTotalVCPU:   workerVCPU   + cpVCPU,
    grandTotalMemGiB: workerMemGiB + cpMemGiB,
    totalPods, totalPodsCPUm,
    totalPodsMemGiB: +totalPodsMemGiB.toFixed(1),
  };
}

export function generateRecommendations(poolId, s, r) {
  const meta = POOL_META[poolId];
  const recs = [];
  if (r.isOverReserved)
    recs.push({ type: 'danger',  text: `Reservations exceed node capacity on ${meta.label}. Increase VM size or reduce reserved values.` });
  if (r.isPodExceedsNode && !r.isOverReserved) {
    const nodeVCPU = r.exceedingGroupNodeVCPU ?? s.nodeVCPU;
    const nodeRamGiB = r.exceedingGroupNodeRamGiB ?? s.nodeRamGiB;
    const allocCPUm = r.exceedingGroupAllocCPUm ?? r.allocCPUm;
    const allocMemMiB = r.exceedingGroupAllocMemMiB ?? r.allocMemMiB;
    const suggestion = r.suggestedVmLabel
      ? `Choose a node with at least ${r.suggestedVmVCPU} vCPU / ${r.suggestedVmRamGiB} GiB RAM, e.g. '${r.suggestedVmLabel}'.`
      : 'No standard VM profile can accommodate this pod; use a custom node size.';
    recs.push({ type: 'danger', text: `Pod profile '${r.exceedingProfileName}' requests ${r.exceedingProfileCPUm}m CPU / ${r.exceedingProfileMemMiB} MiB memory, but ${meta.label} nodes (${nodeVCPU} vCPU / ${nodeRamGiB} GiB) only have ${allocCPUm}m / ${allocMemMiB} MiB allocatable. ${suggestion}` });
  } else {
    if (r.isLowDensity)
      recs.push({ type: 'warning', text: `Low pod density (${r.podsPerNode}/node) on ${meta.label}. Consider a larger VM or reducing pod resource requests.` });
    if (r.resourceUnderCapacity) {
      const resourceMin = Math.min(r.podsByCPU, r.podsByMem);
      recs.push({ type: 'warning', text: `${meta.label}: Max pods/node is set to ${s.maxPodsNode} but resources only support ${resourceMin} pods/node. Either lower Max pods/node or increase VM size.` });
    }
  }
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
