import type {
  DashboardAgendaItem,
  DashboardDinasItem,
  DinasReportStatus,
} from '../types/dashboardInfo';
import { apiFetch, buildAuthHeaders } from './authApi';

const INDONESIAN_MONTHS_LONG = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

let sharedAudioCtx: AudioContext | null = null;
let activeBufferSource: AudioBufferSourceNode | null = null;
let activeHtmlAudio: HTMLAudioElement | null = null;
let activeHtmlAudioUrl: string | null = null;
let activePlaybackResolve: ((result: SpeakReminderResult) => void) | null = null;
let isBrowserSpeechActive = false;
let hasPrimedSpeechSynthesis = false;
let activeSpeechAbort: (() => void) | null = null;
const activeUtterances = new Set<SpeechSynthesisUtterance>();
const clientAudioCache = new Map<string, { audioBase64: string; mimeType: string }>();

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

function primeSpeechSynthesisGesture(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.resume();
    window.speechSynthesis.getVoices();
    if (
      !hasPrimedSpeechSynthesis &&
      !window.speechSynthesis.speaking &&
      !window.speechSynthesis.pending
    ) {
      hasPrimedSpeechSynthesis = true;
      const primer = new SpeechSynthesisUtterance(' ');
      primer.volume = 0;
      primer.rate = 10;
      activeUtterances.add(primer);
      const cleanup = () => {
        activeUtterances.delete(primer);
      };
      primer.onend = cleanup;
      primer.onerror = cleanup;
      window.speechSynthesis.speak(primer);
    }
  } catch {
    // Ignore speech prime error
  }
}

export async function unlockAudioOutput(): Promise<boolean> {
  // Prime speechSynthesis synchronously during the click/tap gesture before any await
  primeSpeechSynthesisGesture();

  const ctx = getAudioContext();
  if (!ctx) return typeof window !== 'undefined' && 'speechSynthesis' in window;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    return ctx.state === 'running';
  } catch {
    return false;
  }
}

export function isAudioContextSuspended(): boolean {
  const ctx = getAudioContext();
  return Boolean(ctx && ctx.state === 'suspended');
}

function formatSpokenDate(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  if (!m) return isoDate;
  const day = Number.parseInt(m[3], 10);
  const monthIdx = Number.parseInt(m[2], 10) - 1;
  const monthName = INDONESIAN_MONTHS_LONG[monthIdx];
  if (!monthName) return isoDate;
  return `${day} ${monthName} ${m[1]}`;
}

function cleanNameForNaturalSpeech(raw: string): string {
  return raw
    .replace(/\s*[—–-]\s*/g, ', ')
    .replace(/\s*\/\s*/g, ' atau ')
    .replace(/\bSK\s+KGB\b/gi, 'SK kenaikan gaji berkala')
    .replace(/\bKGB\b/gi, 'kenaikan gaji berkala')
    .replace(/\s+/g, ' ')
    .trim();
}

function getSpokenStatus(status: DinasReportStatus): string {
  switch (status) {
    case 'BELUM_DIKERJAKAN':
      return 'belum dikerjakan';
    case 'SEDANG_DIKERJAKAN':
      return 'sedang dalam proses pengerjaan';
    case 'SUDAH_SELESAI':
      return 'sudah selesai dikerjakan, namun belum dikirim ke Dinas';
    default:
      return 'sudah dikirim ke Dinas';
  }
}

function getSpokenDeadlineClause(item: DashboardDinasItem): string {
  if (item.isCompleted || !item.deadlineDate) {
    return '';
  }
  if (item.isOverdue && item.daysRemaining !== null) {
    return `, yang sudah melewati batas waktu ${Math.abs(item.daysRemaining)} hari pada tanggal ${formatSpokenDate(item.deadlineDate)}`;
  }
  if (item.isApproachingDeadline && item.daysRemaining !== null) {
    if (item.daysRemaining === 0) {
      return `, dengan batas akhir pengiriman hari ini tanggal ${formatSpokenDate(item.deadlineDate)}`;
    }
    return `, dengan batas akhir pengiriman ${item.daysRemaining} hari lagi pada tanggal ${formatSpokenDate(item.deadlineDate)}`;
  }
  return `, dengan batas waktu pengiriman tanggal ${formatSpokenDate(item.deadlineDate)}`;
}

export interface AgendaSpeechReminderInput {
  today: DashboardAgendaItem[];
  tomorrow: DashboardAgendaItem[];
}

function buildAgendaSpeechClause(
  agendaReminders?: AgendaSpeechReminderInput
): string {
  if (!agendaReminders) return '';
  const activeToday = agendaReminders.today.filter(
    (a) => a.status !== 'SELESAI' && a.status !== 'DIBATALKAN'
  );
  const activeTomorrow = agendaReminders.tomorrow.filter(
    (a) => a.status !== 'SELESAI' && a.status !== 'DIBATALKAN'
  );

  if (activeToday.length === 0 && activeTomorrow.length === 0) {
    return '';
  }

  const parts: string[] = [];
  if (activeToday.length > 0) {
    const sample = activeToday
      .slice(0, 2)
      .map(
        (a) =>
          `${cleanNameForNaturalSpeech(a.title)}${
            a.startTime ? ` pukul ${a.startTime.replace(':', ' lewat ')}` : ''
          }`
      )
      .join(' dan ');
    const more =
      activeToday.length > 2
        ? `, serta ${activeToday.length - 2} agenda lainnya`
        : '';
    parts.push(
      `untuk hari ini terdapat ${activeToday.length} agenda, yaitu ${sample}${more}`
    );
  }
  if (activeTomorrow.length > 0) {
    const sample = activeTomorrow
      .slice(0, 2)
      .map(
        (a) =>
          `${cleanNameForNaturalSpeech(a.title)}${
            a.startTime ? ` pukul ${a.startTime.replace(':', ' lewat ')}` : ''
          }`
      )
      .join(' dan ');
    const more =
      activeTomorrow.length > 2
        ? `, serta ${activeTomorrow.length - 2} agenda lainnya`
        : '';
    parts.push(
      `untuk besok terdapat ${activeTomorrow.length} agenda, yaitu ${sample}${more}`
    );
  }

  return `Sebagai pengingat agenda sekolah, ${parts.join(', sedangkan ')}.`;
}

export function buildDinasReminderSpeechText(
  unsentReports: DashboardDinasItem[],
  isTest = false,
  agendaReminders?: AgendaSpeechReminderInput
): string {
  const activeReports = unsentReports.filter(
    (item) =>
      !item.isCompleted &&
      item.status !== 'SUDAH_SELESAI' &&
      item.status !== 'SUDAH_DIKIRIM'
  );
  const agendaClause = buildAgendaSpeechClause(agendaReminders);

  if (activeReports.length === 0) {
    if (agendaClause) {
      return `Mohon perhatian, Bapak dan Ibu. ${agendaClause} Terima kasih.`;
    }
    return isTest
      ? 'Tes suara pengingat aktif. Saat ini seluruh laporan dokumen sudah selesai, serta belum ada agenda aktif hari ini maupun besok. Terima kasih.'
      : '';
  }

  if (activeReports.length === 1) {
    const item = activeReports[0];
    const docName = cleanNameForNaturalSpeech(item.documentName);
    const recipientClause = item.recipient
      ? `, yang ditujukan kepada ${cleanNameForNaturalSpeech(item.recipient)}`
      : '';
    const deadlineClause = getSpokenDeadlineClause(item);
    const agendaSuffix = agendaClause ? ` ${agendaClause}` : '';
    return `Mohon perhatian, Bapak dan Ibu. Ini adalah pengingat laporan dokumen. Saat ini terdapat satu laporan yang perlu ditindaklanjuti, yaitu ${docName}${recipientClause}, statusnya ${getSpokenStatus(item.status)}${deadlineClause}. Mohon segera diselesaikan sesuai tujuan.${agendaSuffix} Terima kasih.`;
  }

  const topItems = activeReports.slice(0, 3);
  const namesList = topItems
    .map((item, idx) => {
      const docName = cleanNameForNaturalSpeech(item.documentName);
      const recipientPart = item.recipient
        ? `, tujuan ${cleanNameForNaturalSpeech(item.recipient)}`
        : '';
      const deadlinePart =
        !item.isCompleted && item.isOverdue && item.daysRemaining !== null
          ? `, sudah terlambat ${Math.abs(item.daysRemaining)} hari`
          : !item.isCompleted &&
              item.isApproachingDeadline &&
              item.daysRemaining === 0
            ? ', batas akhir hari ini'
            : !item.isCompleted && item.deadlineDate
              ? `, batas waktu ${formatSpokenDate(item.deadlineDate)}`
              : '';
      if (idx === topItems.length - 1 && activeReports.length <= 3) {
        return `dan ${docName}${recipientPart}${deadlinePart}`;
      }
      return `${docName}${recipientPart}${deadlinePart}`;
    })
    .join('; ');

  const extraCount = activeReports.length - topItems.length;
  const extraClause =
    extraCount > 0 ? `, serta ${extraCount} laporan lainnya` : '';
  const agendaSuffix = agendaClause ? ` ${agendaClause}` : '';

  return `Mohon perhatian, Bapak dan Ibu. Ini adalah pengingat laporan dokumen. Saat ini terdapat ${activeReports.length} laporan yang belum selesai. Di antaranya: ${namesList}${extraClause}. Mohon segera diselesaikan sebelum batas waktu pengiriman.${agendaSuffix} Terima kasih.`;
}

async function playLoudBroadcastChime(): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) return false;

  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (ctx.state !== 'running') {
      return false;
    }

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-16, ctx.currentTime);
    compressor.knee.setValueAtTime(12, ctx.currentTime);
    compressor.ratio.setValueAtTime(6, ctx.currentTime);
    compressor.attack.setValueAtTime(0.003, ctx.currentTime);
    compressor.release.setValueAtTime(0.2, ctx.currentTime);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.95, ctx.currentTime);

    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    // Warm 3-tone school PA chime: C5 -> E5 -> G5
    const notes = [
      { freq: 523.25, delay: 0.0, duration: 0.52 },
      { freq: 659.25, delay: 0.22, duration: 0.52 },
      { freq: 783.99, delay: 0.44, duration: 0.85 },
    ];

    const startTime = ctx.currentTime + 0.02;

    for (const note of notes) {
      const t0 = startTime + note.delay;

      const oscMain = ctx.createOscillator();
      oscMain.type = 'triangle';
      oscMain.frequency.setValueAtTime(note.freq, t0);

      const oscHarmonic = ctx.createOscillator();
      oscHarmonic.type = 'sine';
      oscHarmonic.frequency.setValueAtTime(note.freq * 2, t0);

      const noteGain = ctx.createGain();
      noteGain.gain.setValueAtTime(0.0001, t0);
      noteGain.gain.linearRampToValueAtTime(0.8, t0 + 0.015);
      noteGain.gain.exponentialRampToValueAtTime(0.001, t0 + note.duration);

      const harmonicGain = ctx.createGain();
      harmonicGain.gain.setValueAtTime(0.0001, t0);
      harmonicGain.gain.linearRampToValueAtTime(0.3, t0 + 0.012);
      harmonicGain.gain.exponentialRampToValueAtTime(
        0.001,
        t0 + note.duration * 0.75
      );

      oscMain.connect(noteGain);
      oscHarmonic.connect(harmonicGain);
      noteGain.connect(compressor);
      harmonicGain.connect(compressor);

      oscMain.start(t0);
      oscHarmonic.start(t0);
      oscMain.stop(t0 + note.duration + 0.05);
      oscHarmonic.stop(t0 + note.duration + 0.05);
    }

    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, 1220);
    });
    return true;
  } catch {
    return false;
  }
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

interface ServerTtsResult {
  audio: { audioBase64: string; mimeType: string } | null;
  errorMessage?: string;
}

async function fetchNaturalServerTts(text: string): Promise<ServerTtsResult> {
  const cached = clientAudioCache.get(text);
  if (cached) {
    return { audio: cached };
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 10_000);

  try {
    const res = await apiFetch('/api/dashboard-info/voice-reminder', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ text }),
      signal: controller.signal,
    });
    if (!res.ok) {
      let errMsg = `HTTP ${res.status}`;
      try {
        const errPayload = (await res.json()) as { error?: string };
        if (errPayload?.error) {
          errMsg = errPayload.error;
        }
      } catch {
        // Ignore JSON parse error
      }
      return { audio: null, errorMessage: errMsg };
    }
    const payload = (await res.json()) as {
      audioBase64?: string;
      mimeType?: string;
    };
    if (!payload.audioBase64) {
      return {
        audio: null,
        errorMessage: 'Server suara tidak mengembalikan data audio.',
      };
    }
    const entry = {
      audioBase64: payload.audioBase64,
      mimeType: payload.mimeType || 'audio/wav',
    };
    if (clientAudioCache.size > 10) {
      const oldest = clientAudioCache.keys().next().value;
      if (oldest) clientAudioCache.delete(oldest);
    }
    clientAudioCache.set(text, entry);
    return { audio: entry };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? 'Permintaan audio server melebihi batas waktu.'
        : err instanceof Error
          ? err.message
          : 'Gagal menghubungi layanan suara server.';
    return { audio: null, errorMessage: msg };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

async function playNaturalWavViaWebAudio(
  audioBase64: string,
  mimeType: string
): Promise<SpeakReminderResult> {
  const bytes = base64ToUint8Array(audioBase64);
  const ctx = getAudioContext();
  if (ctx) {
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (ctx.state === 'running') {
        const bufferCopy = bytes.slice().buffer;
        const audioBuffer = await ctx.decodeAudioData(bufferCopy);
        if (audioBuffer.duration > 0 && audioBuffer.length > 0) {
          return await new Promise<SpeakReminderResult>((resolve) => {
            activePlaybackResolve = resolve;
            const source = ctx.createBufferSource();
            source.buffer = audioBuffer;

            // Loudness boost + dynamics limiter for crisp, loud human PA voice
            const gainNode = ctx.createGain();
            gainNode.gain.setValueAtTime(1.45, ctx.currentTime);

            const compressor = ctx.createDynamicsCompressor();
            compressor.threshold.setValueAtTime(-12, ctx.currentTime);
            compressor.knee.setValueAtTime(10, ctx.currentTime);
            compressor.ratio.setValueAtTime(6, ctx.currentTime);
            compressor.attack.setValueAtTime(0.003, ctx.currentTime);
            compressor.release.setValueAtTime(0.18, ctx.currentTime);

            source.connect(gainNode);
            gainNode.connect(compressor);
            compressor.connect(ctx.destination);

            activeBufferSource = source;

            const finish = (result: SpeakReminderResult) => {
              if (activeBufferSource === source) {
                activeBufferSource = null;
              }
              if (activePlaybackResolve === resolve) {
                activePlaybackResolve = null;
              }
              resolve(result);
            };

            source.onended = () =>
              finish({
                played: true,
                voicePlayed: true,
                blockedByAutoplay: false,
                source: 'gemini-tts',
              });
            source.start(0);
          });
        }
      }
    } catch {
      // Fallback to HTMLAudioElement below
    }
  }

  return await new Promise<SpeakReminderResult>((resolve) => {
    try {
      const blob = new Blob([bytes.slice().buffer], {
        type: mimeType || 'audio/wav',
      });
      const blobUrl = URL.createObjectURL(blob);
      const audio = new Audio(blobUrl);
      audio.volume = 1.0;
      activeHtmlAudio = audio;
      activeHtmlAudioUrl = blobUrl;
      activePlaybackResolve = resolve;

      const finish = (result: SpeakReminderResult) => {
        if (activeHtmlAudio === audio) {
          activeHtmlAudio = null;
        }
        if (activeHtmlAudioUrl === blobUrl) {
          URL.revokeObjectURL(blobUrl);
          activeHtmlAudioUrl = null;
        }
        if (activePlaybackResolve === resolve) {
          activePlaybackResolve = null;
        }
        resolve(result);
      };

      audio.onended = () =>
        finish({
          played: true,
          voicePlayed: true,
          blockedByAutoplay: false,
          source: 'gemini-tts',
        });
      audio.onerror = () =>
        finish({
          played: false,
          voicePlayed: false,
          blockedByAutoplay: false,
          source: 'none',
          errorMessage: 'Audio gagal diputar oleh browser.',
        });
      audio.play().catch((err) => {
        const name = err instanceof Error ? err.name : '';
        finish({
          played: false,
          voicePlayed: false,
          blockedByAutoplay: name === 'NotAllowedError',
          source: 'none',
          errorMessage:
            name === 'NotAllowedError'
              ? 'Browser memblokir pemutaran suara otomatis.'
              : 'Audio gagal diputar.',
        });
      });
    } catch {
      resolve({
        played: false,
        voicePlayed: false,
        blockedByAutoplay: false,
        source: 'none',
        errorMessage: 'Gagal menyiapkan pemutar audio.',
      });
    }
  });
}

function loadAvailableVoices(): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return Promise.resolve([]);
  }
  const existing = window.speechSynthesis.getVoices();
  if (existing.length > 0) {
    return Promise.resolve(existing);
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.speechSynthesis.removeEventListener('voiceschanged', finish);
      resolve(window.speechSynthesis.getVoices());
    };
    window.speechSynthesis.addEventListener('voiceschanged', finish);
    window.setTimeout(finish, 900);
  });
}

function scoreIndonesianVoice(voice: SpeechSynthesisVoice): number {
  const lang = (voice.lang || '').toLowerCase();
  const name = (voice.name || '').toLowerCase();
  if (!lang.startsWith('id')) return -1;

  let score = 10;
  if (lang === 'id-id' || lang === 'id_id') score += 5;
  if (name.includes('natural')) score += 35;
  if (name.includes('neural')) score += 30;
  if (name.includes('google')) score += 28;
  if (name.includes('gadis') || name.includes('ardi')) score += 22;
  if (name.includes('online')) score += 15;
  if (voice.localService === false) score += 8;
  return score;
}

function pickBestIndonesianVoice(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -1;
  for (const v of voices) {
    const score = scoreIndonesianVoice(v);
    if (score > bestScore) {
      bestScore = score;
      best = v;
    }
  }
  return best;
}

function splitSpeechChunks(rawText: string, maxLen = 170): string[] {
  const normalized = rawText.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];

  const sentences = normalized
    .split(/(?<=[.;!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const sentence of sentences) {
    if (sentence.length <= maxLen) {
      chunks.push(sentence);
      continue;
    }
    const subParts = sentence
      .split(/(?<=,)\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    let current = '';
    for (const part of subParts) {
      if (!current) {
        current = part;
      } else if (current.length + 1 + part.length <= maxLen) {
        current = `${current} ${part}`;
      } else {
        chunks.push(current);
        current = part;
      }
    }
    if (current) {
      chunks.push(current);
    }
  }
  return chunks.length > 0 ? chunks : [normalized];
}

function speakChunksSequentially(
  chunks: string[],
  voice: SpeechSynthesisVoice | null,
  lang: string
): Promise<{
  spoken: boolean;
  blockedByAutoplay: boolean;
  errorCode?: string;
}> {
  return new Promise((resolve) => {
    let aborted = false;
    let keepAliveTimer: number | null = null;
    let startWatchdog: number | null = null;
    let maxTimer: number | null = null;
    let anyStarted = false;

    const cleanupTimers = () => {
      if (keepAliveTimer !== null) {
        window.clearInterval(keepAliveTimer);
        keepAliveTimer = null;
      }
      if (startWatchdog !== null) {
        window.clearTimeout(startWatchdog);
        startWatchdog = null;
      }
      if (maxTimer !== null) {
        window.clearTimeout(maxTimer);
        maxTimer = null;
      }
    };

    const finish = (res: {
      spoken: boolean;
      blockedByAutoplay: boolean;
      errorCode?: string;
    }) => {
      if (aborted) return;
      aborted = true;
      isBrowserSpeechActive = false;
      activeSpeechAbort = null;
      cleanupTimers();
      resolve(res);
    };

    activeSpeechAbort = () => {
      finish({ spoken: anyStarted, blockedByAutoplay: false });
    };

    keepAliveTimer = window.setInterval(() => {
      if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
        window.speechSynthesis.pause();
        window.speechSynthesis.resume();
      }
    }, 9_000);

    maxTimer = window.setTimeout(() => {
      finish({ spoken: anyStarted, blockedByAutoplay: false });
    }, 55_000);

    const speakNext = (index: number) => {
      if (aborted) return;
      if (index >= chunks.length) {
        finish({ spoken: anyStarted, blockedByAutoplay: false });
        return;
      }

      const utterance = new SpeechSynthesisUtterance(chunks[index]);
      utterance.lang = lang;
      if (voice) {
        utterance.voice = voice;
      }
      utterance.volume = 1.0;
      utterance.rate = 0.98;
      utterance.pitch = 1.0;

      // Hold reference so browser GC never drops active utterance mid-playback
      activeUtterances.add(utterance);

      let chunkSettled = false;

      if (index === 0) {
        startWatchdog = window.setTimeout(() => {
          if (!aborted && !anyStarted && !window.speechSynthesis.speaking) {
            activeUtterances.delete(utterance);
            try {
              window.speechSynthesis.cancel();
            } catch {
              // Ignore
            }
            finish({
              spoken: false,
              blockedByAutoplay: false,
              errorCode: 'start-timeout',
            });
          }
        }, 3000);
      }

      utterance.onstart = () => {
        anyStarted = true;
        isBrowserSpeechActive = true;
        if (startWatchdog !== null) {
          window.clearTimeout(startWatchdog);
          startWatchdog = null;
        }
      };

      utterance.onend = () => {
        activeUtterances.delete(utterance);
        if (chunkSettled || aborted) return;
        chunkSettled = true;
        anyStarted = true;
        speakNext(index + 1);
      };

      utterance.onerror = (ev) => {
        activeUtterances.delete(utterance);
        if (chunkSettled || aborted) return;
        chunkSettled = true;
        const errCode = (ev as SpeechSynthesisErrorEvent)?.error || 'unknown';
        const isBlocked = errCode === 'not-allowed' || errCode === 'audio-busy';
        finish({
          spoken: anyStarted,
          blockedByAutoplay: isBlocked,
          errorCode: errCode,
        });
      };

      isBrowserSpeechActive = true;
      try {
        window.speechSynthesis.resume();
      } catch {
        // Ignore resume error
      }
      window.speechSynthesis.speak(utterance);
    };

    speakNext(0);
  });
}

async function playBrowserSpeechFallback(
  text: string,
  chimePlayed: boolean,
  serverTtsError?: string
): Promise<SpeakReminderResult> {
  const hasSpeech =
    typeof window !== 'undefined' && 'speechSynthesis' in window;
  if (!hasSpeech) {
    return {
      played: chimePlayed,
      voicePlayed: false,
      blockedByAutoplay: !chimePlayed,
      source: chimePlayed ? 'chime-only' : 'none',
      errorMessage: serverTtsError
        ? `Suara server tidak tersedia (${serverTtsError}) dan browser ini tidak mendukung pembacaan suara.`
        : 'Browser ini tidak mendukung pembacaan suara otomatis.',
    };
  }

  try {
    // Only cancel if speechSynthesis is actively speaking/pending; wait briefly so Chromium doesn't drop the next speak()
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
      window.speechSynthesis.cancel();
      await new Promise<void>((r) => window.setTimeout(r, 80));
    }

    const voices = await loadAvailableVoices();
    const preferredVoice = pickBestIndonesianVoice(voices);
    const chunks = splitSpeechChunks(text);

    // Attempt 1: Indonesian voice / id-ID
    const attempt1 = await speakChunksSequentially(
      chunks,
      preferredVoice,
      preferredVoice?.lang || 'id-ID'
    );
    if (attempt1.spoken) {
      return {
        played: true,
        voicePlayed: true,
        blockedByAutoplay: false,
        source: 'browser-speech',
      };
    }

    // Attempt 2: If no Indonesian voice worked (e.g. language-unavailable or timeout), retry with browser default voice
    if (!attempt1.blockedByAutoplay && voices.length > 0) {
      const defaultVoice =
        voices.find((v) => v.default) || voices[0] || null;
      if (defaultVoice && defaultVoice !== preferredVoice) {
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
          await new Promise<void>((r) => window.setTimeout(r, 80));
        }
        const attempt2 = await speakChunksSequentially(
          chunks,
          defaultVoice,
          defaultVoice.lang || 'en-US'
        );
        if (attempt2.spoken) {
          return {
            played: true,
            voicePlayed: true,
            blockedByAutoplay: false,
            source: 'browser-speech',
          };
        }
      }
    }

    const blocked = attempt1.blockedByAutoplay || !chimePlayed;
    const reason = attempt1.blockedByAutoplay
      ? 'Browser memblokir pembacaan suara otomatis.'
      : voices.length === 0
        ? 'Perangkat/browser tidak memiliki mesin suara (TTS) yang terpasang.'
        : 'Mesin suara browser gagal memulai pembacaan.';

    return {
      played: chimePlayed && !attempt1.blockedByAutoplay,
      voicePlayed: false,
      blockedByAutoplay: blocked,
      source: chimePlayed ? 'chime-only' : 'none',
      errorMessage: serverTtsError
        ? `${reason} (Server TTS: ${serverTtsError})`
        : reason,
    };
  } catch {
    return {
      played: chimePlayed,
      voicePlayed: false,
      blockedByAutoplay: !chimePlayed,
      source: chimePlayed ? 'chime-only' : 'none',
      errorMessage: serverTtsError
        ? `Gagal memutar suara (${serverTtsError}).`
        : 'Gagal menjalankan pembacaan suara browser.',
    };
  }
}

export interface SpeakReminderResult {
  played: boolean;
  voicePlayed: boolean;
  blockedByAutoplay: boolean;
  source: 'gemini-tts' | 'browser-speech' | 'chime-only' | 'none';
  errorMessage?: string;
}

export async function playDinasVoiceReminder(
  unsentReports: DashboardDinasItem[],
  options?: { isTest?: boolean; agendaReminders?: AgendaSpeechReminderInput }
): Promise<SpeakReminderResult> {
  const isTest = Boolean(options?.isTest);
  const text = buildDinasReminderSpeechText(
    unsentReports,
    isTest,
    options?.agendaReminders
  );
  if (!text) {
    return {
      played: false,
      voicePlayed: false,
      blockedByAutoplay: false,
      source: 'none',
    };
  }

  stopDinasVoiceReminder();

  // Start fetching natural Gemini TTS in parallel while the bell chime plays
  const naturalTtsPromise = fetchNaturalServerTts(text);
  const chimePlayed = await playLoudBroadcastChime();
  const ttsResult = await naturalTtsPromise;

  if (ttsResult.audio) {
    const wavResult = await playNaturalWavViaWebAudio(
      ttsResult.audio.audioBase64,
      ttsResult.audio.mimeType
    );
    if (wavResult.voicePlayed || wavResult.blockedByAutoplay) {
      return wavResult;
    }
  }

  return await playBrowserSpeechFallback(
    text,
    chimePlayed,
    ttsResult.errorMessage
  );
}

export function stopDinasVoiceReminder(): void {
  if (activeBufferSource) {
    try {
      activeBufferSource.onended = null;
      activeBufferSource.stop();
      activeBufferSource.disconnect();
    } catch {
      // Ignore stop error
    }
    activeBufferSource = null;
  }
  if (activeHtmlAudio) {
    try {
      activeHtmlAudio.onended = null;
      activeHtmlAudio.onerror = null;
      activeHtmlAudio.pause();
      activeHtmlAudio.currentTime = 0;
    } catch {
      // Ignore audio pause error
    }
    activeHtmlAudio = null;
  }
  if (activeHtmlAudioUrl) {
    try {
      URL.revokeObjectURL(activeHtmlAudioUrl);
    } catch {
      // Ignore revoke error
    }
    activeHtmlAudioUrl = null;
  }
  if (activePlaybackResolve) {
    const resolve = activePlaybackResolve;
    activePlaybackResolve = null;
    resolve({
      played: true,
      voicePlayed: true,
      blockedByAutoplay: false,
      source: 'gemini-tts',
    });
  }
  if (activeSpeechAbort) {
    const abort = activeSpeechAbort;
    activeSpeechAbort = null;
    abort();
  }
  if (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    (isBrowserSpeechActive || window.speechSynthesis.speaking)
  ) {
    try {
      isBrowserSpeechActive = false;
      activeUtterances.clear();
      window.speechSynthesis.cancel();
    } catch {
      // Ignore speech cancellation error
    }
  }
}
