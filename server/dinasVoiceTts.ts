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

function getGeminiTtsClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    // speechMetadata and speechConfig require v1beta (SDK 3.0+ defaults to v1).
    cachedClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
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

function isRiffWavBuffer(buf: Buffer): boolean {
  return (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WAVE'
  );
}

function wrapRawPcmAsWav(pcmBuffer: Buffer, sampleRate = 24000): Buffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBuffer.length;

  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // PCM subchunk size
  header.writeUInt16LE(1, 20); // AudioFormat = PCM (1)
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmBuffer]);
}

function normalizeAudioAsPlayableWav(
  audioBase64: string,
  rawMimeType?: string
): { audioBase64: string; mimeType: string } {
  const mime = (rawMimeType || 'audio/wav').trim();
  const decoded = Buffer.from(audioBase64, 'base64');
  if (isRiffWavBuffer(decoded)) {
    return {
      audioBase64,
      mimeType: 'audio/wav',
    };
  }

  // If Gemini returns raw L16 PCM (e.g. audio/L16;codec=pcm;rate=24000), wrap with WAV header
  if (/pcm|l16/i.test(mime)) {
    const rateMatch = /rate=(\d+)/i.exec(mime);
    const sampleRate = rateMatch ? Number.parseInt(rateMatch[1], 10) || 24000 : 24000;
    const wavBuf = wrapRawPcmAsWav(decoded, sampleRate);
    return {
      audioBase64: wavBuf.toString('base64'),
      mimeType: 'audio/wav',
    };
  }

  return {
    audioBase64,
    mimeType: mime || 'audio/wav',
  };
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
  let text = String(rawText ?? '').trim();
  if (!text) {
    throw new DinasVoiceTtsError(400, 'Teks pengingat suara tidak boleh kosong.');
  }
  if (text.length > 1500) {
    text = `${text.slice(0, 1480).trim()}... Terima kasih.`;
  }

  const ai = getGeminiTtsClient();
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

    const parts = response.candidates?.[0]?.content?.parts ?? [];
    const audioPart = parts.find((part) => Boolean(part.inlineData?.data));
    const inlineData = audioPart?.inlineData;
    const rawAudioBase64 = inlineData?.data;
    if (!rawAudioBase64) {
      throw new DinasVoiceTtsError(
        502,
        'Server suara tidak mengembalikan data audio.'
      );
    }

    const normalized = normalizeAudioAsPlayableWav(
      rawAudioBase64,
      inlineData?.mimeType
    );

    ttsCache.set(cacheKey, {
      audioBase64: normalized.audioBase64,
      mimeType: normalized.mimeType,
      createdAt: Date.now(),
    });

    return normalized;
  } catch (err) {
    if (err instanceof DinasVoiceTtsError) {
      throw err;
    }
    const detail = err instanceof Error ? err.message : 'Gagal memproses TTS.';
    console.warn('[dinasVoiceTts] Gemini TTS error:', detail);
    throw new DinasVoiceTtsError(502, `Gagal menghasilkan suara natural: ${detail}`);
  }
}
