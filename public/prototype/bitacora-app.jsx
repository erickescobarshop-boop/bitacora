// Bitácora — Recorder + Home + Report screens
const { useState: uS, useEffect: uE, useRef: uR } = React;

// ═══════════════════════════════════════════════════════════
// RECORDER
// ═══════════════════════════════════════════════════════════
function Recorder({ onDone, onCancel }) {
  const [state, setState] = uS('idle'); // idle | recording | processing
  const [time, setTime] = uS(0);
  const [levels, setLevels] = uS(Array(40).fill(0.1));
  const [errorMsg, setErrorMsg] = uS('');
  const [transcribing, setTranscribing] = uS(false);
  const [modelProgress, setModelProgress] = uS(null); // 0..100 during download
  const [transcribeMode, setTranscribeMode] = uS(''); // 'local' | 'cloud' | ''

  const mediaRef = uR(null);
  const chunksRef = uR([]);
  const audioCtxRef = uR(null);
  const analyserRef = uR(null);
  const rafRef = uR(null);
  const streamRef = uR(null);
  const startedAtRef = uR(null);

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // audio analyser
      const ac = new AudioContext();
      const src = ac.createMediaStreamSource(stream);
      const analyser = ac.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      audioCtxRef.current = ac;
      analyserRef.current = analyser;

      // Pick the best mime type the browser actually supports. iOS Safari
      // rejects audio/webm and defaults to audio/mp4, so we probe instead
      // of hardcoding a format the recorder might silently drop.
      const mimeCandidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4;codecs=mp4a.40.2',
        'audio/mp4',
        'audio/aac',
      ];
      let chosenMime = '';
      for (const m of mimeCandidates) {
        if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.(m)) {
          chosenMime = m; break;
        }
      }
      const rec = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = e => e.data.size > 0 && chunksRef.current.push(e.data);
      rec.onstop = async () => {
        const actualMime = rec.mimeType || chosenMime || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: actualMime });
        const duration = (Date.now() - startedAtRef.current) / 1000;
        setTranscribing(true);
        try {
          const cfg = store.get('bitacora.config');
          const oaiKey = cfg.provider === 'openai' ? cfg.apiKey : (cfg.openaiKey || null);

          // Default: prefer cloud (OpenAI Whisper large-v3) when the user
          // has a key — that's the high-quality path they paid for. Fall
          // back to on-device tiny only if there's no key, or if the user
          // explicitly set cfg.transcribe === 'local'.
          const preferLocal = cfg.transcribe === 'local' || !oaiKey;
          let result = null;

          const tryLocal = async () => {
            setTranscribeMode('local');
            const r = await transcribeLocally(blob, (pct) => setModelProgress(pct));
            setModelProgress(null);
            return r;
          };

          const tryCloud = async () => {
            if (!oaiKey) throw new Error('Falta una API key de OpenAI para la transcripción cloud.');
            setTranscribeMode('cloud');
            return await transcribeWithOpenAI(blob, oaiKey);
          };

          if (preferLocal) {
            try {
              result = await tryLocal();
            } catch (localErr) {
              console.warn('Local Whisper failed, trying cloud', localErr);
              if (oaiKey) {
                try { result = await tryCloud(); }
                catch (cloudErr) { throw localErr; }
              } else {
                throw localErr;
              }
            }
          } else {
            try {
              result = await tryCloud();
            } catch (cloudErr) {
              console.warn('Cloud Whisper failed, trying local', cloudErr);
              try { result = await tryLocal(); }
              catch (localErr) { throw cloudErr; }
            }
          }

          const entry = {
            id: uid(), createdAt: Date.now(),
            duration: result.duration || duration,
            audioBlob: blob,
            text: result.text, segments: result.segments || [],
            status: 'ready',
            transcribedBy: transcribeMode || 'local',
          };
          saveEntry(entry);
          onDone(entry);
        } catch (err) {
          setErrorMsg(err.message || 'Error al transcribir');
          setTranscribing(false);
          setModelProgress(null);
          setState('idle');
        }
      };

      // Flush a chunk every second so long recordings don't hinge on a
      // single ondataavailable at stop time — safer across browsers.
      rec.start(1000);
      mediaRef.current = rec;
      startedAtRef.current = Date.now();
      setState('recording');
      tickLevel();
      tickTime();
    } catch (err) {
      setErrorMsg('No pudimos acceder al micrófono. ' + (err.message || ''));
    }
  };

  const tickTime = () => {
    const iv = setInterval(() => {
      if (!startedAtRef.current) { clearInterval(iv); return; }
      setTime((Date.now() - startedAtRef.current) / 1000);
    }, 100);
  };

  const tickLevel = () => {
    if (!analyserRef.current) return;
    const data = new Uint8Array(analyserRef.current.frequencyBinCount);
    const loop = () => {
      analyserRef.current.getByteFrequencyData(data);
      const avg = data.slice(0, 32).reduce((a, b) => a + b, 0) / 32 / 255;
      setLevels(prev => [...prev.slice(1), Math.max(0.1, avg * 1.5)]);
      rafRef.current = requestAnimationFrame(loop);
    };
    loop();
  };

  const stop = () => {
    if (mediaRef.current && mediaRef.current.state === 'recording') {
      mediaRef.current.stop();
    }
    streamRef.current?.getTracks().forEach(t => t.stop());
    cancelAnimationFrame(rafRef.current);
    startedAtRef.current = null;
    setState('processing');
  };

  const cancel = () => {
    if (mediaRef.current && mediaRef.current.state === 'recording') {
      mediaRef.current.onstop = null;
      mediaRef.current.stop();
    }
    streamRef.current?.getTracks().forEach(t => t.stop());
    cancelAnimationFrame(rafRef.current);
    onCancel();
  };

  uE(() => () => { streamRef.current?.getTracks().forEach(t => t.stop()); cancelAnimationFrame(rafRef.current); }, []);

  return (
    <div style={{
      minHeight: '100vh', background: '#1f1d1a', color: C.paper,
      display: 'flex', flexDirection: 'column',
      padding: 32, boxSizing: 'border-box',
      fontFamily: F.sans,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ fontSize: 12, letterSpacing: 2, textTransform: 'uppercase', opacity: 0.5 }}>
          {state === 'idle' && 'listo para grabar'}
          {state === 'recording' && '● registrando'}
          {state === 'processing' && (transcribing ? 'transcribiendo...' : 'procesando...')}
        </div>
        <Btn variant="ghost" size="sm" onClick={cancel} style={{ color: 'rgba(255,255,255,0.6)' }}>
          ✕ salir
        </Btn>
      </div>

      {errorMsg && (
        <div style={{
          marginTop: 20, padding: 14, background: 'rgba(185,28,28,0.2)',
          border: '1px solid rgba(239,68,68,0.4)', borderRadius: 10,
          fontSize: 13, lineHeight: 1.5,
        }}>{errorMsg}</div>
      )}

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: 40 }}>
        {state === 'idle' && (
          <>
            <div style={{ fontFamily: F.serif, fontSize: 32, textAlign: 'center', lineHeight: 1.25, maxWidth: 360 }}>
              Decí lo que quieras. Tomate tu tiempo.
            </div>
            <button onClick={start} style={{
              width: 140, height: 140, borderRadius: '50%',
              background: '#dc2626', border: 'none', cursor: 'pointer',
              boxShadow: '0 0 0 8px rgba(220,38,38,0.15), 0 0 0 16px rgba(220,38,38,0.08)',
              transition: 'transform .1s ease',
            }}
            onMouseDown={e => e.currentTarget.style.transform = 'scale(0.95)'}
            onMouseUp={e => e.currentTarget.style.transform = 'scale(1)'}
            onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
            >
              <div style={{ width: 48, height: 48, borderRadius: '50%', background: C.paper, margin: 'auto' }} />
            </button>
            <div style={{ fontSize: 13, opacity: 0.5 }}>tocá para empezar</div>
          </>
        )}

        {state === 'recording' && (
          <>
            <div style={{ fontFamily: F.serif, fontSize: 56, fontWeight: 300, letterSpacing: 1 }}>
              {fmtDur(time)}
            </div>
            <div style={{ display: 'flex', gap: 3, alignItems: 'center', height: 120 }}>
              {levels.map((l, i) => (
                <div key={i} style={{
                  width: 4, borderRadius: 2,
                  height: Math.max(4, l * 100),
                  background: C.paper, opacity: 0.3 + l * 0.7,
                  transition: 'height .05s linear',
                }} />
              ))}
            </div>
            <button onClick={stop} style={{
              width: 96, height: 96, borderRadius: '50%',
              background: C.paper, border: 'none', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <div style={{ width: 28, height: 28, borderRadius: 6, background: '#1f1d1a' }} />
            </button>
            <div style={{ fontSize: 13, opacity: 0.5 }}>tocá para terminar</div>
          </>
        )}

        {state === 'processing' && (
          <>
            <div style={{
              width: 60, height: 60, borderRadius: '50%',
              border: `3px solid rgba(255,255,255,0.1)`,
              borderTopColor: C.paper,
              animation: 'spin 1s linear infinite',
            }} />
            <div style={{ fontFamily: F.serif, fontSize: 22, textAlign: 'center' }}>
              {modelProgress !== null
                ? 'descargando modelo...'
                : transcribing
                  ? 'transcribiendo tu audio...'
                  : 'procesando...'}
            </div>
            {modelProgress !== null ? (
              <div style={{ width: 260, maxWidth: '80%' }}>
                <div style={{
                  height: 6, borderRadius: 3, background: 'rgba(255,255,255,0.12)',
                  overflow: 'hidden',
                }}>
                  <div style={{
                    width: `${modelProgress}%`, height: '100%',
                    background: C.paper, transition: 'width .15s ease',
                  }} />
                </div>
                <div style={{ fontSize: 11, opacity: 0.55, textAlign: 'center', marginTop: 10, lineHeight: 1.5 }}>
                  Primera vez: ~75 MB. Se guarda local y las próximas grabaciones transcriben al toque, sin internet.
                </div>
              </div>
            ) : (
              <div style={{ fontSize: 12, opacity: 0.5, textAlign: 'center', maxWidth: 300, lineHeight: 1.5 }}>
                {transcribeMode === 'cloud'
                  ? 'usando OpenAI Whisper (cloud). el audio se envía una vez a tu provider.'
                  : 'transcripción on-device — el audio no sale del teléfono.'}
              </div>
            )}
          </>
        )}
      </div>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

function saveEntry(entry) {
  // Metadata + transcript go to localStorage; the audio Blob lives in
  // IndexedDB keyed by entry.id so it survives reloads and Safari restarts.
  const { audioUrl, audioBlob, ...safe } = entry;
  const entries = store.get('bitacora.entries', []);
  entries.unshift(safe);
  store.set('bitacora.entries', entries);
  if (audioBlob) {
    idbPutBlob(entry.id, audioBlob).catch(err =>
      console.warn('IDB put failed — audio will be session-only', err)
    );
  }
}

// ═══════════════════════════════════════════════════════════
// HOME
// ═══════════════════════════════════════════════════════════
function Home({ onRecord, onReport, onEntry, onSettings }) {
  const entries = store.get('bitacora.entries', []);
  const cfg = store.get('bitacora.config', {});
  const thisWeek = entries.filter(e => Date.now() - e.createdAt < 7 * 24 * 3600 * 1000);
  const totalMin = Math.round(thisWeek.reduce((a, b) => a + (b.duration || 0), 0) / 60);

  return (
    <div style={{ minHeight: '100vh', background: C.bg, fontFamily: F.sans }}>
      <div style={{ maxWidth: 640, margin: '0 auto', padding: '32px 20px 80px' }}>
        {/* psi header */}
        <Card pad={14} style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 40, height: 40, borderRadius: '50%', background: C.accentSoft,
              color: C.accent, display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontWeight: 700, fontSize: 15,
            }}>
              {cfg.psi?.name?.split(' ').map(s => s[0]).slice(0, 2).join('').toUpperCase() || '··'}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 11, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>Tu psi</div>
              <div style={{ fontSize: 14, color: C.ink, fontWeight: 500 }}>
                {cfg.psi?.name || '—'} {cfg.psi?.license && <span style={{ color: C.muted, fontWeight: 400, fontSize: 12 }}>· {cfg.psi.license}</span>}
              </div>
            </div>
            <Btn variant="ghost" size="sm" onClick={onSettings}>⚙</Btn>
          </div>
        </Card>

        {/* hero */}
        <div style={{ margin: '32px 0 24px' }}>
          <div style={{ fontSize: 12, color: C.muted, textTransform: 'uppercase', letterSpacing: 2 }}>
            {fmtDate(Date.now())}
          </div>
          <div style={{ fontFamily: F.serif, fontSize: 36, color: C.ink, lineHeight: 1.1, marginTop: 6, letterSpacing: -1 }}>
            Cuaderno de voz
          </div>
        </div>

        {/* stats */}
        <Card style={{ marginBottom: 16 }} pad={18}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontSize: 11, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>Esta semana</div>
              <div style={{ fontFamily: F.serif, fontSize: 28, color: C.ink, marginTop: 4 }}>
                {thisWeek.length} <span style={{ fontSize: 14, color: C.soft, fontFamily: F.sans }}>registros</span>
              </div>
              <div style={{ fontSize: 13, color: C.soft, marginTop: 2 }}>{totalMin} min totales</div>
            </div>
            <Btn variant="accent" onClick={onReport} disabled={thisWeek.length === 0}>
              Generar informe →
            </Btn>
          </div>
        </Card>

        {/* big record button */}
        <Card pad={28} style={{ textAlign: 'center', marginBottom: 24, background: C.ink, color: C.paper }}>
          <button onClick={onRecord} style={{
            width: 96, height: 96, borderRadius: '50%',
            background: '#dc2626', border: 'none', cursor: 'pointer',
            margin: '0 auto', display: 'block',
            boxShadow: '0 0 0 6px rgba(220,38,38,0.2)',
          }}>
            <div style={{ width: 32, height: 32, borderRadius: '50%', background: C.paper, margin: 'auto' }} />
          </button>
          <div style={{ fontFamily: F.serif, fontSize: 22, marginTop: 18 }}>Dejar registro</div>
          <div style={{ fontSize: 13, opacity: 0.6, marginTop: 4 }}>
            para tu próxima sesión
          </div>
        </Card>

        {/* history */}
        <div style={{ fontSize: 11, color: C.muted, textTransform: 'uppercase', letterSpacing: 2, marginBottom: 10 }}>
          Historial
        </div>
        {entries.length === 0 && (
          <Card pad={18} style={{ textAlign: 'center', color: C.muted, fontSize: 13 }}>
            Todavía no grabaste nada.
          </Card>
        )}
        {entries.map(e => (
          <div key={e.id} onClick={() => onEntry(e)} style={{
            ...Card({ children: null }).props.style,
            padding: 14, marginBottom: 8, cursor: 'pointer',
            background: C.paper, borderRadius: 12,
            boxShadow: `0 1px 2px rgba(0,0,0,0.03), 0 0 0 1px ${C.line}`,
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 11, color: C.muted, marginBottom: 4 }}>
                  {fmtDate(e.createdAt)} · {fmtTime(e.createdAt)} · {fmtDur(e.duration)}
                </div>
                <div style={{ fontSize: 14, color: C.ink, lineHeight: 1.5,
                  overflow: 'hidden', textOverflow: 'ellipsis',
                  display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
                }}>
                  {e.text || <i style={{ color: C.muted }}>{e.note || 'Sin transcripción'}</i>}
                </div>
              </div>
              <div style={{ color: C.muted, marginLeft: 12 }}>›</div>
            </div>
          </div>
        ))}

        {/* footer */}
        <div style={{ marginTop: 40, textAlign: 'center', fontSize: 11, color: C.muted, lineHeight: 1.6 }}>
          Bitácora · open source · AGPL-3.0<br/>
          Esta app no reemplaza a un profesional. ¿Crisis? Línea 135 (Argentina)
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// REPORT
// ═══════════════════════════════════════════════════════════
function Report({ onBack }) {
  const [loading, setLoading] = uS(true);
  const [text, setText] = uS('');
  const [err, setErr] = uS('');
  const [actionMsg, setActionMsg] = uS('');
  const [busy, setBusy] = uS('');
  const [pdfFallback, setPdfFallback] = uS(null); // { url, filename }

  uE(() => { generate(); }, []);

  const pdfMeta = () => {
    const cfg = store.get('bitacora.config', {});
    return { psi: cfg.psi, patient: cfg.patient };
  };

  const handlePDF = async () => {
    setBusy('pdf'); setActionMsg(''); setPdfFallback(null);
    try {
      const r = await exportReportAsPDF(text, pdfMeta());
      if (r.via === 'share') setActionMsg('Listo, elegí dónde guardar o con quién compartir.');
      else if (r.via === 'cancelled') setActionMsg('Compartir cancelado.');
      else if (r.via === 'open' && r.url) {
        setPdfFallback({ url: r.url, filename: r.filename });
        setActionMsg('Si no se abrió solo, tocá el link de abajo.');
      } else {
        setActionMsg('PDF generado.');
      }
    } catch (e) {
      setActionMsg('Error generando PDF: ' + (e.message || e));
    }
    setBusy('');
  };

  const handleShare = async () => {
    setBusy('share'); setActionMsg('');
    try {
      const r = await shareReportText(text, pdfMeta());
      if (r.via === 'clipboard') setActionMsg('Informe copiado al portapapeles — pegalo donde quieras mandárselo.');
    } catch (e) {
      setActionMsg('Error al compartir: ' + (e.message || e));
    }
    setBusy('');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setActionMsg('Copiado.');
    } catch { setActionMsg('No se pudo copiar.'); }
  };

  const generate = async () => {
    setLoading(true); setErr('');
    try {
      const entries = store.get('bitacora.entries', []);
      const thisWeek = entries.filter(e => Date.now() - e.createdAt < 7 * 24 * 3600 * 1000 && e.text);
      if (thisWeek.length === 0) throw new Error('No hay transcripciones de esta semana.');
      const cfg = store.get('bitacora.config', {});
      let report;
      if (cfg.provider === 'anthropic') {
        report = await generateReportWithClaude(thisWeek, cfg.apiKey);
      } else if (cfg.provider === 'openrouter') {
        report = await generateReportWithOpenRouter(thisWeek, cfg.apiKey, cfg.openrouterModel);
      } else {
        report = await generateReportWithOpenAI(thisWeek, cfg.apiKey);
      }
      setText(report);
    } catch (e) { setErr(e.message); }
    setLoading(false);
  };

  // Markdown-ish render muy simple
  const rendered = text.split('\n').map((line, i) => {
    if (line.startsWith('## ')) return <h3 key={i} style={{ fontFamily: F.serif, fontSize: 22, color: C.ink, marginTop: 24, marginBottom: 8 }}>{line.slice(3)}</h3>;
    if (line.startsWith('# ')) return <h2 key={i} style={{ fontFamily: F.serif, fontSize: 28, color: C.ink, marginTop: 20 }}>{line.slice(2)}</h2>;
    if (line.startsWith('*') && line.endsWith('*') && line.length > 2) return <p key={i} style={{ fontSize: 12, color: C.muted, fontStyle: 'italic', lineHeight: 1.6, marginTop: 16, padding: 12, background: C.line + '55', borderRadius: 8 }}>{line.slice(1, -1)}</p>;
    if (line.startsWith('- ') || line.startsWith('• ')) return <li key={i} style={{ fontSize: 14, color: C.ink, lineHeight: 1.7, marginLeft: 20 }}>{line.slice(2)}</li>;
    if (!line.trim()) return <div key={i} style={{ height: 8 }} />;
    return <p key={i} style={{ fontSize: 14, color: C.ink, lineHeight: 1.7, margin: '4px 0' }}>{line}</p>;
  });

  return (
    <div style={{ minHeight: '100vh', background: C.bg, fontFamily: F.sans }}>
      <div style={{ maxWidth: 640, margin: '0 auto', padding: '32px 20px 80px' }}>
        <Btn variant="ghost" onClick={onBack} size="sm">← volver</Btn>
        <div style={{ fontSize: 11, color: C.muted, textTransform: 'uppercase', letterSpacing: 2, marginTop: 24 }}>
          Material para sesión
        </div>
        <div style={{ fontFamily: F.serif, fontSize: 32, color: C.ink, lineHeight: 1.1, marginTop: 6, letterSpacing: -0.8 }}>
          Informe
        </div>
        <div style={{ fontSize: 13, color: C.soft, marginTop: 4 }}>
          Revisalo, editá lo que quieras antes de enviar.
        </div>

        <Card style={{ marginTop: 24 }} pad={28}>
          {loading && (
            <div style={{ textAlign: 'center', padding: 40 }}>
              <div style={{
                width: 40, height: 40, borderRadius: '50%',
                border: `3px solid ${C.line}`, borderTopColor: C.accent,
                animation: 'spin 1s linear infinite', margin: '0 auto',
              }} />
              <div style={{ fontSize: 14, color: C.soft, marginTop: 16 }}>Armando el informe con tu IA...</div>
            </div>
          )}
          {err && (
            <div style={{ padding: 16, background: '#fee2e2', borderRadius: 8, color: C.danger, fontSize: 13 }}>
              Error: {err}
            </div>
          )}
          {!loading && !err && <div>{rendered}</div>}
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </Card>

        {!loading && !err && (
          <>
            <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
              <Btn variant="secondary" onClick={handleCopy}>Copiar</Btn>
              <Btn variant="secondary" onClick={generate}>Regenerar</Btn>
              <Btn variant="secondary" onClick={handlePDF} disabled={busy === 'pdf'}>
                {busy === 'pdf' ? 'Generando PDF...' : '📄 PDF'}
              </Btn>
              <Btn variant="accent" style={{ flex: 1, minWidth: 160 }} onClick={handleShare} disabled={busy === 'share'}>
                {busy === 'share' ? 'Abriendo...' : 'Enviar a mi psi →'}
              </Btn>
            </div>
            {actionMsg && (
              <div style={{ marginTop: 10, fontSize: 12, color: C.soft }}>{actionMsg}</div>
            )}
            {pdfFallback && (
              <div style={{ marginTop: 8 }}>
                <a
                  href={pdfFallback.url}
                  download={pdfFallback.filename}
                  target="_blank"
                  rel="noopener"
                  style={{
                    display: 'inline-block', padding: '10px 14px', borderRadius: 10,
                    background: C.accentSoft, color: C.accent,
                    fontSize: 13, fontWeight: 600, textDecoration: 'none',
                  }}
                >
                  📄 Abrir PDF ({pdfFallback.filename})
                </a>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// SETTINGS
// ═══════════════════════════════════════════════════════════
function Settings({ onBack, onReset }) {
  const [rev, setRev] = uS(0);
  const cfg = store.get('bitacora.config', {});
  const [openaiKey, setOpenaiKey] = uS(cfg.openaiKey || (cfg.provider === 'openai' ? cfg.apiKey : ''));
  const [showReset, setShowReset] = uS(false);

  const saveOpenaiKey = () => {
    const cfg = store.get('bitacora.config', {});
    cfg.openaiKey = openaiKey;
    store.set('bitacora.config', cfg);
    alert('Guardado');
  };

  const reset = () => {
    localStorage.clear();
    onReset();
  };

  return (
    <div style={{ minHeight: '100vh', background: C.bg, fontFamily: F.sans }}>
      <div style={{ maxWidth: 560, margin: '0 auto', padding: '32px 20px' }}>
        <Btn variant="ghost" onClick={onBack} size="sm">← volver</Btn>
        <div style={{ fontFamily: F.serif, fontSize: 32, color: C.ink, marginTop: 20, letterSpacing: -0.8 }}>
          Ajustes
        </div>

        <Card style={{ marginTop: 24 }} pad={20}>
          <div style={{ fontSize: 11, color: C.muted, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 }}>IA conectada</div>
          <div style={{ fontSize: 15, color: C.ink, fontWeight: 500 }}>
            {cfg.provider === 'anthropic' ? 'Claude (Anthropic)'
              : cfg.provider === 'openrouter' ? `OpenRouter${cfg.openrouterModel ? ' · ' + cfg.openrouterModel : ''}`
              : 'GPT-4 (OpenAI)'}
          </div>
          <div style={{ fontSize: 12, color: C.muted, marginTop: 4, fontFamily: F.mono }}>
            {cfg.apiKey?.slice(0, 8)}...{cfg.apiKey?.slice(-4)}
          </div>
        </Card>

        {cfg.provider === 'openrouter' && (
          <Card style={{ marginTop: 12 }} pad={20}>
            <div style={{ fontSize: 11, color: C.muted, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 }}>Modelo</div>
            <div style={{ fontSize: 13, color: C.soft, marginBottom: 12, lineHeight: 1.5 }}>
              Elegí qué IA genera tu informe. Claude 3.5 Sonnet es el recomendado para textos reflexivos.
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {OPENROUTER_MODELS.map(m => (
                <label key={m.id} style={{
                  display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px',
                  borderRadius: 8, cursor: 'pointer',
                  border: `1px solid ${(cfg.openrouterModel || 'anthropic/claude-3.5-sonnet') === m.id ? C.ink : C.line}`,
                  background: (cfg.openrouterModel || 'anthropic/claude-3.5-sonnet') === m.id ? '#fafaf7' : C.paper,
                }}>
                  <input
                    type="radio" name="or-model" value={m.id}
                    checked={(cfg.openrouterModel || 'anthropic/claude-3.5-sonnet') === m.id}
                    onChange={() => {
                      const next = { ...cfg, openrouterModel: m.id };
                      store.set('bitacora.config', next);
                      setRev(r => r + 1);
                    }}
                    style={{ margin: 0 }}
                  />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, color: C.ink }}>
                      {m.name} {m.recommended && <span style={{ fontSize: 10, color: C.accent, marginLeft: 6 }}>● recomendado</span>}
                    </div>
                    <div style={{ fontSize: 11, color: C.muted, fontFamily: F.mono }}>{m.id} · {m.cost}</div>
                  </div>
                </label>
              ))}
            </div>
          </Card>
        )}

        {(cfg.provider === 'anthropic' || cfg.provider === 'openrouter') && (
          <Card style={{ marginTop: 12 }} pad={20}>
            <div style={{ fontSize: 11, color: C.muted, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 }}>Transcripción (Whisper)</div>
            <div style={{ fontSize: 13, color: C.soft, marginBottom: 12, lineHeight: 1.5 }}>
              Para transcribir audio necesitás una key de OpenAI. Sin esto, los audios se guardan pero no se convierten a texto.
            </div>
            <input
              type="password" value={openaiKey}
              onChange={e => setOpenaiKey(e.target.value)}
              placeholder="sk-..."
              style={{
                width: '100%', boxSizing: 'border-box',
                padding: '10px 12px', fontSize: 13, borderRadius: 8,
                border: `1px solid ${C.line}`, fontFamily: F.mono, outline: 'none',
              }}
            />
            <Btn variant="secondary" size="sm" style={{ marginTop: 10 }} onClick={saveOpenaiKey}>
              Guardar
            </Btn>
          </Card>
        )}

        <Card style={{ marginTop: 12 }} pad={20}>
          <div style={{ fontSize: 11, color: C.muted, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 }}>Psicólogo/a</div>
          <div style={{ fontSize: 15, color: C.ink }}>{cfg.psi?.name}</div>
          {cfg.psi?.license && <div style={{ fontSize: 12, color: C.muted }}>{cfg.psi.license}</div>}
        </Card>

        <div style={{ marginTop: 24, fontSize: 11, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 }}>
          Zona peligrosa
        </div>
        {!showReset ? (
          <Btn variant="danger" style={{ marginTop: 10 }} onClick={() => setShowReset(true)}>
            Borrar todo
          </Btn>
        ) : (
          <Card style={{ marginTop: 10, background: '#fef2f2', boxShadow: `0 0 0 1px ${C.danger}` }} pad={16}>
            <div style={{ fontSize: 13, color: C.danger, marginBottom: 10 }}>
              Esto borra tu API key, audios y configuración. No se puede deshacer.
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <Btn variant="ghost" size="sm" onClick={() => setShowReset(false)}>Cancelar</Btn>
              <Btn variant="danger" size="sm" onClick={reset}>Sí, borrar todo</Btn>
            </div>
          </Card>
        )}

        <div style={{ marginTop: 40, fontSize: 11, color: C.muted, lineHeight: 1.7, textAlign: 'center' }}>
          Bitácora · AGPL-3.0 · código abierto<br/>
          Tu API key y audios nunca salen de tu dispositivo.
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// ENTRY DETAIL
// ═══════════════════════════════════════════════════════════
function EntryDetail({ entry, onBack, onDelete }) {
  const [audioUrl, setAudioUrl] = uS(null);
  const [sharing, setSharing] = uS(false);
  const [shareMsg, setShareMsg] = uS('');

  uE(() => {
    let url = null;
    idbGetBlob(entry.id).then(blob => {
      if (blob) { url = URL.createObjectURL(blob); setAudioUrl(url); }
    }).catch(() => {});
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [entry.id]);

  const handleShare = async () => {
    setSharing(true); setShareMsg('');
    try {
      const r = await shareEntry(entry);
      if (r.via === 'download') setShareMsg('Audio descargado. Transcripción copiada al portapapeles.');
    } catch (err) {
      setShareMsg('No se pudo compartir: ' + (err.message || err));
    }
    setSharing(false);
  };

  const handleDelete = async () => {
    try { await idbDeleteBlob(entry.id); } catch {}
    onDelete(entry.id);
    onBack();
  };

  return (
    <div style={{ minHeight: '100vh', background: C.bg, fontFamily: F.sans }}>
      <div style={{ maxWidth: 640, margin: '0 auto', padding: '32px 20px' }}>
        <Btn variant="ghost" onClick={onBack} size="sm">← volver</Btn>
        <div style={{ fontSize: 11, color: C.muted, textTransform: 'uppercase', letterSpacing: 2, marginTop: 24 }}>
          {fmtDate(entry.createdAt)} · {fmtTime(entry.createdAt)} · {fmtDur(entry.duration)}
          {entry.transcribedBy && (
            <span style={{ marginLeft: 8, color: entry.transcribedBy === 'cloud' ? C.accent : C.muted }}>
              · {entry.transcribedBy === 'cloud' ? 'OpenAI Whisper (cloud)' : 'Whisper local (tiny)'}
            </span>
          )}
        </div>
        <div style={{ fontFamily: F.serif, fontSize: 28, color: C.ink, marginTop: 6, letterSpacing: -0.5 }}>
          Registro
        </div>

        {audioUrl && (
          <Card style={{ marginTop: 20 }} pad={16}>
            <div style={{ fontSize: 11, color: C.muted, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 }}>
              Audio
            </div>
            <audio controls src={audioUrl} style={{ width: '100%' }} />
          </Card>
        )}

        <Card style={{ marginTop: 16 }} pad={24}>
          <div style={{ fontSize: 11, color: C.muted, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 12 }}>
            Transcripción
          </div>
          <div style={{ fontSize: 15, color: C.ink, lineHeight: 1.7 }}>
            {entry.text || <i style={{ color: C.muted }}>{entry.note || 'Sin transcripción'}</i>}
          </div>
        </Card>

        <div style={{ marginTop: 16, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Btn variant="accent" onClick={handleShare} disabled={sharing || !audioUrl}>
            {sharing ? 'Compartiendo...' : '↗ Compartir / Guardar en iPhone'}
          </Btn>
          <Btn variant="danger" onClick={handleDelete}>🗑 borrar</Btn>
        </div>
        {shareMsg && (
          <div style={{ marginTop: 12, fontSize: 12, color: C.soft }}>{shareMsg}</div>
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// ROOT
// ═══════════════════════════════════════════════════════════
function App() {
  const [route, setRoute] = uS(() => {
    const cfg = store.get('bitacora.config');
    return cfg?.apiKey ? 'home' : 'onboarding';
  });
  const [currentEntry, setCurrentEntry] = uS(null);
  const [rev, setRev] = uS(0); // force re-render on storage change

  const bump = () => setRev(r => r + 1);

  const deleteEntry = (id) => {
    const entries = store.get('bitacora.entries', []);
    store.set('bitacora.entries', entries.filter(e => e.id !== id));
    bump();
  };

  return (
    <div key={rev}>
      {route === 'onboarding' && <Onboarding onDone={() => { setRoute('home'); bump(); }} />}
      {route === 'home' && (
        <Home
          onRecord={() => setRoute('recorder')}
          onReport={() => setRoute('report')}
          onEntry={(e) => { setCurrentEntry(e); setRoute('entry'); }}
          onSettings={() => setRoute('settings')}
        />
      )}
      {route === 'recorder' && (
        <Recorder
          onDone={() => { setRoute('home'); bump(); }}
          onCancel={() => setRoute('home')}
        />
      )}
      {route === 'report' && <Report onBack={() => setRoute('home')} />}
      {route === 'settings' && (
        <Settings
          onBack={() => setRoute('home')}
          onReset={() => { setRoute('onboarding'); bump(); }}
        />
      )}
      {route === 'entry' && currentEntry && (
        <EntryDetail entry={currentEntry} onBack={() => setRoute('home')} onDelete={deleteEntry} />
      )}
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
