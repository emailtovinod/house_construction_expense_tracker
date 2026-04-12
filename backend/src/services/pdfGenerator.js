'use strict';
const PDFDocument = require('pdfkit');

const C = {
  teal:'#0F6E56', tealLt:'#1D9E75', tealBg:'#E1F5EE',
  blue:'#185FA5', blueBg:'#EBF4FF',
  red:'#991b1b',  redBg:'#FFF0F0',
  amber:'#854F0B',amberBg:'#FFF8E1',
  purple:'#534AB7',purpleBg:'#EEEDFE',
  gray:'#5F5E5A', grayBg:'#F1EFE8',
  text:'#111827', muted:'#6b7280', hint:'#9ca3af',
  border:'#e5e7eb', bg:'#F5F7FA', white:'#FFFFFF',
};

const POOL_ORDER = ['system','general','cpuIntensive','memoryIntensive','ioIntensive','batch'];
const POOL_META = {
  system:          { label:'system-pool',           short:'System', color:C.blue,   taint:'CriticalAddonsOnly=true:NoSchedule',       scale:'Fixed'  },
  general:         { label:'general-pool',          short:'General',color:C.teal,   taint:'None — default landing zone',               scale:'Auto'   },
  cpuIntensive:    { label:'cpu-intensive-pool',    short:'CPU',    color:C.red,    taint:'workload-type=cpu-intensive:NoSchedule',    scale:'Auto'   },
  memoryIntensive: { label:'memory-intensive-pool', short:'Memory', color:C.purple, taint:'workload-type=memory-intensive:NoSchedule', scale:'Auto'   },
  ioIntensive:     { label:'io-intensive-pool',     short:'I/O',    color:C.amber,  taint:'workload-type=io-intensive:NoSchedule',     scale:'Manual' },
  batch:           { label:'batch-pool',            short:'Batch',  color:C.gray,   taint:'workload-type=batch:NoSchedule',            scale:'Auto'   },
};

const pageW = 595, pageH = 842, margin = 40, contentW = pageW - margin * 2;

function t(v) { return v === null || v === undefined || isNaN(v) ? '—' : String(v); }
function fix(n, d=1) { return typeof n === 'number' ? n.toFixed(d) : String(n); }

function drawRect(doc, x, y, w, h, fill, stroke) {
  if (fill)  doc.rect(x, y, w, h).fill(fill);
  if (stroke) doc.rect(x, y, w, h).stroke(stroke);
}

function tableRow(doc, {x, y, cols, row, isHeader=false, altBg=false, headerBg=C.teal}) {
  const rowH = 18;
  const bg   = isHeader ? headerBg : altBg ? C.bg : C.white;
  const totalW = cols.reduce((a,c) => a + c.w, 0);
  drawRect(doc, x, y, totalW, rowH, bg, C.border);
  let cx = x;
  row.forEach((cell, i) => {
    const col = cols[i];
    doc.font(isHeader ? 'Helvetica-Bold' : 'Helvetica')
       .fontSize(isHeader ? 7 : 7.5)
       .fillColor(isHeader ? C.white : col?.color || C.text)
       .text(t(cell), cx + 4, y + 5, { width: col.w - 8, ellipsis: true, lineBreak: false });
    cx += col.w;
  });
  return y + rowH;
}

function table(doc, {x, y, cols, rows, headerBg=C.teal}) {
  rows.forEach((row, ri) => {
    y = tableRow(doc, { x, y, cols, row, isHeader: ri === 0, altBg: ri % 2 === 1, headerBg });
  });
  return y;
}

function secHead(doc, title, y, color=C.teal) {
  doc.rect(margin, y, 3, 14).fill(color);
  doc.font('Helvetica-Bold').fontSize(10).fillColor(C.text).text(title, margin + 8, y + 2);
  return y + 20;
}

function hr(doc, y, color=C.border) {
  doc.moveTo(margin, y).lineTo(margin + contentW, y).strokeColor(color).lineWidth(0.5).stroke();
  return y + 10;
}

function kpiBox(doc, x, y, w, h, label, value, unit, accent) {
  drawRect(doc, x, y, w, h, C.white, C.border);
  drawRect(doc, x, y, 3, h, accent, null);
  doc.font('Helvetica').fontSize(7).fillColor(C.muted).text(label.toUpperCase(), x+7, y+7, { width: w-14 });
  doc.font('Helvetica-Bold').fontSize(17).fillColor(accent).text(String(value), x+7, y+18, { lineBreak: false });
  if (unit) doc.font('Helvetica').fontSize(7).fillColor(C.hint).text(unit, x+7, y+38);
}

function addPageFooter(doc, pageNum, total, clusterName, env) {
  doc.rect(0, pageH - 22, pageW, 22).fill(C.teal);
  doc.font('Helvetica').fontSize(7).fillColor(C.white)
     .text(`Kubernetes Capacity Planning Report  ·  ${clusterName}  ·  ${env}  ·  Enterprise Edition`, margin, pageH - 15);
  doc.text(`Page ${pageNum} of ${total}`, margin, pageH - 15, { align: 'right', width: contentW });
}

async function generateSizingReport({ state, results }) {
  const { clusterMeta, pools, cp } = state;
  const { poolResults, clusterAgg } = results;
  const clusterName = clusterMeta?.clusterName || 'k8s-cluster';
  const env         = clusterMeta?.environment  || 'Production';
  const architect   = clusterMeta?.architect    || '—';
  const now         = new Date();
  const dateStr     = now.toLocaleDateString('en-GB', { day:'2-digit', month:'long', year:'numeric' });

  const doc  = new PDFDocument({ size: 'A4', margin: 0, bufferPages: true });
  const bufs = [];
  doc.on('data', b => bufs.push(b));

  // ── PAGE 1: Title + Grand Summary ────────────────────────────────────────
  doc.rect(0, 0, pageW, 110).fill(C.teal);
  doc.rect(0, 110, pageW, 4).fill(C.tealLt);
  doc.font('Helvetica-Bold').fontSize(22).fillColor(C.white).text('Kubernetes Capacity Planning Report', margin, 28);
  doc.font('Helvetica').fontSize(11).fillColor('rgba(255,255,255,0.80)').text('Enterprise Edition  ·  vSphere / VCF Private Cloud  ·  Multi-Pool Architecture', margin, 56);
  doc.font('Helvetica').fontSize(9).fillColor('rgba(255,255,255,0.65)').text(`Generated: ${dateStr}`, margin, 76);

  let y = 128;
  // Cluster meta card
  doc.rect(margin, y, contentW, 60).fill(C.bg).stroke(C.border);
  const metaFields = [
    ['Cluster name', clusterName], ['Environment', env], ['Architect', architect],
    ['Infrastructure', 'VMware vSphere / VCF'], ['Phase', '2 — Multi-pool + Control Plane'], ['Report date', dateStr],
  ];
  metaFields.forEach(([k, v], i) => {
    const col = i < 3 ? 0 : 1, row = i % 3;
    const fx = margin + 12 + col * (contentW / 2), fy = y + 10 + row * 16;
    doc.font('Helvetica-Bold').fontSize(7).fillColor(C.muted).text(k.toUpperCase(), fx, fy);
    doc.font('Helvetica').fontSize(8.5).fillColor(C.text).text(v, fx + 85, fy);
  });
  y += 74;

  // Grand total KPIs
  doc.font('Helvetica-Bold').fontSize(8).fillColor(C.muted).text('CLUSTER-WIDE TOTALS', margin, y);
  y += 12;
  const kpis = [
    { l:'Total nodes (cluster)', v: clusterAgg.grandTotalNodes, u:`${clusterAgg.workerNodes} worker + ${clusterAgg.cpNodes} CP`, a: C.blue   },
    { l:'Total vCPU',            v: clusterAgg.grandTotalVCPU,  u:'across all nodes',                                           a: C.teal   },
    { l:'Total memory',          v:`${clusterAgg.grandTotalMemGiB} GiB`, u:'cluster-wide',                                      a: C.teal   },
    { l:'Total pods scheduled',  v: clusterAgg.totalPods,       u:'across all worker pools',                                    a: C.purple },
    { l:'Pod aggregate CPU',     v:`${clusterAgg.totalPodsCPUm}m`, u:'requested',                                               a: C.amber  },
    { l:'Pod aggregate memory',  v:`${clusterAgg.totalPodsMemGiB} GiB`, u:'requested',                                          a: C.amber  },
  ];
  const kpiW = Math.floor(contentW / 3) - 4, kpiH = 50;
  kpis.forEach((k, i) => {
    kpiBox(doc, margin + (i % 3) * (kpiW + 6), y + Math.floor(i / 3) * (kpiH + 6), kpiW, kpiH, k.l, k.v, k.u, k.a);
  });
  y += 2 * (kpiH + 6) + 16;

  // Pool summary table
  y = secHead(doc, 'Node pool summary', y);
  const poolCols = [
    { w: 120 }, { w: 45 }, { w: 50 }, { w: 55 }, { w: 55 }, { w: 50 }, { w: 50 }, { w: 90 },
  ];
  y = table(doc, { x: margin, y, cols: poolCols, rows: [
    ['Pool', 'Enabled', 'Nodes', 'vCPU total', 'Mem (GiB)', 'Pods', 'Pods/node', 'Scale type'],
    ...POOL_ORDER.map(id => {
      const pm = POOL_META[id], p = pools[id], r = poolResults[id];
      return [pm.label, p.enabled ? 'Yes' : 'No', t(r.finalNodes), t(r.totalClusterVCPU), t(r.totalClusterMemGiB), t(r.totalPods), t(r.podsPerNode), pm.scale];
    }),
    ['TOTAL (workers)', '', t(clusterAgg.workerNodes), t(clusterAgg.workerVCPU), t(clusterAgg.workerMemGiB), t(clusterAgg.totalPods), '', ''],
    ['Control plane', 'Yes', t(cp.replicas), t(cp.replicas*cp.vcpu), t(cp.replicas*cp.ramGiB), '—', '—', 'Fixed'],
    ['GRAND TOTAL', '', t(clusterAgg.grandTotalNodes), t(clusterAgg.grandTotalVCPU), t(clusterAgg.grandTotalMemGiB), t(clusterAgg.totalPods), '', ''],
  ]});
  y += 14;

  // Control plane summary on page 1
  y = secHead(doc, 'Control plane', y, C.blue);
  const cpCols = [{ w: 110 }, { w: 80 }, { w: 80 }, { w: 80 }, { w: 80 }, { w: 85 }];
  y = table(doc, { x: margin, y, cols: cpCols, headerBg: C.blue, rows: [
    ['Replicas', 'vCPU / node', 'RAM / node', 'Total vCPU', 'Total memory', 'etcd disk / node'],
    [cp.replicas, `${cp.vcpu} cores`, `${cp.ramGiB} GiB`, cp.replicas*cp.vcpu, `${cp.replicas*cp.ramGiB} GiB`, `${cp.etcdDiskGiB} GiB SSD`],
  ]});
  doc.font('Helvetica').fontSize(8).fillColor(C.muted)
     .text(`etcd on separate disk: ${cp.etcdSeparate ? 'Yes ✓' : 'No — not recommended for production'}`, margin, y + 6);

  // ── PAGE 2: Per-Pool Configuration Details ────────────────────────────────
  doc.addPage();
  doc.rect(0, 0, pageW, 30).fill(C.bg);
  doc.font('Helvetica-Bold').fontSize(12).fillColor(C.text).text('Per-Pool Configuration Details', margin, 10);
  y = 40;

  POOL_ORDER.forEach(id => {
    const pm = POOL_META[id], p = pools[id], r = poolResults[id];
    if (y > 700) { doc.addPage(); y = 40; }

    // Pool header stripe
    doc.rect(margin, y, contentW, 20).fill(pm.color + '18').stroke(pm.color + '40');
    doc.rect(margin, y, 4, 20).fill(pm.color);
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor(pm.color).text(pm.label, margin + 8, y + 6);
    doc.font('Helvetica').fontSize(8).fillColor(pm.color).text(
      `${r.finalNodes} nodes · ${r.podsPerNode} pods/node · ${r.bindingConstraint}-bound · ${pm.scale}`,
      margin + 140, y + 7
    );
    doc.font('Helvetica').fontSize(7).fillColor(pm.color + 'bb').text(`Taint: ${pm.taint}`, margin + 370, y + 8);
    y += 24;

    if (!p.enabled) {
      doc.font('Helvetica').fontSize(8).fillColor(C.hint).text('Pool is disabled — not included in cluster totals.', margin + 8, y + 2);
      y += 16;
      return;
    }

    // Pod profiles sub-table
    const profiles = p.podProfiles || [];
    if (profiles.length > 0) {
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor(C.muted).text('POD PROFILES', margin + 4, y + 2);
      y += 14;
      const profCols = [{ w: 80 }, { w: 65 }, { w: 35 }, { w: 45 }, { w: 30 }, { w: 42 }, { w: 42 }, { w: 35 }, { w: 40 }];
      const profRows = [
        ['Profile name', 'Workload type', 'Pods', 'CPU req', 'Unit', 'Mem req', 'Mem lim', 'Eph', 'QoS'],
        ...profiles.map(pr => {
          const cpuUnit = pr.cpuUnit || 'm';
          const cpuVal = parseFloat(pr.podCPUm) || 0;
          const cpuMillicores = cpuUnit === 'cores' ? cpuVal * 1000 : cpuVal;
          const qos = !cpuMillicores && !pr.podMemReq ? 'BestEffort'
            : cpuMillicores > 0 && pr.podMemReq > 0 && pr.podMemReq === pr.podMemLim ? 'Guaranteed'
            : 'Burstable';
          const cpuDisplay = cpuUnit === 'cores' ? `${t(pr.podCPUm)} (${cpuMillicores}m)` : `${t(pr.podCPUm)}m`;
          const workloadType = pr.workloadPreset && pr.workloadPreset !== 'custom' ? pr.workloadPreset : 'Custom';
          return [pr.name || '—', workloadType, t(pr.totalPods), cpuDisplay, cpuUnit, t(pr.podMemReq), t(pr.podMemLim), t(pr.podEphGiB), qos];
        }),
      ];
      y = table(doc, { x: margin, y, cols: profCols, headerBg: pm.color, rows: profRows });
      y += 6;
    }

    const detailCols = [{ w: 140 }, { w: 80 }, { w: 60 }, { w: 235 }];
    y = table(doc, { x: margin, y, cols: detailCols, headerBg: pm.color, rows: [
      ['Parameter', 'Value', 'Unit', 'Description'],
      ['Total pods (all profiles)', r.totalPods, 'pods', 'Aggregate pods across all pod profiles in this pool'],
      ['Effective QoS (worst-case)', r.qos, '—', 'Guaranteed (last evicted) · Burstable · BestEffort (first evicted)'],
      ['Max pods / node', p.maxPodsNode, 'pods', 'kubelet hard cap. Default 110; tune to 250 with /24 pod CIDR'],
      ['Node vCPU', p.nodeVCPU, 'cores', 'Logical CPUs per VM'],
      ['Node memory', p.nodeRamGiB, 'GiB', 'Total VM RAM'],
      ['Root disk', p.rootDiskGiB, 'GiB', 'OS + kubelet + logs VMDK'],
      ['Separate imagefs', p.imagefsOk ? 'Yes' : 'No', '—', 'Dedicated VMDK for /var/lib/containerd'],
      ['kube-reserved CPU', p.kubeResCPUm, 'm', 'GKE 4-tier: 6% ≤1000m, 1% 1001-2000m, 0.5% 2001-4000m, 0.25% >4000m'],
      ['kube-reserved memory', p.kubeResMemMiB, 'MiB', 'GKE tiered: 25%/20%/10%/6%/2% by RAM tier'],
      ['system-reserved CPU', p.sysResCPUm, 'm', 'OS kernel, sshd, journald'],
      ['system-reserved memory', p.sysResMemMiB, 'MiB', 'OS baseline — Ubuntu 512 MiB, RHEL 768 MiB'],
      ['Eviction threshold', p.evictMemMiB, 'MiB', 'Hard floor before pod eviction triggers'],
      ['DaemonSet count', p.dsCount, 'sets', 'DaemonSets running on every node in this pool'],
      ['DaemonSet avg CPU', p.dsAvgCPUm, 'm/set', 'Average CPU request per DaemonSet pod'],
      ['DaemonSet avg memory', p.dsAvgMemMiB, 'MiB/set', 'Average memory per DaemonSet pod'],
      ['Allocatable CPU', Math.max(r.allocCPUm,0), 'm', 'Available for pod scheduling after all reservations'],
      ['Allocatable memory', fix(Math.max(r.allocMemMiB,0)/1024), 'GiB', 'Available for pod scheduling after all reservations'],
      ['Availability zones', p.azCount, 'zones', 'Node count rounded up to AZ multiple'],
      ['Failure tolerance', `N+${p.failureTolerance || 0}`, '—', 'Extra nodes beyond base demand for fault tolerance'],
      ['Surge capacity', p.surgePct, '%', 'Rolling upgrade headroom'],
      ['Min / max nodes', `${p.minNodes} / ${p.maxNodes}`, 'nodes', 'Autoscaler bounds'],
      ['Required nodes', r.finalNodes, 'nodes', 'After HA multipliers and AZ rounding'],
      ['Node vCPU total', r.totalClusterVCPU, 'cores', 'finalNodes × nodeVCPU'],
      ['Node memory total', r.totalClusterMemGiB, 'GiB', 'finalNodes × nodeRamGiB'],
    ]});
    y += 10;
  });

  // ── PAGE 3: Capacity Analysis ────────────────────────────────────────────
  doc.addPage();
  doc.rect(0, 0, pageW, 30).fill(C.bg);
  doc.font('Helvetica-Bold').fontSize(12).fillColor(C.text).text('Capacity Analysis', margin, 10);
  y = 40;

  // Resource utilisation per pool
  y = secHead(doc, 'Resource utilisation per pool', y);
  const utilCols = [{ w:120 },{ w:55 },{ w:55 },{ w:55 },{ w:55 },{ w:55 },{ w:55 },{ w:65 }];
  y = table(doc, { x: margin, y, cols: utilCols, rows: [
    ['Pool','Nodes','vCPU total','Mem total','Alloc CPU/n','Alloc Mem/n','Pod CPU req','Pod Mem req'],
    ...POOL_ORDER.filter(id => pools[id].enabled).map(id => {
      const p = pools[id], r = poolResults[id];
      return [
        POOL_META[id].short,
        r.finalNodes,
        r.totalClusterVCPU,
        `${r.totalClusterMemGiB} GiB`,
        `${Math.max(r.allocCPUm,0)}m`,
        `${fix(Math.max(r.allocMemMiB,0)/1024)} GiB`,
        `${r.podAggrCPUm}m`,
        `${r.podAggrMemGiB} GiB`,
      ];
    }),
    ['Workers total', clusterAgg.workerNodes, clusterAgg.workerVCPU, `${clusterAgg.workerMemGiB} GiB`, '—','—', `${clusterAgg.totalPodsCPUm}m`, `${clusterAgg.totalPodsMemGiB} GiB`],
  ]});
  y += 16;

  // DaemonSet overhead per pool
  y = secHead(doc, 'DaemonSet overhead summary', y, C.purple);
  const dsCols = [{ w:130 },{ w:55 },{ w:65 },{ w:70 },{ w:65 },{ w:70 },{ w:60 }];
  y = table(doc, { x: margin, y, cols: dsCols, headerBg: C.purple, rows: [
    ['Pool','Sets/node','CPU/node','Mem/node','CPU total (all n)','Mem total (all n)','Pod slots used'],
    ...POOL_ORDER.filter(id => pools[id].enabled).map(id => {
      const p = pools[id], r = poolResults[id];
      return [
        POOL_META[id].label,
        p.dsCount,
        `${r.dsTotalCPUm}m`,
        `${r.dsTotalMemMiB} MiB`,
        `${r.dsTotalCPUm * r.finalNodes}m`,
        `${fix(r.dsTotalMemMiB * r.finalNodes / 1024)} GiB`,
        p.dsCount,
      ];
    }),
  ]});
  y += 16;

  // Node count derivation per pool
  y = secHead(doc, 'Node count derivation per pool', y, C.red);
  const derivCols = [{ w:100 },{ w:55 },{ w:55 },{ w:55 },{ w:55 },{ w:40 },{ w:55 },{ w:100 }];
  y = table(doc, { x: margin, y, cols: derivCols, headerBg: C.red, rows: [
    ['Pool','CPU nodes','Mem nodes','Base (N)','N+X+Surge','AZ n','Final nodes','Formula'],
    ...POOL_ORDER.filter(id => pools[id].enabled).map(id => {
      const p = pools[id], r = poolResults[id];
      const ft = p.failureTolerance || 0;
      const afterFt = fix((r.baseNodes + ft) * (1 + p.surgePct / 100), 1);
      return [
        POOL_META[id].short,
        r.nodes_needed_cpu !== undefined ? r.nodes_needed_cpu : '—',
        r.nodes_needed_memory !== undefined ? r.nodes_needed_memory : '—',
        r.baseNodes,
        afterFt,
        p.azCount,
        r.finalNodes,
        `(N+${ft})×(1+${p.surgePct}%) min(${p.minNodes})`,
      ];
    }),
  ]});
  y += 16;

  // Node Pool-wise breakdown (per node hardware configuration)
  const hasAnyBreakdown = POOL_ORDER.some(id => {
    const r = poolResults[id];
    return pools[id].enabled && r && r.nodePoolBreakdown && r.nodePoolBreakdown.length > 0;
  });
  if (hasAnyBreakdown) {
    if (y > 620) { doc.addPage(); y = 40; }
    y = secHead(doc, 'Node Pool-wise Worker Node Breakdown', y, C.teal);
    const npCols = [{ w:90 },{ w:110 },{ w:70 },{ w:40 },{ w:40 },{ w:40 },{ w:85 }];
    const npRows = [['Pool', 'Node Hardware', 'Selection', 'Profs', 'Pods', 'Nodes', 'vCPU / RAM']];
    const srcLabels = {
      inherit: 'Inherit',
      recommended: 'Recommended',
      'recommended-fallback': 'Recommended*',
      predefined: 'Pre-defined',
      custom: 'Custom',
    };
    POOL_ORDER.filter(id => pools[id].enabled).forEach(id => {
      const r = poolResults[id];
      if (!r || !r.nodePoolBreakdown) return;
      r.nodePoolBreakdown.forEach(group => {
        const source = group.hardware.source || 'inherit';
        npRows.push([
          POOL_META[id].label,
          group.hardware.label,
          srcLabels[source] || source,
          `${group.profileCount}`,
          `${group.totalPods}`,
          `${group.finalNodes}`,
          `${group.totalClusterVCPU}c / ${group.totalClusterMemGiB}G`,
        ]);
      });
    });
    y = table(doc, { x: margin, y, cols: npCols, headerBg: C.teal, rows: npRows });
    y += 6;

    // Selection Logic description block
    doc.font('Helvetica-Bold').fontSize(8).fillColor(C.muted).text('SELECTION LOGIC', margin, y);
    y += 12;
    doc.font('Helvetica').fontSize(7.5).fillColor(C.text);
    POOL_ORDER.filter(id => pools[id].enabled).forEach(id => {
      const r = poolResults[id];
      if (!r || !r.nodePoolBreakdown || r.nodePoolBreakdown.length === 0) return;
      if (y > 760) { doc.addPage(); y = 40; }
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor(POOL_META[id].color).text(POOL_META[id].label + ':', margin, y);
      y += 10;
      r.nodePoolBreakdown.forEach((group, gi) => {
        if (y > 760) { doc.addPage(); y = 40; }
        const line = `  Node Pool ${gi + 1}: ${group.hardware.label} (${group.nodeVCPU}vCPU/${group.nodeRamGiB}GiB) \u2192 ${group.finalNodes} nodes. ${group.hardware.reason || ''}`;
        doc.font('Helvetica').fontSize(7).fillColor(C.text).text(line, margin + 4, y, { width: contentW - 8 });
        y += 10;
      });
      // Formula: total = sum of all groups
      const formulaParts = r.nodePoolBreakdown.map(g => g.finalNodes).join(' + ');
      doc.font('Helvetica-Bold').fontSize(7).fillColor(C.muted).text(`  Total: ${formulaParts} = ${r.finalNodes} nodes`, margin + 4, y);
      y += 14;
    });
    y += 10;
  }

  // ── PAGE 4: Recommendations ──────────────────────────────────────────────
  doc.addPage();
  doc.rect(0, 0, pageW, 30).fill(C.bg);
  doc.font('Helvetica-Bold').fontSize(12).fillColor(C.text).text('Recommendations & Scheduling Configuration', margin, 10);
  y = 40;

  // All recommendations
  y = secHead(doc, 'Sizing recommendations', y);
  const recColors = { danger:C.red, warning:C.amber, info:C.blue, success:C.teal };
  const recBgs    = { danger:'#FFF0F0', warning:'#FFFBEB', info:'#EBF4FF', success:'#E1F5EE' };
  const recIcons  = { danger:'⚠', warning:'●', info:'→', success:'✓' };

  const allRecs = [];
  POOL_ORDER.forEach(id => {
    if (!pools[id].enabled) return;
    const p = pools[id], r = poolResults[id];
    if (r.isOverReserved)
      allRecs.push({ type:'danger',  text:`[${POOL_META[id].label}] Reservations exceed node capacity. Increase VM size or reduce reserved values.` });
    if (r.isPodExceedsNode && !r.isOverReserved) {
      const nodeVCPU = r.exceedingGroupNodeVCPU ?? p.nodeVCPU;
      const nodeRamGiB = r.exceedingGroupNodeRamGiB ?? p.nodeRamGiB;
      const allocCPUm = r.exceedingGroupAllocCPUm ?? r.allocCPUm;
      const allocMemMiB = r.exceedingGroupAllocMemMiB ?? r.allocMemMiB;
      const suggestion = r.suggestedVmLabel
        ? `Choose a node with at least ${r.suggestedVmVCPU} vCPU / ${r.suggestedVmRamGiB} GiB RAM, e.g. '${r.suggestedVmLabel}'.`
        : 'No standard VM profile can accommodate this pod; use a custom node size.';
      allRecs.push({ type:'danger', text:`[${POOL_META[id].label}] Pod profile '${r.exceedingProfileName}' requests ${r.exceedingProfileCPUm}m CPU / ${r.exceedingProfileMemMiB} MiB memory, but nodes (${nodeVCPU} vCPU / ${nodeRamGiB} GiB) only have ${allocCPUm}m / ${allocMemMiB} MiB allocatable. ${suggestion}` });
    } else if (!r.isPodExceedsNode && r.isLowDensity) {
      allRecs.push({ type:'warning', text:`[${POOL_META[id].label}] Low pod density (${r.podsPerNode}/node). Consider a larger VM or smaller pod requests.` });
    }
    if (r.bindingConstraint === 'CPU' && p.nodeVCPU < 16 && id !== 'system')
      allRecs.push({ type:'info',    text:`[${POOL_META[id].label}] CPU-bound. Consider compute-optimised VM template or cpu-intensive pool.` });
    if (r.bindingConstraint === 'Memory' && p.nodeRamGiB < 64 && id !== 'system')
      allRecs.push({ type:'info',    text:`[${POOL_META[id].label}] Memory-bound. Consider HiMem VM template or memory-intensive pool.` });
    if (!p.imagefsOk)
      allRecs.push({ type:'warning', text:`[${POOL_META[id].label}] imagefs not on separate disk. Mount /var/lib/containerd on a dedicated VMDK.` });
    if (r.qos === 'BestEffort' && id !== 'batch')
      allRecs.push({ type:'danger',  text:`[${POOL_META[id].label}] BestEffort QoS. Set CPU and memory requests on all production pods.` });
    if (p.azCount < 3 && !['system','batch'].includes(id))
      allRecs.push({ type:'warning', text:`[${POOL_META[id].label}] Fewer than 3 AZs. Production HA requires 3 zones minimum.` });
  });
  if (!cp.etcdSeparate)
    allRecs.push({ type:'danger', text:'[control-plane] etcd is not on a dedicated disk. File system contention can cause leader elections and API server timeouts.' });
  if (allRecs.length === 0)
    allRecs.push({ type:'success', text:'All pool configurations are within industry-recommended parameters. The cluster is ready for production deployment on vSphere / VCF.' });

  allRecs.forEach(rec => {
    if (y > 740) { doc.addPage(); y = 40; }
    const col = recColors[rec.type], bg = recBgs[rec.type];
    const textH = doc.heightOfString(rec.text, { width: contentW - 28, fontSize: 8 });
    const recH = Math.max(24, textH + 14);
    doc.rect(margin, y, contentW, recH).fill(bg).stroke(col + '40');
    doc.rect(margin, y, 3, recH).fill(col);
    doc.font('Helvetica-Bold').fontSize(8).fillColor(col).text(`${recIcons[rec.type]} ${rec.type.toUpperCase()}`, margin + 7, y + 6);
    doc.font('Helvetica').fontSize(8).fillColor(col).text(rec.text, margin + 7, y + 17, { width: contentW - 16 });
    y += recH + 5;
  });
  y = Math.max(y, 200) + 16;

  // Label selector reference
  y = secHead(doc, 'Node pool label selectors & scheduling reference', y, C.teal);
  const labelCols = [{ w:120 },{ w:160 },{ w:180 },{ w:55 }];
  y = table(doc, { x: margin, y, cols: labelCols, rows: [
    ['Pool', 'Node label selector', 'Taint / toleration', 'CPU:RAM'],
    ...POOL_ORDER.map(id => [
      POOL_META[id].label,
      `pool-type=${POOL_META[id].label.replace('-pool','')}`,
      POOL_META[id].taint,
      { system:'1:4', general:'1:4', cpuIntensive:'1:2', memoryIntensive:'1:8', ioIntensive:'1:4+NVMe', batch:'1:4' }[id],
    ]),
  ]});

  // ── Page footers ─────────────────────────────────────────────────────────
  const pages = doc.bufferedPageRange();
  for (let i = pages.start; i < pages.start + pages.count; i++) {
    doc.switchToPage(i);
    addPageFooter(doc, i + 1, pages.count, clusterName, env);
  }

  doc.end();
  return new Promise(resolve => doc.on('end', () => resolve(Buffer.concat(bufs))));
}

module.exports = { generateSizingReport };
