import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';

const TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const CACHE_TTL_MS = 35 * 60 * 1000; // 35 minutes
const MAX_CACHE_ENTRIES = 20;

interface CachedTtsEntry {
  audioBase64: string;
  mimeType: string;
  createdAt: number;
}

const ttsCache = new Map<string, CachedTtsEntry>();
let cachedClient: GoogleGenAI | null = null;
let cachedApiKey = '';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

function pruneCache(): void {
  const now = Date.now();
  for (const [key, entry] of ttsCache.entries()) {
    if (now - entry.createdAt > CACHE_TTL_MS) {
      ttsCache.delete(key);
    }
  }
  while (ttsCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = ttsCache.keys().next().value;
    if (!oldestKey) break;
    ttsCache.delete(oldestKey);
  }
}

export class DinasVoiceTtsError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export async function synthesizeNaturalDinasReminderAudio(
  rawText: string
): Promise<{ audioBase64: string; mimeType: string }> {
  const text = String(rawText ?? '').trim();
  if (!text) {
    throw new DinasVoiceTtsError(400, 'Teks pengingat suara tidak boleh kosong.');
  }
  if (text.length > 1500) {
    throw new DinasVoiceTtsError(400, 'Teks pengingat suara terlalu panjang.');
  }

  const ai = getGeminiClient();
  if (!ai) {
    throw new DinasVoiceTtsError(
      503,
      'Layanan suara natural server belum dikonfigurasi (GEMINI_API_KEY tidak tersedia).'
    );
  }

  pruneCache();
  const cacheKey = crypto.createHash('sha256').update(text).digest('hex');
  const existing = ttsCache.get(cacheKey);
  if (existing && Date.now() - existing.createdAt <= CACHE_TTL_MS) {
    return {
      audioBase64: existing.audioBase64,
      mimeType: existing.mimeType,
    };
  }

  try {
    const response = await ai.models.generateContent({
      model: TTS_MODEL,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text,
              speechMetadata: {
                style:
                  'Penyiar informasi sekolah berbahasa Indonesia yang ramah, jelas, berwibawa, bertenaga, dengan intonasi dan jeda yang sangat natural seperti suara manusia asli.',
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
      },
    });

    const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    const audioBase64 = inlineData?.data;
    if (!audioBase64) {
      throw new DinasVoiceTtsError(
        502,
        'Server suara tidak mengembalikan data audio.'
      );
    }

    const mimeType = inlineData?.mimeType || 'audio/wav';
    ttsCache.set(cacheKey, {
      audioBase64,
      mimeType,
      createdAt: Date.now(),
    });

    return { audioBase64, mimeType };
  } catch (err) {
    if (err instanceof DinasVoiceTtsError) {
      throw err;
    }
    const detail = err instanceof Error ? err.message : 'Gagal memproses TTS.';
    throw new DinasVoiceTtsError(502, `Gagal menghasilkan suara natural: ${detail}`);
  }
}
