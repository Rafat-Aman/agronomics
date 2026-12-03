// Browser-side stand-in for the Anthropic SDK.
// It keeps the same `new Anthropic(...).messages.create(params)` shape the screens already use,
// but sends the request to our own serverless function (/api/claude), which holds the API key.
import { auth } from './firebase';

// On the web the API lives on the same domain. The Android app has no server of its own,
// so set VITE_API_BASE_URL to the deployed site (e.g. https://your-app.vercel.app) when building it.
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

// Non-empty marker so the existing "is AI configured?" checks in the screens keep working.
export const CLAUDE_PROXY = 'server';

const MAX_IMAGE_SIDE = 1568; // larger images are downscaled by the API anyway

async function shrinkBase64Image(data: string, mediaType: string): Promise<{ data: string; media_type: string }> {
  try {
    const img = new Image();
    img.src = `data:${mediaType};base64,${data}`;
    await img.decode();
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(img.width, img.height));
    if (scale === 1 && data.length < 1_500_000) return { data, media_type: mediaType };
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { data: canvas.toDataURL('image/jpeg', 0.85).split(',')[1], media_type: 'image/jpeg' };
  } catch {
    return { data, media_type: mediaType };
  }
}

// Keeps request bodies under the hosting platform's size limit (photos from phones can be several MB).
async function shrinkImages(messages: any[]): Promise<any[]> {
  return Promise.all(
    messages.map(async (m) => {
      if (!Array.isArray(m.content)) return m;
      const content = await Promise.all(
        m.content.map(async (block: any) => {
          if (block?.type !== 'image' || block.source?.type !== 'base64') return block;
          const small = await shrinkBase64Image(block.source.data, block.source.media_type);
          return { ...block, source: { ...block.source, ...small } };
        }),
      );
      return { ...m, content };
    }),
  );
}

export default class Anthropic {
  // Options (apiKey, dangerouslyAllowBrowser) are accepted for compatibility and ignored.
  constructor(_options?: unknown) {}

  messages = {
    create: async (params: any): Promise<any> => {
      const user = auth.currentUser;
      if (!user) throw new Error('Please sign in to use AI features.');
      const token = await user.getIdToken();
      const body = { ...params, messages: await shrinkImages(params.messages || []) };

      const res = await fetch(`${API_BASE}/api/claude`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error?.message || `AI request failed (${res.status})`);
      return data;
    },
  };
}
