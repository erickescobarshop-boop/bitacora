// Bitácora — estilos compartidos y helpers
// Sistema visual: cuaderno/agenda, no wellness. Serio, cálido, profesional.

const C = {
  bg: '#faf7f2',
  paper: '#ffffff',
  ink: '#1a1a1a',
  soft: '#5a5650',
  muted: '#9a958d',
  line: '#e8e4dd',
  accent: '#2d5f3f',       // verde bosque — serio
  accentSoft: '#e8efe9',
  warn: '#c2410c',
  danger: '#b91c1c',
  yellow: '#fef3c7',
};

const F = {
  sans: '"Inter", -apple-system, system-ui, sans-serif',
  serif: '"Fraunces", "Georgia", serif',
  mono: '"JT Mono", "SF Mono", ui-monospace, monospace',
};

// Botón primario reutilizable
const Btn = ({ children, onClick, variant = 'primary', size = 'md', style = {}, disabled }) => {
  const base = {
    border: 'none', borderRadius: 10, cursor: disabled ? 'not-allowed' : 'pointer',
    fontFamily: F.sans, fontWeight: 600, letterSpacing: -0.1,
    transition: 'transform .06s ease, opacity .15s ease',
    opacity: disabled ? 0.4 : 1,
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
  };
  const sizes = {
    sm: { padding: '8px 14px', fontSize: 13 },
    md: { padding: '12px 20px', fontSize: 15 },
    lg: { padding: '16px 28px', fontSize: 17 },
  };
  const variants = {
    primary: { background: C.ink, color: C.paper },
    secondary: { background: C.paper, color: C.ink, boxShadow: `inset 0 0 0 1px ${C.line}` },
    ghost: { background: 'transparent', color: C.soft },
    accent: { background: C.accent, color: C.paper },
    danger: { background: 'transparent', color: C.danger, boxShadow: `inset 0 0 0 1px ${C.danger}` },
  };
  return (
    <button
      onClick={disabled ? null : onClick} disabled={disabled}
      style={{ ...base, ...sizes[size], ...variants[variant], ...style }}
      onMouseDown={e => !disabled && (e.currentTarget.style.transform = 'scale(0.98)')}
      onMouseUp={e => (e.currentTarget.style.transform = 'scale(1)')}
      onMouseLeave={e => (e.currentTarget.style.transform = 'scale(1)')}
    >
      {children}
    </button>
  );
};

const Card = ({ children, style = {}, pad = 20 }) => (
  <div style={{
    background: C.paper,
    borderRadius: 14,
    boxShadow: `0 1px 2px rgba(0,0,0,0.03), 0 0 0 1px ${C.line}`,
    padding: pad,
    ...style,
  }}>{children}</div>
);

const Divider = ({ my = 16 }) => (
  <div style={{ height: 1, background: C.line, margin: `${my}px 0` }} />
);

const Badge = ({ children, color = 'neutral' }) => {
  const colors = {
    neutral: { bg: C.line, fg: C.soft },
    accent: { bg: C.accentSoft, fg: C.accent },
    warn: { bg: '#fef3c7', fg: '#92400e' },
    danger: { bg: '#fee2e2', fg: C.danger },
  };
  const c = colors[color];
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      background: c.bg, color: c.fg,
      padding: '2px 8px', borderRadius: 999,
      fontSize: 11, fontWeight: 600, letterSpacing: 0.1,
      fontFamily: F.sans,
    }}>{children}</span>
  );
};

// localStorage wrapper
const store = {
  get: (k, def) => {
    try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; }
    catch { return def; }
  },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
  del: (k) => localStorage.removeItem(k),
};

// ID generator
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// Format helpers
const fmtDur = (s) => {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
};
const fmtDate = (ts) => {
  const d = new Date(ts);
  const dias = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  return `${dias[d.getDay()]} ${d.getDate()} ${meses[d.getMonth()]}`;
};
const fmtTime = (ts) => {
  const d = new Date(ts);
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
};

Object.assign(window, { C, F, Btn, Card, Divider, Badge, store, uid, fmtDur, fmtDate, fmtTime });
