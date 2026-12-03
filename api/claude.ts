// Vercel serverless function: forwards requests to the Anthropic Messages API.
// The API key stays on the server (ANTHROPIC_API_KEY), so it never reaches the browser.
// Only signed-in Firebase users of this project can call it.
import { createRemoteJWKSet, jwtVerify } from 'jose';

const ALLOWED_MODELS = new Set(['claude-sonnet-4-6']);
const MAX_TOKENS_CAP = 2048;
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

export default async function handler(req: any, res: any) {
  setCors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: { message: 'POST only' } });

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return res.status(500).json({ error: { message: 'Server is missing ANTHROPIC_API_KEY.' } });

  const uid = await verifyUser(req);
  if (!uid) return res.status(401).json({ error: { message: 'Please sign in to use AI features.' } });

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const { model, max_tokens, messages, system, temperature } = body;

  if (!ALLOWED_MODELS.has(model)) return res.status(400).json({ error: { message: 'Model not allowed.' } });
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: { message: 'messages is required.' } });
  }

  const payload: Record<string, unknown> = {
    model,
    max_tokens: Math.min(Number(max_tokens) || 1024, MAX_TOKENS_CAP),
    messages,
  };
  if (system !== undefined) payload.system = system;
  if (temperature !== undefined) payload.temperature = temperature;

  try {
    const upstream = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(payload),
    });
    const data = await upstream.json();
    return res.status(upstream.status).json(data);
  } catch (err: any) {
    return res.status(502).json({ error: { message: 'Could not reach the AI service.' } });
  }
}
