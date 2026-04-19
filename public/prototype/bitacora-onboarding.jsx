// Bitácora — app funcional
// Onboarding → Home → Grabar → Transcribir → Informe

const { useState, useEffect, useRef } = React;

// ═══════════════════════════════════════════════════════════
// SCREEN: Onboarding
// ═══════════════════════════════════════════════════════════
function Onboarding({ onDone }) {
  const [step, setStep] = useState(0);
  const [provider, setProvider] = useState('anthropic');
  const [apiKey, setApiKey] = useState('');
  const [psi, setPsi] = useState({ name: '', license: '' });
  const [testing, setTesting] = useState(false);
  const [testErr, setTestErr] = useState('');

  const saveAndContinue = async () => {
    setTesting(true); setTestErr('');
    const ok = await testApiKey(provider, apiKey);
    setTesting(false);
    if (!ok) { setTestErr('No pudimos conectar. Revisá la key.'); return; }
    store.set('bitacora.config', { provider, apiKey, psi, createdAt: Date.now() });
    onDone();
  };

  const steps = [
    // Step 0: welcome
    <div key="0">
      <div style={{ fontFamily: F.serif, fontSize: 40, lineHeight: 1.05, color: C.ink, letterSpacing: -1 }}>
        Bitácora
      </div>
      <div style={{ fontFamily: F.sans, fontSize: 14, color: C.soft, marginTop: 4, letterSpacing: 2, textTransform: 'uppercase' }}>
        cuaderno de voz · open source
      </div>
      <div style={{ fontFamily: F.serif, fontSize: 22, lineHeight: 1.35, color: C.ink, marginTop: 32 }}>
        Grabá lo que quieras. Nosotros lo organizamos para que lo lleves a tu sesión.
      </div>
      <div style={{ fontFamily: F.sans, fontSize: 15, color: C.soft, marginTop: 16, lineHeight: 1.6 }}>
        Esta app <b style={{ color: C.ink }}>no es terapia</b>. Es un cuaderno de voz para aprovechar mejor el tiempo con tu psicólogo/a.
      </div>
      <Card style={{ marginTop: 24, background: C.accentSoft, boxShadow: 'none' }}>
        <div style={{ fontSize: 13, color: C.accent, fontFamily: F.sans, lineHeight: 1.5 }}>
          <b>🔒 Privacidad radical:</b> tus audios nunca pasan por nuestros servidores. Tu API key queda sólo en tu dispositivo.
        </div>
      </Card>
      <div style={{ marginTop: 28 }}>
        <Btn size="lg" onClick={() => setStep(1)} style={{ width: '100%' }}>
          Empezar
        </Btn>
      </div>
    </div>,

    // Step 1: psi
    <div key="1">
      <div style={{ fontSize: 13, color: C.muted, letterSpacing: 2, textTransform: 'uppercase' }}>Paso 1 de 3</div>
      <div style={{ fontFamily: F.serif, fontSize: 28, color: C.ink, marginTop: 8, lineHeight: 1.15 }}>
        ¿Tenés psicólogo/a?
      </div>
      <div style={{ fontFamily: F.sans, fontSize: 14, color: C.soft, marginTop: 8, lineHeight: 1.6 }}>
        Sin un profesional con quien compartir el informe, esta app no tiene sentido.
      </div>
      <div style={{ marginTop: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label style={{ fontSize: 13, color: C.soft, fontFamily: F.sans }}>Nombre</label>
        <input
          value={psi.name}
          onChange={e => setPsi({ ...psi, name: e.target.value })}
          placeholder="Dra. María López"
          style={{
            padding: '12px 14px', fontSize: 15, borderRadius: 10,
            border: `1px solid ${C.line}`, fontFamily: F.sans,
            outline: 'none',
          }}
        />
        <label style={{ fontSize: 13, color: C.soft, fontFamily: F.sans, marginTop: 6 }}>Matrícula (opcional)</label>
        <input
          value={psi.license}
          onChange={e => setPsi({ ...psi, license: e.target.value })}
          placeholder="M.N. 45291"
          style={{
            padding: '12px 14px', fontSize: 15, borderRadius: 10,
            border: `1px solid ${C.line}`, fontFamily: F.sans,
            outline: 'none',
          }}
        />
      </div>
      <div style={{ marginTop: 28, display: 'flex', gap: 8 }}>
        <Btn variant="ghost" onClick={() => setStep(0)}>← Volver</Btn>
        <Btn onClick={() => setStep(2)} disabled={!psi.name} style={{ flex: 1 }}>Continuar</Btn>
      </div>
      <div style={{ marginTop: 16, fontSize: 12, color: C.muted, textAlign: 'center' }}>
        ¿Aún no tenés uno? <u style={{ cursor: 'pointer' }}>Buscar profesional</u>
      </div>
    </div>,

    // Step 2: API key
    <div key="2">
      <div style={{ fontSize: 13, color: C.muted, letterSpacing: 2, textTransform: 'uppercase' }}>Paso 2 de 3</div>
      <div style={{ fontFamily: F.serif, fontSize: 28, color: C.ink, marginTop: 8, lineHeight: 1.15 }}>
        Conectá tu IA
      </div>
      <div style={{ fontFamily: F.sans, fontSize: 14, color: C.soft, marginTop: 8, lineHeight: 1.6 }}>
        Bitácora no cobra suscripción. Usás tu propia API key y pagás directo al proveedor (normalmente &lt; $2 USD/mes).
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 20, flexWrap: 'wrap' }}>
        {[
          { id: 'openrouter', name: 'OpenRouter', sub: '1 key · 100+ modelos · recomendado' },
          { id: 'anthropic', name: 'Claude', sub: 'Anthropic directo' },
          { id: 'openai', name: 'GPT-4', sub: 'OpenAI · + transcripción' },
        ].map(p => (
          <div key={p.id} onClick={() => setProvider(p.id)}
            style={{
              flex: '1 1 calc(33% - 8px)', minWidth: 120,
              padding: 14, borderRadius: 10,
              border: `1.5px solid ${provider === p.id ? C.ink : C.line}`,
              background: provider === p.id ? C.ink : C.paper,
              color: provider === p.id ? C.paper : C.ink,
              cursor: 'pointer', fontFamily: F.sans,
            }}>
            <div style={{ fontWeight: 600, fontSize: 15 }}>{p.name}</div>
            <div style={{ fontSize: 11, opacity: 0.7, marginTop: 2 }}>{p.sub}</div>
          </div>
        ))}
      </div>

      {provider === 'anthropic' && (
        <div style={{ marginTop: 12, fontSize: 12, color: C.warn, fontFamily: F.sans, lineHeight: 1.5 }}>
          ⚠ Para transcribir audio necesitás también una key de OpenAI (Whisper). Podés cargarla después en settings.
        </div>
      )}
      {provider === 'openrouter' && (
        <div style={{ marginTop: 12, fontSize: 12, color: C.accent, fontFamily: F.sans, lineHeight: 1.5 }}>
          ✓ Con OpenRouter accedés a Claude, GPT, Gemini, Llama con una sola key. Para transcribir audio igual necesitás una key de OpenAI (Whisper) — podés agregarla en settings.
        </div>
      )}

      <label style={{ fontSize: 13, color: C.soft, fontFamily: F.sans, marginTop: 20, display: 'block' }}>API key</label>
      <input
        type="password"
        value={apiKey}
        onChange={e => setApiKey(e.target.value)}
        placeholder={
          provider === 'anthropic' ? 'sk-ant-...'
          : provider === 'openrouter' ? 'sk-or-v1-...'
          : 'sk-...'
        }
        style={{
          width: '100%', boxSizing: 'border-box',
          padding: '12px 14px', fontSize: 14, borderRadius: 10,
          border: `1px solid ${C.line}`, fontFamily: F.mono,
          marginTop: 6, outline: 'none',
        }}
      />
      {testErr && (
        <div style={{ color: C.danger, fontSize: 13, marginTop: 10, fontFamily: F.sans }}>{testErr}</div>
      )}

      <div style={{ marginTop: 14, fontSize: 12, color: C.muted, lineHeight: 1.6 }}>
        ¿No tenés una?{' '}
        <a href={
          provider === 'anthropic' ? 'https://console.anthropic.com/settings/keys'
          : provider === 'openrouter' ? 'https://openrouter.ai/keys'
          : 'https://platform.openai.com/api-keys'
        }
          target="_blank" rel="noopener" style={{ color: C.accent }}>
          Obtener key de {provider === 'anthropic' ? 'Anthropic' : provider === 'openrouter' ? 'OpenRouter' : 'OpenAI'} →
        </a>
      </div>

      <div style={{ marginTop: 28, display: 'flex', gap: 8 }}>
        <Btn variant="ghost" onClick={() => setStep(1)}>← Volver</Btn>
        <Btn onClick={saveAndContinue} disabled={!apiKey || testing} style={{ flex: 1 }}>
          {testing ? 'Probando...' : 'Conectar y continuar'}
        </Btn>
      </div>
    </div>,
  ];

  return (
    <div style={{
      minHeight: '100vh', background: C.bg,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: 20,
    }}>
      <Card style={{ maxWidth: 440, width: '100%' }} pad={32}>
        {steps[step]}
      </Card>
    </div>
  );
}

Object.assign(window, { Onboarding });
