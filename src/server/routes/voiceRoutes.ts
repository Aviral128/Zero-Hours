/**
 * SERVER-SIDE HUMANIZED INDIAN-ACCENT NEURAL VOICE SYNTHESIS ROUTES
 * Primary: Microsoft Edge Neural TTS (v2 Sec-MS-GEC) with studio-grade en-IN
 *          male & female voices, unlimited throughput, zero daily quota cap.
 * Backup:  Gemini 3.8 Flash Lite TTS (if configured and Edge TTS is unreachable).
 * Includes RAM + disk caching and in-flight deduplication for 600+ concurrent players.
 */

import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { Router } from 'express';
import { GoogleGenAI } from '@google/genai';
import { synthesizeEdgeNeuralMp3, type EdgeSynthOptions } from '../services/edgeNeuralTts.ts';
import { prepareTextForSpeech } from '../../shared/speechPronunciation.ts';

export const voiceRouter = Router();

type VoiceSpeaker = 'TEMI' | 'ECHO' | 'MIRA' | 'SYSTEM' | 'NARRATOR';

const ALLOWED_SPEAKERS = new Set<VoiceSpeaker>(['TEMI', 'ECHO', 'MIRA', 'SYSTEM', 'NARRATOR']);

interface CachedAudio {
  buffer: Buffer;
  contentType: 'audio/mpeg' | 'audio/wav';
  provider: 'edge-neural-en-in' | 'gemini-tts-en-in';
}

interface EdgeSpeakerProfile extends EdgeSynthOptions {
  gender: 'Female' | 'Male';
  description: string;
}

/**
 * Distinct, gender-matched authentic Indian English (en-IN) neural voice profiles:
 * - TEMI (Female): bright, warm, expressive young Indian female companion
 * - MIRA (Female): calm, poised, refined mature Indian female chief scientist
 * - ECHO (Male):   sharp, charismatic, confident Indian male antagonist
 * - NARRATOR / SYSTEM (Male): deep, resonant, measured Indian male documentary narrator
 */
const EDGE_INDIAN_PROFILES: Record<VoiceSpeaker, EdgeSpeakerProfile> = {
  TEMI: {
    voice: 'en-IN-NeerjaExpressiveNeural',
    rate: '+4%',
    pitch: '+4Hz',
    gender: 'Female',
    description: 'Warm expressive Indian English female (Neerja Expressive Neural)',
  },
  MIRA: {
    voice: 'en-IN-NeerjaNeural',
    rate: '-7%',
    pitch: '-7Hz',
    gender: 'Female',
    description: 'Poised mature Indian English female scientist (Neerja Neural)',
  },
  ECHO: {
    voice: 'en-IN-PrabhatNeural',
    rate: '+2%',
    pitch: '+4Hz',
    gender: 'Male',
    description: 'Crisp charismatic Indian English male (Prabhat Neural)',
  },
  NARRATOR: {
    voice: 'en-IN-PrabhatNeural',
    rate: '-11%',
    pitch: '-11Hz',
    gender: 'Male',
    description: 'Deep cinematic Indian English male narrator (Prabhat Neural)',
  },
  SYSTEM: {
    voice: 'en-IN-PrabhatNeural',
    rate: '-10%',
    pitch: '-10Hz',
    gender: 'Male',
    description: 'Deep composed Indian English male narrator (Prabhat Neural)',
  },
};

interface GeminiSpeakerProfile {
  voiceName: 'Kore' | 'Charon' | 'Zephyr' | 'Fenrir';
  style: string;
}

const GEMINI_BACKUP_PROFILES: Record<VoiceSpeaker, GeminiSpeakerProfile> = {
  TEMI: {
    voiceName: 'Kore',
    style:
      'Speak with a rich, authentic Indian English accent. Female voice: warm, bright, friendly young Indian woman with natural human rhythm.',
  },
  ECHO: {
    voiceName: 'Charon',
    style:
      'Speak with a rich, authentic Indian English accent. Male voice: deep, composed, charismatic Indian man with crisp confident articulation.',
  },
  MIRA: {
    voiceName: 'Zephyr',
    style:
      'Speak with a refined, authentic Indian English accent. Female voice: calm, poised mature Indian woman scientist.',
  },
  NARRATOR: {
    voiceName: 'Fenrir',
    style:
      'Speak with a rich, cinema-grade Indian English accent. Male voice: deep, warm Indian male documentary narrator.',
  },
  SYSTEM: {
    voiceName: 'Fenrir',
    style:
      'Speak with a rich, cinema-grade Indian English accent. Male voice: deep, warm Indian male narrator.',
  },
};

const CACHE_VERSION = 'edge_in_v4';
const MAX_MEM_CACHE_ITEMS = 1200;
const MAX_DISK_CACHE_FILES = 1500;
const DISK_CACHE_DIR = path.resolve(process.cwd(), '.cache', 'voice-tts');

const memCache = new Map<string, CachedAudio>();
const inFlight = new Map<string, Promise<CachedAudio>>();
let diskWriteCount = 0;

// Per-IP sliding window rate limiter for uncached TTS generation:
// stricter for anonymous callers, generous for authenticated 600-student school NAT batches
const missWindowMs = 60_000;
const maxAnonMissesPerMin = 30;
const maxAuthMissesPerMin = 240;
const ipMissTimestamps = new Map<string, number[]>();

let cachedAiClient: GoogleGenAI | null = null;
let cachedApiKey: string | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  if (!cachedAiClient || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    cachedAiClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAiClient;
}

function normalizeSpokenText(raw: string): string {
  return prepareTextForSpeech(raw);
}

function makeCacheKey(speaker: VoiceSpeaker, text: string): string {
  return crypto
    .createHash('sha256')
    .update(`${CACHE_VERSION}|${speaker}|${text}`)
    .digest('hex');
}

function putMemCache(key: string, entry: CachedAudio) {
  if (memCache.has(key)) {
    memCache.delete(key);
  }
  memCache.set(key, entry);
  if (memCache.size > MAX_MEM_CACHE_ITEMS) {
    const oldestKey = memCache.keys().next().value;
    if (oldestKey) memCache.delete(oldestKey);
  }
}

async function readDiskCache(key: string): Promise<CachedAudio | null> {
  try {
    const mp3Path = path.join(DISK_CACHE_DIR, `${key}.mp3`);
    const data = await fs.readFile(mp3Path);
    if (data.length > 256) {
      return { buffer: data, contentType: 'audio/mpeg', provider: 'edge-neural-en-in' };
    }
  } catch {
    // fallback check for wav
  }
  try {
    const wavPath = path.join(DISK_CACHE_DIR, `${key}.wav`);
    const data = await fs.readFile(wavPath);
    if (data.length > 44 && data.subarray(0, 4).toString('ascii') === 'RIFF') {
      return { buffer: data, contentType: 'audio/wav', provider: 'gemini-tts-en-in' };
    }
  } catch {
    // cache miss
  }
  return null;
}

async function pruneDiskCacheIfNeeded(): Promise<void> {
  try {
    const names = await fs.readdir(DISK_CACHE_DIR);
    if (names.length <= MAX_DISK_CACHE_FILES) return;
    const stats = await Promise.all(
      names.map(async (name) => {
        const full = path.join(DISK_CACHE_DIR, name);
        const st = await fs.stat(full).catch(() => null);
        return st ? { full, mtimeMs: st.mtimeMs } : null;
      })
    );
    const sorted = stats
      .filter((x): x is { full: string; mtimeMs: number } => x !== null)
      .sort((a, b) => a.mtimeMs - b.mtimeMs);
    const excess = sorted.length - Math.floor(MAX_DISK_CACHE_FILES * 0.85);
    for (let i = 0; i < excess; i++) {
      await fs.unlink(sorted[i].full).catch(() => {});
    }
  } catch {
    // Non-fatal
  }
}

async function writeDiskCache(key: string, entry: CachedAudio): Promise<void> {
  try {
    await fs.mkdir(DISK_CACHE_DIR, { recursive: true });
    const ext = entry.contentType === 'audio/mpeg' ? 'mp3' : 'wav';
    const filePath = path.join(DISK_CACHE_DIR, `${key}.${ext}`);
    await fs.writeFile(filePath, entry.buffer);
    diskWriteCount += 1;
    if (diskWriteCount % 25 === 0) {
      void pruneDiskCacheIfNeeded();
    }
  } catch {
    // Non-fatal: RAM cache still serves requests
  }
}

function checkRateLimit(bucketKey: string, limit: number): boolean {
  const now = Date.now();
  if (ipMissTimestamps.size > 500) {
    for (const [key, tsList] of ipMissTimestamps.entries()) {
      const alive = tsList.filter((t) => now - t < missWindowMs);
      if (alive.length === 0) ipMissTimestamps.delete(key);
      else ipMissTimestamps.set(key, alive);
    }
  }
  const prev = ipMissTimestamps.get(bucketKey) || [];
  const recent = prev.filter((t) => now - t < missWindowMs);
  if (recent.length >= limit) {
    ipMissTimestamps.set(bucketKey, recent);
    return false;
  }
  recent.push(now);
  ipMissTimestamps.set(bucketKey, recent);
  return true;
}

// Bounded concurrency pool (3 parallel Edge Neural WebSockets) to avoid upstream burst disconnects while keeping cutscenes fast
const MAX_CONCURRENT_SYNTH = 3;
let activeSynthCount = 0;
const synthWaitQueue: Array<() => void> = [];

async function withSynthSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (activeSynthCount >= MAX_CONCURRENT_SYNTH) {
    await new Promise<void>((resolve) => synthWaitQueue.push(resolve));
  }
  activeSynthCount++;
  try {
    return await fn();
  } finally {
    activeSynthCount--;
    const next = synthWaitQueue.shift();
    if (next) next();
  }
}

async function synthesizeWithGeminiBackup(speaker: VoiceSpeaker, text: string): Promise<CachedAudio> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('Gemini backup TTS is not configured.');
  }
  const profile = GEMINI_BACKUP_PROFILES[speaker] || GEMINI_BACKUP_PROFILES.SYSTEM;
  const response = await ai.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text,
            speechMetadata: {
              style: profile.style,
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: profile.voiceName },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('Gemini backup TTS returned empty audio.');
  }
  const wavBuffer = Buffer.from(base64Audio, 'base64');
  if (wavBuffer.length <= 44) {
    throw new Error('Gemini backup TTS returned malformed audio.');
  }
  return { buffer: wavBuffer, contentType: 'audio/wav', provider: 'gemini-tts-en-in' };
}

async function synthesizeIndianVoice(speaker: VoiceSpeaker, text: string): Promise<CachedAudio> {
  const profile = EDGE_INDIAN_PROFILES[speaker] || EDGE_INDIAN_PROFILES.SYSTEM;

  return withSynthSlot(async () => {
    try {
      const mp3 = await synthesizeEdgeNeuralMp3(text, {
        voice: profile.voice,
        rate: profile.rate,
        pitch: profile.pitch,
        timeoutMs: 8500,
      });
      return { buffer: mp3, contentType: 'audio/mpeg', provider: 'edge-neural-en-in' };
    } catch (edgeErr) {
      try {
        return await synthesizeWithGeminiBackup(speaker, text);
      } catch (backupErr) {
        const edgeMsg = edgeErr instanceof Error ? edgeErr.message : String(edgeErr);
        const backupMsg = backupErr instanceof Error ? backupErr.message : String(backupErr);
        const err = new Error(
          `Indian neural voice synthesis failed (${edgeMsg}; backup: ${backupMsg})`,
        ) as Error & { statusCode?: number };
        err.statusCode = 502;
        throw err;
      }
    }
  });
}

voiceRouter.get('/status', (_req, res) => {
  res.json({
    neuralAvailable: true,
    provider: 'edge-neural-en-in',
    accent: 'en-IN',
    speakers: Object.entries(EDGE_INDIAN_PROFILES).map(([speaker, p]) => ({
      speaker,
      gender: p.gender,
      voice: p.voice,
      description: p.description,
    })),
  });
});

voiceRouter.post('/speak', async (req, res) => {
  try {
    const rawSpeaker = String(req.body?.speaker || 'SYSTEM').trim().toUpperCase() as VoiceSpeaker;
    const speaker: VoiceSpeaker = ALLOWED_SPEAKERS.has(rawSpeaker) ? rawSpeaker : 'SYSTEM';

    const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
    const text = normalizeSpokenText(rawText);
    if (!text) {
      return res.status(400).json({ error: 'Spoken text is required.' });
    }
    if (text.length > 420) {
      return res.status(400).json({ error: 'Spoken text exceeds 420 character limit.' });
    }

    const key = makeCacheKey(speaker, text);

    // 1. Instant RAM cache hit
    const memHit = memCache.get(key);
    if (memHit) {
      res.setHeader('Content-Type', memHit.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-Voice-Cache', 'MEM');
      res.setHeader('X-Voice-Provider', memHit.provider);
      return res.send(memHit.buffer);
    }

    // 2. Disk cache hit (survives restarts)
    const diskHit = await readDiskCache(key);
    if (diskHit) {
      putMemCache(key, diskHit);
      res.setHeader('Content-Type', diskHit.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-Voice-Cache', 'DISK');
      res.setHeader('X-Voice-Provider', diskHit.provider);
      return res.send(diskHit.buffer);
    }

    // 3. Deduplicate concurrent requests for the exact same dialogue line (e.g. 600 students in Cutscene 1)
    let pending = inFlight.get(key);
    if (!pending) {
      const clientIp = req.ip || 'unknown';
      const hasSessionCredential = Boolean(
        req.headers.authorization ||
          req.cookies?.cs_session ||
          req.cookies?.cs_mock_session ||
          req.cookies?.cs_admin_session
      );
      const bucketKey = `${hasSessionCredential ? 'auth' : 'anon'}:${clientIp}`;
      const limit = hasSessionCredential ? maxAuthMissesPerMin : maxAnonMissesPerMin;
      if (!checkRateLimit(bucketKey, limit)) {
        return res.status(429).json({ error: 'Voice synthesis rate limit exceeded. Please wait briefly.' });
      }
      pending = synthesizeIndianVoice(speaker, text)
        .then(async (entry) => {
          putMemCache(key, entry);
          await writeDiskCache(key, entry);
          return entry;
        })
        .finally(() => {
          inFlight.delete(key);
        });
      inFlight.set(key, pending);
    }

    const entry = await pending;
    res.setHeader('Content-Type', entry.contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Voice-Cache', 'MISS');
    res.setHeader('X-Voice-Provider', entry.provider);
    return res.send(entry.buffer);
  } catch (err) {
    const status = (err as Error & { statusCode?: number; status?: number })?.statusCode
      || (err as Error & { status?: number })?.status
      || 502;
    const internalMessage = err instanceof Error ? err.message : 'Voice synthesis failed.';
    if (status >= 500) {
      console.error('Voice synthesis error:', internalMessage);
    }
    const safeClientMessage =
      status >= 500 ? 'Voice synthesis temporarily unavailable.' : internalMessage;
    return res.status(status >= 400 && status < 600 ? status : 502).json({ error: safeClientMessage });
  }
});
