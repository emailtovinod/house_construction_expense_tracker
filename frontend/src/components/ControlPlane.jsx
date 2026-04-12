import { Field, ToggleField, SectionCard } from './Field';

const REPLICA_GUIDANCE = {
  1: 'Development / Test only. No etcd HA — single point of failure. Not for production.',
  3: 'Production standard. Tolerates 1 control plane failure. etcd quorum: 2 of 3 must survive.',
  5: 'Large clusters (250+ workers). Tolerates 2 control plane failures. etcd quorum: 3 of 5.',
};

const SIZE_GUIDANCE = [
  { range: '1–5 workers',     vcpu: 2,  ram: 4,  etcd: '20 SSD'  },
  { range: '6–20 workers',    vcpu: 4,  ram: 8,  etcd: '40 SSD'  },
  { range: '21–100 workers',  vcpu: 8,  ram: 16, etcd: '100 SSD' },
  { range: '101–250 workers', vcpu: 16, ram: 32, etcd: '200 SSD' },
  { range: '250–500 workers', vcpu: 32, ram: 64, etcd: '300 NVMe' },
];

export default function ControlPlane({ cp, setCpField, setCpNum, open, onToggle, workerNodes, suggested }) {
  const totalVCPU   = cp.replicas * cp.vcpu;
  const totalMemGiB = cp.replicas * cp.ramGiB;
  const totalDiskGiB = cp.replicas * cp.etcdDiskGiB;
  const suggestsDiff = suggested.replicas !== cp.replicas || suggested.vcpu !== cp.vcpu || suggested.ramGiB !== cp.ramGiB || suggested.etcdDiskGiB !== cp.etcdDiskGiB;

  return (
    <SectionCard
      id="control-plane"
      title="Control plane configuration"
      tag="etcd · API server · scheduler · controller-manager"
      accent="#185FA5"
      open={open}
      onToggle={onToggle}
    >
      {/* Sizing guidance table */}
      <div className="cp-guidance-table">
        <div className="cp-guidance-title">Control plane sizing guide</div>
        <div className="cp-guidance-grid cp-guidance-grid-5">
          {SIZE_GUIDANCE.map(g => (
            <div key={g.range} className="cp-guidance-cell">
              <div className="cp-guidance-range">{g.range}</div>
              <div className="cp-guidance-spec">{g.vcpu} vCPU · {g.ram} GB · {g.etcd} etcd</div>
            </div>
          ))}
        </div>
      </div>

      {/* Auto-suggestion banner — only shown after at least one pool is calculated */}
      {suggestsDiff && workerNodes > 0 && (
        <div className="cp-suggestion">
          <span className="cp-suggestion-icon">→</span>
          <span>Based on <strong>{workerNodes} worker nodes</strong>, suggested: <strong>{suggested.replicas} replicas · {suggested.vcpu} vCPU · {suggested.ramGiB} GiB RAM · {suggested.etcdDiskGiB} GiB etcd</strong></span>
          <button className="cp-apply-btn"
            onClick={() => {
              setCpField('replicas', suggested.replicas);
              setCpNum('vcpu', suggested.vcpu);
              setCpNum('ramGiB', suggested.ramGiB);
              setCpNum('etcdDiskGiB', suggested.etcdDiskGiB);
            }}>Apply suggestion</button>
        </div>
      )}

      {/* Replicas selector */}
      <div className="cp-replicas-row">
        <div className="field-label-row" style={{ marginBottom: 8 }}>
          <span className="field-label">Control plane replicas</span>
        </div>
        <div className="cp-replicas-btns">
          {[1, 3, 5].map(n => (
            <button key={n}
              className={`cp-replica-btn${cp.replicas === n ? ' active' : ''}`}
              onClick={() => setCpField('replicas', n)}>
              <span className="cp-replica-num">{n}</span>
              <span className="cp-replica-label">{n === 1 ? 'Dev/Test' : n === 3 ? 'Production' : 'Large cluster'}</span>
            </button>
          ))}
        </div>
        <div className="cp-replica-guide">{REPLICA_GUIDANCE[cp.replicas]}</div>
      </div>

      {/* Per-node specs */}
      <div className="field-grid-3" style={{ marginTop: 14 }}>
        <Field label="vCPU per control plane node"
          desc="API server is the dominant consumer under load. Scheduler and controller-manager are CPU-light. Scale with worker node count."
          value={cp.vcpu} onChange={v => setCpNum('vcpu', v)} unit="cores" />
        <Field label="Memory per control plane node"
          desc="etcd keeps all cluster state in memory. API server caches are memory-intensive at scale. At 500+ workers, watch for cache pressure."
          value={cp.ramGiB} onChange={v => setCpNum('ramGiB', v)} unit="GiB" />
        <Field label="Root disk per node"
          desc="OS disk for the control plane VM. Separate from etcd disk. Min 100 GiB for OS + logs + kubeadm state."
          value={cp.rootDiskGiB} onChange={v => setCpNum('rootDiskGiB', v)} unit="GiB" />
      </div>

      {/* etcd */}
      <div style={{ marginTop: 14 }}>
        <div className="subsection-head">
          <div className="subsection-accent" style={{ background: '#185FA5' }} />
          <span className="subsection-title">etcd storage</span>
          <span className="subsection-sub">— dedicated SSD-backed VMDK required · IOPS-critical</span>
        </div>
        <div className="field-grid-2">
          <Field label="etcd disk size per node"
            desc="etcd is extremely IOPS-sensitive. Must be SSD-backed. Rule of thumb: 100 GiB minimum. At 500+ workers with many CRDs, etcd can grow to 8 GB of data. HDD causes API server timeouts and cascading failures."
            value={cp.etcdDiskGiB} onChange={v => setCpNum('etcdDiskGiB', v)} unit="GiB" />
          <ToggleField label="etcd on dedicated disk"
            desc="Mount etcd data directory (/var/lib/etcd) on an isolated vSphere VMDK separate from the OS disk. Prevents OS I/O from starving etcd fsync operations. Critical for production stability."
            value={cp.etcdSeparate} onChange={v => setCpField('etcdSeparate', v)} />
        </div>
        {!cp.etcdSeparate && (
          <div className="cp-etcd-warn">
            <span>⚠</span>
            <span>etcd on the OS disk is not recommended for production. File system contention from OS writes can delay etcd fsync, triggering leader elections and API server timeouts.</span>
          </div>
        )}
      </div>

      {/* Control plane totals */}
      <div className="cp-totals">
        <div className="cp-totals-title">Control plane cluster totals</div>
        <div className="cp-totals-grid">
          {[
            ['Nodes', cp.replicas, 'control plane VMs'],
            ['Total vCPU', totalVCPU, `${cp.replicas} × ${cp.vcpu} cores`],
            ['Total memory', `${totalMemGiB} GiB`, `${cp.replicas} × ${cp.ramGiB} GiB`],
            ['etcd disk total', `${totalDiskGiB} GiB`, `${cp.replicas} × ${cp.etcdDiskGiB} GiB SSD`],
          ].map(([l, v, s]) => (
            <div key={l} className="cp-totals-cell">
              <div className="cp-totals-label">{l}</div>
              <div className="cp-totals-val">{v}</div>
              <div className="cp-totals-sub">{s}</div>
            </div>
          ))}
        </div>
      </div>
    </SectionCard>
  );
}
