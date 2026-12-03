/// <reference types="node" />
// Vercel serverless function: the app's single AI endpoint.
// Screens send Anthropic-style requests ({ messages, max_tokens, system }); this function
// translates them to Google's Gemini API and returns an Anthropic-style answer
// ({ content: [{ type: 'text', text }] }), so the screens don't need to know which model is used.
// The API key stays on the server (GEMINI_API_KEY), and only signed-in Firebase users can call it.
import { createRemoteJWKSet, jwtVerify } from 'jose';

const DEFAULT_MODEL = 'gemini-2.5-flash';
const MAX_TOKENS_CAP = 4096;
const ALLOWED_ORIGINS = new Set([
  'capacitor://localhost', // Android/iOS app (Capacitor)
  'https://localhost',     // Android app (Capacitor, newer versions)
  'http://localhost',
  'http://localhost:3000', // local dev server
]);

const firebaseKeys = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
);

function setCors(req: any, res: any) {
  const origin = req.headers.origin as string | undefined;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }
}

async function verifyUser(req: any): Promise<string | null> {
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID;
  const header = (req.headers.authorization as string | undefined) || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!projectId || !token) return null;
  try {
    const { payload } = await jwtVerify(token, firebaseKeys, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    });
    return typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}

// Anthropic content (string or blocks) -> Gemini parts
function toParts(content: unknown): any[] {
  if (typeof content === 'string') return [{ text: content }];
  if (!Array.isArray(content)) return [];
  return content.flatMap((block: any): any[] => {
    if (block?.type === 'text' && typeof block.text === 'string') return [{ text: block.text }];
    if (block?.type === 'image' && block.source?.type === 'base64') {
      return [{ inlineData: { mimeType: block.source.media_type, data: block.source.data } }];
    }
    return [];
  });
}

function systemText(system: unknown): string | undefined {
  if (typeof system === 'string') return system;
  if (Array.isArray(system)) return system.map((b: any) => b?.text || '').join('\n');
  return undefined;
}

export default async function handler(req: any, res: any) {
  setCors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: { message: 'POST only' } });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(500).json({ error: { message: 'Server is missing GEMINI_API_KEY.' } });

  const uid = await verifyUser(req);
  if (!uid) return res.status(401).json({ error: { message: 'Please sign in to use AI features.' } });

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const { max_tokens, messages, system, temperature } = body;
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: { message: 'messages is required.' } });
  }

  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const sys = systemText(system);
  const payload: Record<string, unknown> = {
    contents: messages.map((m: any) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: toParts(m.content),
    })),
    generationConfig: {
      maxOutputTokens: Math.min(Number(max_tokens) || 1024, MAX_TOKENS_CAP),
      ...(temperature !== undefined ? { temperature } : {}),
      // Thinking tokens count against maxOutputTokens; turn thinking off so JSON answers aren't cut short.
      ...(model.startsWith('gemini-2.5-flash') ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
    },
  };
  if (sys) payload.systemInstruction = { parts: [{ text: sys }] };

  try {
    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(payload),
      },
    );
    const data: any = await upstream.json().catch(() => ({}));

    if (!upstream.ok) {
      const message =
        upstream.status === 429
          ? 'The free AI quota is used up for now. Please try again later.'
          : data?.error?.message || 'The AI service returned an error.';
      return res.status(upstream.status).json({ error: { message } });
    }

    const candidate = data?.candidates?.[0];
    const text = (candidate?.content?.parts || [])
      .map((p: any) => (typeof p.text === 'string' ? p.text : ''))
      .join('');
    if (!text) {
      const reason = data?.promptFeedback?.blockReason || candidate?.finishReason || 'no text returned';
      return res.status(502).json({ error: { message: `The AI could not answer (${reason}).` } });
    }

    return res.status(200).json({
      model,
      content: [{ type: 'text', text }],
      stop_reason: candidate?.finishReason === 'MAX_TOKENS' ? 'max_tokens' : 'end_turn',
    });
  } catch {
    return res.status(502).json({ error: { message: 'Could not reach the AI service.' } });
  }
}
