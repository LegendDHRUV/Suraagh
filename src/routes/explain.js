import { json } from '../lib/util.js';
import { allow, visitorKey, bump } from '../lib/ratelimit.js';
import { verifyTurnstile } from '../lib/turnstile.js';

const PRIMARY_MODEL = '@cf/mistralai/mistral-small-3.1-24b-instruct';

function extractText(aiRes) {
  if (!aiRes) return '';
  if (typeof aiRes === 'string') return aiRes.trim();
  if (typeof aiRes.response === 'string') return aiRes.response.trim();
  const content = aiRes.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content.map((part) => part?.text || '').join('').trim();
  }
  return '';
}

export async function explain(req, env) {
  if (env.AI_ENABLED !== 'true') {
    return json({ ok: false, ai: false, note: 'AI is disabled in configuration.' }, 503);
  }

  if (!env.AI || typeof env.AI.run !== 'function') {
    return json({ ok: false, ai: false, note: 'Workers AI binding is missing.' }, 503);
  }

  const body = await req.json().catch(() => null);
  const mode = body?.mode === 'help' ? 'help' : 'scam';
  const message = typeof body?.text === 'string'
    ? body.text.trim()
    : typeof body?.message === 'string'
      ? body.message.trim()
      : typeof body?.question === 'string'
        ? body.question.trim()
        : '';

  if (!message) {
    return json({ ok: false, ai: false, note: 'No text or question provided.' }, 400);
  }

  if (message.length > 8000) {
    return json({ ok: false, ai: false, note: 'Input is too long to analyze.' }, 413);
  }

  if (body?.turnstile) {
    const tsCheck = await verifyTurnstile(body.turnstile, req, env);
    if (!tsCheck.ok) {
      return json({ ok: false, ai: false, note: `Bot check failed (${tsCheck.reason}).` }, 403);
    }
  }

  const dailyCap = Number(env.AI_DAILY_CALL_CAP || 150);
  const vk = await visitorKey(req, env);
  if (!(await allow(env, `ai:${vk}`, dailyCap))) {
    return json({ ok: false, ai: false, note: 'Daily AI limit reached.' }, 429);
  }

  const contextHint = body?.context ? `Current tool context: ${String(body.context).slice(0, 120)}.` : '';
  const reasonsSummary = Array.isArray(body?.reasons) && body.reasons.length
    ? `Rule flags already matched: ${body.reasons.map((r) => r?.label).join(', ')}.`
    : '';

  const prompt = mode === 'help'
    ? [
        'You are Suraagh AI Assistant, a practical cybersecurity helper for everyday users in India.',
        contextHint,
        'Answer the user question clearly and concisely. Reply ONLY with valid JSON:',
        '{"en":"clear answer in 2-4 short lines or bullets","hi":"clear answer in simple Hinglish/Hindi in 2-4 short lines or bullets","suggestions":["short next action 1","short next action 2"]}',
        'Question:',
        message
      ].filter(Boolean).join('\n')
    : [
        'You are a concise cybersecurity scam and phishing analyst helping everyday users in India.',
        contextHint,
        reasonsSummary,
        'Analyze the message and reply ONLY with valid JSON matching this exact shape:',
        '{"verdict":"safe|suspicious|high_risk","riskScore":0,"en":"2-3 clear bullet lines in English starting with •","hi":"2-3 clear bullet lines in simple Hinglish/Hindi starting with •","suggestions":["short automated suggestion 1","short automated suggestion 2"]}',
        'Message:',
        message
      ].filter(Boolean).join('\n');

  let rawOutput = '';
  try {
    const res = await env.AI.run(PRIMARY_MODEL, {
      messages: [
        { role: 'system', content: 'Return strict JSON only. No markdown fences.' },
        { role: 'user', content: prompt }
      ],
      max_tokens: 380
    });
    rawOutput = extractText(res);
  } catch {
    return json({ ok: false, ai: false, note: 'AI is busy. The on-device result still applies.' }, 503);
  }

  await bump(env, 'ai_checks');

  const cleaned = rawOutput.replace(/^```json\s*|\s*```$/g, '').trim();
  try {
    const parsed = JSON.parse(cleaned);
    const en = String(parsed.en || '').trim();
    const hi = String(parsed.hi || '').trim();
    const suggestions = Array.isArray(parsed.suggestions)
      ? parsed.suggestions.slice(0, 3).map((s) => String(s).trim()).filter(Boolean)
      : [];

    if (en) {
      return json({
        ok: true,
        ai: true,
        mode,
        cached: false,
        verdict: ['safe', 'suspicious', 'high_risk'].includes(parsed.verdict) ? parsed.verdict : 'suspicious',
        riskScore: Math.max(0, Math.min(100, Number(parsed.riskScore) || 50)),
        en,
        hi: hi || en,
        suggestions
      });
    }
  } catch {}

  const fallbackText = cleaned || 'Verify through an official app or website and never share OTPs or PINs.';
  return json({
    ok: true,
    ai: true,
    mode,
    cached: false,
    verdict: 'suspicious',
    riskScore: 55,
    en: fallbackText.startsWith('•') ? fallbackText : `• ${fallbackText}`,
    hi: '• Official app ya website se khud verify karein aur OTP ya PIN kabhi share na karein.',
    suggestions: [
      'Block and report suspicious sender',
      'Check official portal independently'
    ]
  });
}
