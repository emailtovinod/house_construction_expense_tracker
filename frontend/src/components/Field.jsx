import { useState } from 'react';

export function Tooltip({ text, children }) {
  const [vis, setVis] = useState(false);
  return (
    <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
      <span
        onMouseEnter={() => setVis(true)}
        onMouseLeave={() => setVis(false)}
        style={{ cursor: 'help', display: 'inline-flex', alignItems: 'center' }}
      >
        {children}
      </span>
      {vis && (
        <span style={{
          position: 'absolute', bottom: 'calc(100% + 6px)', left: 0,
          background: '#1a1f2e', color: '#e2e8f0', fontSize: 11,
          lineHeight: 1.5, borderRadius: 6, padding: '7px 10px',
          width: 240, zIndex: 100, pointerEvents: 'none',
          boxShadow: '0 4px 16px rgba(0,0,0,0.25)',
          whiteSpace: 'normal',
        }}>{text}</span>
      )}
    </span>
  );
}

export function Field({ label, desc, value, onChange, unit, type = 'number', min = 0, step, derived = false, wide = false, placeholder }) {
  return (
    <div className={`field-wrap${wide ? ' wide' : ''}`}>
      <div className="field-label-row">
        <span className="field-label">{label}</span>
        {desc && (
          <Tooltip text={desc}>
            <span className="info-icon">?</span>
          </Tooltip>
        )}
      </div>
      <div className="field-input-row">
        <input
          type={type}
          value={value}
          min={min}
          step={step}
          readOnly={derived}
          onChange={e => onChange && onChange(e.target.value)}
          className={`field-input${derived ? ' derived' : ''}`}
          placeholder={placeholder}
        />
        {unit && <span className="field-unit">{unit}</span>}
      </div>
    </div>
  );
}

export function CpuField({ label, desc, value, onChange, cpuUnit, onUnitChange }) {
  const millicores = cpuUnit === 'cores' ? ((parseFloat(value) || 0) * 1000) : (parseFloat(value) || 0);
  const coresVal = cpuUnit === 'm' ? ((parseFloat(value) || 0) / 1000) : (parseFloat(value) || 0);
  const conversionHint = value !== '' && !isNaN(parseFloat(value))
    ? (cpuUnit === 'm'
        ? `= ${coresVal % 1 === 0 ? coresVal.toFixed(0) : coresVal.toFixed(3)} cores`
        : `= ${millicores % 1 === 0 ? millicores.toFixed(0) : millicores.toFixed(1)}m`)
    : null;

  return (
    <div className="field-wrap">
      <div className="field-label-row">
        <span className="field-label">{label}</span>
        {desc && (
          <Tooltip text={desc}>
            <span className="info-icon">?</span>
          </Tooltip>
        )}
      </div>
      <div className="field-input-row">
        <input
          type="number"
          value={value}
          min={0}
          step={cpuUnit === 'cores' ? 0.1 : 1}
          onChange={e => onChange && onChange(e.target.value)}
          className="field-input"
          placeholder={cpuUnit === 'cores' ? 'e.g. 0.5' : 'e.g. 250'}
        />
        <div className="cpu-unit-toggle">
          <button
            className={`cpu-unit-btn${cpuUnit === 'm' ? ' active' : ''}`}
            onClick={() => onUnitChange('m')}
            title="Millicores (e.g. 250m, 500m, 1000m)"
          >m</button>
          <button
            className={`cpu-unit-btn${cpuUnit === 'cores' ? ' active' : ''}`}
            onClick={() => onUnitChange('cores')}
            title="CPU cores (e.g. 0.25, 0.5, 1, 2)"
          >cores</button>
        </div>
      </div>
      {conversionHint && (
        <span className="field-conversion-hint">{conversionHint}</span>
      )}
    </div>
  );
}

export function MemoryField({ label, desc, value, onChange, memUnit, onUnitChange }) {
  const mib = memUnit === 'GiB' ? ((parseFloat(value) || 0) * 1024) : (parseFloat(value) || 0);
  const gib = memUnit === 'MiB' ? ((parseFloat(value) || 0) / 1024) : (parseFloat(value) || 0);
  const conversionHint = value !== '' && !isNaN(parseFloat(value))
    ? (memUnit === 'MiB'
        ? `= ${gib % 1 === 0 ? gib.toFixed(0) : gib.toFixed(2)} GiB`
        : `= ${mib % 1 === 0 ? mib.toFixed(0) : mib.toFixed(1)} MiB`)
    : null;

  return (
    <div className="field-wrap">
      <div className="field-label-row">
        <span className="field-label">{label}</span>
        {desc && (
          <Tooltip text={desc}>
            <span className="info-icon">?</span>
          </Tooltip>
        )}
      </div>
      <div className="field-input-row">
        <input
          type="number"
          value={value}
          min={0}
          step={memUnit === 'GiB' ? 0.1 : 1}
          onChange={e => onChange && onChange(e.target.value)}
          className="field-input"
          placeholder={memUnit === 'GiB' ? 'e.g. 1' : 'e.g. 512'}
        />
        <div className="cpu-unit-toggle">
          <button
            className={`cpu-unit-btn${memUnit === 'MiB' ? ' active' : ''}`}
            onClick={() => onUnitChange('MiB')}
            title="Mebibytes (e.g. 256, 512, 1024)"
          >MiB</button>
          <button
            className={`cpu-unit-btn${memUnit === 'GiB' ? ' active' : ''}`}
            onClick={() => onUnitChange('GiB')}
            title="Gibibytes (e.g. 0.5, 1, 2)"
          >GiB</button>
        </div>
      </div>
      {conversionHint && (
        <span className="field-conversion-hint">{conversionHint}</span>
      )}
    </div>
  );
}

export function ToggleField({ label, desc, value, onChange }) {
  return (
    <div className="field-wrap">
      <div className="field-label-row">
        <span className="field-label">{label}</span>
        {desc && <Tooltip text={desc}><span className="info-icon">?</span></Tooltip>}
      </div>
      <div className="toggle-row">
        {['Yes', 'No'].map(opt => {
          const active = (opt === 'Yes' && value) || (opt === 'No' && !value);
          return (
            <button
              key={opt}
              onClick={() => onChange(opt === 'Yes')}
              className={`toggle-btn${active ? ' active' : ''}`}
            >{opt}</button>
          );
        })}
      </div>
    </div>
  );
}

export function SubSection({ accent, title, subtitle }) {
  return (
    <div className="subsection-head">
      <div className="subsection-accent" style={{ background: accent }} />
      <span className="subsection-title">{title}</span>
      {subtitle && <span className="subsection-sub">{subtitle}</span>}
    </div>
  );
}

export function SectionCard({ id, title, tag, accent, open, onToggle, children }) {
  return (
    <div className="section-card" id={id} style={{ borderLeftColor: accent }}>
      <button className="section-header" onClick={onToggle}>
        <div className="section-header-left">
          <span className="section-dot" style={{ background: accent }} />
          <span className="section-title">{title}</span>
          {tag && <span className="section-tag">{tag}</span>}
        </div>
        <span className={`chevron${open ? ' open' : ''}`}>›</span>
      </button>
      {open && <div className="section-body">{children}</div>}
    </div>
  );
}
