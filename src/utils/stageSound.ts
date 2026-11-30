export type StageSoundId = 'stage-chime' | 'clapper-cue' | 'gong-cue';

export interface StageSoundOption {
  id: StageSoundId;
  label: string;
  description: string;
}

export interface StageSoundSettings {
  enabled: boolean;
  soundId: StageSoundId;
}

export const STAGE_SOUND_STORAGE_KEY = 'theater_fullday_stage_sound_v1';

export const DEFAULT_STAGE_SOUND_SETTINGS: StageSoundSettings = {
  enabled: true,
  soundId: 'stage-chime',
};

export const STAGE_SOUND_OPTIONS: StageSoundOption[] = [
  {
    id: 'stage-chime',
    label: 'Bel Panggung',
    description: 'Lonceng tiga nada khas panggilan sebelum tirai naik',
  },
  {
    id: 'clapper-cue',
    label: 'Ketukan Clapper',
    description: 'Bunyi clapperboard & cue kru belakang panggung',
  },
  {
    id: 'gong-cue',
    label: 'Gong Pembuka',
    description: 'Gema gong hangat penanda dimulainya pertunjukan',
  },
];

export function isValidStageSoundId(val: unknown): val is StageSoundId {
  return val === 'stage-chime' || val === 'clapper-cue' || val === 'gong-cue';
}

export function parseStageSoundSettings(
  rawJson: string | null | undefined
): StageSoundSettings {
  if (!rawJson) return DEFAULT_STAGE_SOUND_SETTINGS;
  try {
    const parsed = JSON.parse(rawJson) as Partial<StageSoundSettings>;
    return {
      enabled:
        typeof parsed.enabled === 'boolean'
          ? parsed.enabled
          : DEFAULT_STAGE_SOUND_SETTINGS.enabled,
      soundId: isValidStageSoundId(parsed.soundId)
        ? parsed.soundId
        : DEFAULT_STAGE_SOUND_SETTINGS.soundId,
    };
  } catch {
    return DEFAULT_STAGE_SOUND_SETTINGS;
  }
}

export function loadStageSoundSettings(): StageSoundSettings {
  if (typeof window === 'undefined') return DEFAULT_STAGE_SOUND_SETTINGS;
  try {
    return parseStageSoundSettings(
      window.localStorage.getItem(STAGE_SOUND_STORAGE_KEY)
    );
  } catch {
    return DEFAULT_STAGE_SOUND_SETTINGS;
  }
}

export function saveStageSoundSettings(settings: StageSoundSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      STAGE_SOUND_STORAGE_KEY,
      JSON.stringify(settings)
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new Ctor();
  }
  return sharedAudioCtx;
}

function playTone(
  ctx: AudioContext,
  options: {
    freq: number;
    endFreq?: number;
    startOffset: number;
    duration: number;
    type: OscillatorType;
    peakGain: number;
  }
): void {
  const start = ctx.currentTime + options.startOffset;
  const end = start + options.duration;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = options.type;
  osc.frequency.setValueAtTime(options.freq, start);
  if (options.endFreq && options.endFreq !== options.freq) {
    osc.frequency.exponentialRampToValueAtTime(options.endFreq, end);
  }

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(options.peakGain, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(end + 0.02);
}

function playClapperBurst(ctx: AudioContext, startOffset: number): void {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * 0.045));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleRate * 0.01));
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1600, ctx.currentTime + startOffset);
  filter.Q.setValueAtTime(2.2, ctx.currentTime + startOffset);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.28, ctx.currentTime + startOffset);
  gain.gain.exponentialRampToValueAtTime(
    0.0001,
    ctx.currentTime + startOffset + 0.05
  );

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  src.start(ctx.currentTime + startOffset);
}

export async function playStageNotificationSound(
  soundId: StageSoundId = 'stage-chime'
): Promise<boolean> {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    if (soundId === 'clapper-cue') {
      playClapperBurst(ctx, 0);
      playTone(ctx, {
        freq: 320,
        endFreq: 140,
        startOffset: 0,
        duration: 0.075,
        type: 'triangle',
        peakGain: 0.22,
      });
      playTone(ctx, {
        freq: 880,
        startOffset: 0.09,
        duration: 0.22,
        type: 'sine',
        peakGain: 0.16,
      });
      return true;
    }

    if (soundId === 'gong-cue') {
      playTone(ctx, {
        freq: 146.83,
        endFreq: 142,
        startOffset: 0,
        duration: 0.95,
        type: 'sine',
        peakGain: 0.26,
      });
      playTone(ctx, {
        freq: 220,
        startOffset: 0.01,
        duration: 0.78,
        type: 'triangle',
        peakGain: 0.12,
      });
      playTone(ctx, {
        freq: 293.66,
        startOffset: 0.02,
        duration: 0.6,
        type: 'sine',
        peakGain: 0.08,
      });
      return true;
    }

    // Default: 'stage-chime' (E5 -> G#5 -> B5 warm foyer call bell)
    playTone(ctx, {
      freq: 659.25,
      startOffset: 0,
      duration: 0.28,
      type: 'triangle',
      peakGain: 0.16,
    });
    playTone(ctx, {
      freq: 830.61,
      startOffset: 0.11,
      duration: 0.3,
      type: 'triangle',
      peakGain: 0.16,
    });
    playTone(ctx, {
      freq: 987.77,
      startOffset: 0.22,
      duration: 0.45,
      type: 'sine',
      peakGain: 0.18,
    });
    return true;
  } catch {
    return false;
  }
}
