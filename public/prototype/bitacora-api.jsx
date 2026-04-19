// API — conexiones reales a OpenAI / Anthropic
// Todas las llamadas van directo desde el browser.
// La key nunca sale del dispositivo del usuario.

// ─── Transcripción con Whisper (OpenAI) ───────────────────────
async function transcribeWithOpenAI(audioBlob, apiKey) {
  const form = new FormData();
  form.append('file', audioBlob, 'audio.webm');
  form.append('model', 'whisper-1');
  form.append('language', 'es');
  form.append('response_format', 'verbose_json');

  const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}` },
    body: form,
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`OpenAI error: ${err}`);
  }
  const data = await res.json();
  return {
    text: data.text,
    duration: data.duration,
    segments: data.segments || [],
    language: data.language,
  };
}

// ─── Generar informe con Claude (Anthropic) ────────────────────
const REPORT_SYSTEM_PROMPT = `Sos un asistente que ayuda a pacientes con TDAH/ansiedad a preparar material para su sesión con su psicólogo/a.

TU TRABAJO: tomar transcripciones de audios que el paciente grabó durante la semana y armar un documento estructurado que el paciente revise antes de llevar a sesión.

PRINCIPIOS NO NEGOCIABLES:
1. NO diagnosticás. No decís "tenés ansiedad", "tenés TOC", "sos depresivo/a".
2. NO interpretás causas. No decís "esto es porque tu infancia...".
3. NO das consejos emocionales. No decís "tranquila, vas a estar bien".
4. NO sugerís tratamientos.
5. USÁS SOLO citas textuales o datos contables (cuántas veces apareció una palabra, cuándo, etc.).
6. Cada afirmación se apoya en datos concretos.
7. El tono es el de un asistente clínico, no el de un terapeuta ni un amigo.
8. Usás español rioplatense (vos, tenés, sentís).

ESTRUCTURA DEL INFORME:

## Resumen en 3 líneas
(datos agregados: cantidad de registros, minutos totales, temas más frecuentes)

## Citas textuales destacadas
(3-5 frases textuales del paciente, sin parafrasear, con timestamp aproximado si hay)

## Patrones observados
(cosas contables: "la palabra X apareció N veces", "todos los registros después de las 20hs mencionan Y", "no hubo registros los días L y S")

## Temas que podrías mencionar
(preguntas abiertas sugeridas para la sesión, nunca afirmativas)

AL FINAL agregás siempre esta nota exacta:
*Este informe fue generado por la paciente con ayuda de IA a partir de sus propios audios. No constituye evaluación diagnóstica.*`;

async function generateReportWithClaude(transcripts, apiKey) {
  const context = transcripts.map((t, i) => (
    `### Audio ${i + 1} — ${new Date(t.createdAt).toLocaleString('es-AR')}\n` +
    `Duración: ${Math.round(t.duration)}s\n` +
    `Transcripción:\n"${t.text}"`
  )).join('\n\n');

  const userMsg = `Acá están los ${transcripts.length} audios que grabé esta semana:\n\n${context}\n\nArmá el informe para mi próxima sesión siguiendo la estructura indicada.`;

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5',
      max_tokens: 2048,
      system: REPORT_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: userMsg }],
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Claude error: ${err}`);
  }
  const data = await res.json();
  return data.content[0].text;
}

// ─── Generar informe con OpenAI-compatible (OpenAI / OpenRouter) ─────
async function generateReportWithOpenAICompat(transcripts, apiKey, opts = {}) {
  const {
    baseUrl = 'https://api.openai.com/v1',
    model = 'gpt-4o-mini',
    extraHeaders = {},
  } = opts;
  const context = transcripts.map((t, i) => (
    `### Audio ${i + 1} — ${new Date(t.createdAt).toLocaleString('es-AR')}\nTranscripción:\n"${t.text}"`
  )).join('\n\n');

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
      ...extraHeaders,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: REPORT_SYSTEM_PROMPT },
        { role: 'user', content: `Acá están los ${transcripts.length} audios que grabé:\n\n${context}\n\nArmá el informe para mi próxima sesión.` },
      ],
      temperature: 0.3,
    }),
  });

  if (!res.ok) throw new Error(`API error: ${await res.text()}`);
  const data = await res.json();
  return data.choices[0].message.content;
}

// Wrapper para OpenAI directo
const generateReportWithOpenAI = (transcripts, apiKey) =>
  generateReportWithOpenAICompat(transcripts, apiKey);

// Wrapper para OpenRouter
const generateReportWithOpenRouter = (transcripts, apiKey, model = 'anthropic/claude-3.5-sonnet') =>
  generateReportWithOpenAICompat(transcripts, apiKey, {
    baseUrl: 'https://openrouter.ai/api/v1',
    model,
    extraHeaders: {
      'HTTP-Referer': window.location.origin,
      'X-Title': 'Bitácora',
    },
  });

// Modelos recomendados en OpenRouter para informes clínicos
const OPENROUTER_MODELS = [
  { id: 'anthropic/claude-3.5-sonnet', name: 'Claude 3.5 Sonnet', cost: '~$0.003/audio', recommended: true },
  { id: 'anthropic/claude-3.5-haiku', name: 'Claude 3.5 Haiku', cost: '~$0.001/audio' },
  { id: 'openai/gpt-4o', name: 'GPT-4o', cost: '~$0.005/audio' },
  { id: 'openai/gpt-4o-mini', name: 'GPT-4o mini', cost: '~$0.0003/audio' },
  { id: 'google/gemini-pro-1.5', name: 'Gemini 1.5 Pro', cost: '~$0.004/audio' },
  { id: 'meta-llama/llama-3.3-70b-instruct', name: 'Llama 3.3 70B', cost: '~$0.0005/audio' },
];

// ─── Test de API key ──────────────────────────────────────────
async function testApiKey(provider, key) {
  const k = (key || '').trim();
  if (!k) return { ok: false, err: 'La key está vacía.' };
  try {
    if (provider === 'openai') {
      const r = await fetch('https://api.openai.com/v1/models', {
        headers: { 'Authorization': `Bearer ${k}` },
      });
      if (r.ok) return { ok: true };
      return { ok: false, err: `OpenAI rechazó la key (HTTP ${r.status}). Revisá que empiece con sk-.` };
    } else if (provider === 'openrouter') {
      // OpenRouter acepta /api/v1/auth/key para validar sin consumir créditos
      const r = await fetch('https://openrouter.ai/api/v1/auth/key', {
        headers: {
          'Authorization': `Bearer ${k}`,
          'HTTP-Referer': window.location.origin,
          'X-Title': 'Bitácora',
        },
      });
      if (r.ok) return { ok: true };
      const body = await r.text().catch(() => '');
      return { ok: false, err: `OpenRouter rechazó la key (HTTP ${r.status}). ${body.slice(0, 120)}` };
    } else if (provider === 'anthropic') {
      // Claude no tiene endpoint /models sin auth, hacemos un call mínimo
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: 'claude-haiku-4-5',
          max_tokens: 10,
          messages: [{ role: 'user', content: 'hi' }],
        }),
      });
      return r.ok;
    }
  } catch { return false; }
  return false;
}

Object.assign(window, {
  transcribeWithOpenAI,
  generateReportWithClaude,
  generateReportWithOpenAI,
  generateReportWithOpenRouter,
  OPENROUTER_MODELS,
  testApiKey,
  REPORT_SYSTEM_PROMPT,
});
