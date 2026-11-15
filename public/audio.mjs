import { BELL_HEARING_DISTANCE } from './outdoor-rituals.mjs';

const AMBIENCES = {
  hall: { wind: 0.35, water: 0.06, birds: 17, cutoff: 620 },
  temple: { wind: 0.52, water: 0.12, birds: 13, cutoff: 900 },
  maru: { wind: 0.65, water: 0.10, birds: 11, cutoff: 1150 },
  yard: { wind: 0.72, water: 0.18, birds: 9, cutoff: 1370 },
  path: { wind: 0.66, water: 0.35, birds: 8, cutoff: 1280 },
  forest: { wind: 0.78, water: 0.50, birds: 7, cutoff: 1540 },
  cafe: { wind: 0.19, water: 0, birds: 25, cutoff: 450 },
  meditation: { wind: 0.30, water: 0.18, birds: 22, cutoff: 520 },
  off: { wind: 0, water: 0, birds: Infinity, cutoff: 500 },
};

const AMBIENCE_ALIASES = {
  main: 'hall', courtyard: 'yard', garden: 'yard', mountain: 'path',
  'main-hall': 'hall', cheongyeon: 'hall', 'tea-room': 'cafe', tea: 'cafe',
  'meditation-hall': 'meditation', silent: 'off',
};

const EFFECT_ALIASES = {
  gong: 'bell', chime: 'bell', yeobul: 'bell',
  templeblock: 'moktak', knock: 'moktak', wood: 'moktak',
  beads: 'bead', mala: 'bead', prostrate: 'bow',
  sit: 'bow', stand: 'bow', hapjang: 'greet', click: 'bead',
  walk: 'step', footstep: 'step',
};

const CEILING = 0.88;
const FLOOR = 0.0001;
const CHANT_RESYNC_TOLERANCE = 0.65;
const CHANT_FILE = new URL('./assets/temple-chant.mp3', import.meta.url);
const MOKTAK_FILE = new URL('./assets/moktak.mp3', import.meta.url);
const VILLAGE_BELL_PARTIALS = [
  [1, .25, 16.6], [1.46, .13, 14.4], [2.52, .22, 12.5], [3.19, .102, 10.8],
  [4.18, .16, 8.4], [5.37, .108, 6.8], [7.16, .075, 4.6], [9.64, .052, 2.6],
  [13.45, .045, 1.28], [18.92, .037, .64], [26.6, .024, .31], [34.48, .015, .17],
];
const randomBetween = (minimum, maximum) => minimum + Math.random() * (maximum - minimum);
const normalizeVolume = value => Math.max(0, Math.min(1, value));

export function createAudio() {
  let context;
  let master;
  let buses;
  let wind;
  let water;
  let noiseBuffer;
  let moktakSample;
  let villageBellImpulse;
  let chantTrack;
  let chantPlayback = 0;
  let enableAttempt = 0;
  let enabled = false;
  let disposed = false;
  let chant = false;
  let chantStartedAt;
  let ambience = 'hall';
  let birdsTimeout;
  let chantTimeout;
  let suspendTimeout;
  const volumes = { ambient: 0.68, chant: 0.4, effects: 0.65 };

  function smooth(param, value, speed = 0.055) {
    if (typeof param.cancelAndHoldAtTime === 'function') {
      param.cancelAndHoldAtTime(context.currentTime);
    } else {
      param.cancelScheduledValues(context.currentTime);
    }
    param.setTargetAtTime(value, context.currentTime, speed);
  }

  function gain(value = 1) {
    const node = context.createGain();
    node.gain.value = value;
    return node;
  }

  function filter(type, frequency, resonance = 0.7) {
    const node = context.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = resonance;
    return node;
  }

  function spread(out, pan) {
    const node = context.createStereoPanner();
    node.pan.value = pan;
    node.connect(out);
    return node;
  }

  function makeNoise(seconds = 8) {
    const buffer = context.createBuffer(2, context.sampleRate * seconds, context.sampleRate);
    for (let channel = 0; channel < 2; channel += 1) {
      const samples = buffer.getChannelData(channel);
      let low = 0;
      let mid = 0;
      const nextSample = () => {
        const white = randomBetween(-1, 1);
        low = 0.991 * low + 0.009 * white;
        mid = 0.873 * mid + 0.127 * white;
        return 2.2 * low + 0.6 * mid + 0.10 * white;
      };
      for (let index = 0; index < samples.length; index += 1) {
        samples[index] = nextSample();
      }
      const crossfadeLength = 1024;
      for (let index = 0; index < crossfadeLength; index += 1) {
        const startWeight = index / crossfadeLength;
        samples[index] = startWeight * samples[index] + (1 - startWeight) * nextSample();
      }
    }
    return buffer;
  }

  function noise() {
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    return source;
  }

  function ambientLayer(type, frequency, resonance, out, rates) {
    const source = noise();
    const voice = filter(type, frequency, resonance);
    const motion = gain(0.68);
    const level = gain(0);
    source.loop = true;
    source.connect(voice).connect(motion).connect(level).connect(out);
    source.start();

    rates.forEach(([rate, amount]) => {
      const oscillator = context.createOscillator();
      oscillator.frequency.value = rate;
      oscillator.connect(gain(amount)).connect(motion.gain);
      oscillator.start();
    });
    return { voice, level };
  }

  function initialize() {
    const AudioContext = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!AudioContext) return false;

    context = new AudioContext();
    master = gain(0);
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 18;
    compressor.ratio.value = 3;
    master.connect(compressor).connect(context.destination);
    buses = Object.fromEntries(Object.entries(volumes).map(([name, level]) => {
      const bus = gain(name === 'chant' && !chant ? 0 : level);
      bus.connect(master);
      return [name, bus];
    }));
    noiseBuffer = makeNoise();
    wind = ambientLayer('lowpass', 620, 0.52, buses.ambient, [[0.091, 0.16], [0.043, 0.15]]);
    water = ambientLayer('bandpass', 1500, 0.65, buses.ambient, [[0.16, 0.12], [0.48, 0.06]]);
    applyAmbience();
    loadMoktak();
    return true;
  }

  async function loadMoktak() {
    try {
      const response = await fetch(MOKTAK_FILE);
      if (response.ok && !disposed) {
        moktakSample = await context.decodeAudioData(await response.arrayBuffer());
      }
    } catch {
      // The synthesized wood strike is available without loading a sample.
    }
  }

  function applyAmbience() {
    const profile = AMBIENCES[ambience];
    smooth(wind.level.gain, profile.wind * 0.28, 0.40);
    smooth(water.level.gain, profile.water * 0.16, 0.40);
    smooth(wind.voice.frequency, profile.cutoff, 0.35);
  }

  function note(out, { time, frequency, endFrequency = frequency, peak, length, attack = 0.008, type = 'sine' }) {
    const oscillator = context.createOscillator();
    const envelope = gain(0);
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, time);
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, time + length);
    envelope.gain.setValueAtTime(FLOOR, time);
    envelope.gain.exponentialRampToValueAtTime(peak, time + attack);
    envelope.gain.exponentialRampToValueAtTime(FLOOR, time + length);
    oscillator.connect(envelope).connect(out);
    oscillator.start(time);
    oscillator.stop(time + length + 0.02);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
    };
  }

  function dust(out, time, frequency, peak, length, type = 'bandpass', attack = 0.006) {
    const source = noise();
    const voice = filter(type, frequency);
    const envelope = gain(0);
    source.connect(voice).connect(envelope).connect(out);
    envelope.gain.setValueAtTime(FLOOR, time);
    envelope.gain.exponentialRampToValueAtTime(peak, time + attack);
    envelope.gain.exponentialRampToValueAtTime(FLOOR, time + length);
    source.start(time, randomBetween(0, noiseBuffer.duration - length));
    source.stop(time + length);
    source.onended = () => {
      source.disconnect();
      voice.disconnect();
      envelope.disconnect();
    };
  }

  function scheduleBirds(first = false) {
    clearTimeout(birdsTimeout);
    if (!enabled || ambience === 'off') return;
    const interval = AMBIENCES[ambience].birds;
    const wait = first ? randomBetween(1.8, 4.8) : interval * randomBetween(0.7, 1.45);
    birdsTimeout = setTimeout(() => {
      if (context.state === 'running') {
        const out = spread(buses.ambient, randomBetween(-0.83, 0.83));
        const start = context.currentTime + 0.02;
        const base = randomBetween(1870, 3020);
        const peak = randomBetween(0.006, 0.014);
        const turns = Math.floor(randomBetween(2, 5));
        for (let index = 0; index < turns; index += 1) {
          const frequency = base * randomBetween(0.9, 1.12);
          const time = start + index * 0.125;
          note(out, { time, frequency, endFrequency: frequency * 1.26, peak, length: 0.095, attack: 0.019 });
          note(out, { time: time + 0.062, frequency: frequency * 1.24, endFrequency: frequency * 0.98, peak: peak * 0.45, length: 0.07 });
        }
        setTimeout(() => out.disconnect(), 1000);
      }
      scheduleBirds();
    }, wait * 1000);
  }

  function scheduleChantTone() {
    clearTimeout(chantTimeout);
    if (!enabled || !chant) return;
    if (context.state === 'running') {
      // Slow synthetic tones suggest a resonant hall without using a vocal recording.
      const start = context.currentTime + 0.04;
      const root = [117, 131, 147, 131][Math.floor(randomBetween(0, 4))];
      for (const [multiple, peak, length] of [[1, 0.051, 5.8], [2, 0.017, 5.1], [3, 0.010, 4.5], [4, 0.004, 3.9]]) {
        note(buses.chant, {
          time: start,
          frequency: root * multiple,
          endFrequency: root * multiple * 0.997,
          peak,
          length,
          attack: 1.15,
        });
      }
    }
    chantTimeout = setTimeout(scheduleChantTone, randomBetween(5400, 7050));
  }

  function stopChant() {
    chantPlayback += 1;
    clearTimeout(chantTimeout);
    chantTrack?.pause();
  }

  function syncChantTrack(force = false) {
    if (!enabled || !chant || chantStartedAt === undefined || !chantTrack) return;
    const duration = chantTrack.duration;
    if (!Number.isFinite(duration) || duration <= 0) return;

    const elapsed = Math.max(0, (performance.now() - chantStartedAt) / 1000);
    const phase = elapsed % duration;
    const offset = Math.abs(chantTrack.currentTime - phase) % duration;
    if (force || Math.min(offset, duration - offset) > CHANT_RESYNC_TOLERANCE) {
      try {
        chantTrack.currentTime = phase;
      } catch {
        // A media element can defer seeking until its metadata is ready.
      }
    }
  }

  function onChantMetadata() {
    syncChantTrack(true);
  }

  function playChant() {
    if (!enabled || !chant || context?.state !== 'running') return;
    const playback = ++chantPlayback;
    try {
      if (!chantTrack) {
        const track = new Audio(CHANT_FILE.href);
        track.loop = true;
        context.createMediaElementSource(track).connect(buses.chant);
        track.addEventListener('loadedmetadata', onChantMetadata);
        chantTrack = track;
      }
      syncChantTrack(true);
      chantTrack.play().catch(() => {
        if (playback === chantPlayback) scheduleChantTone();
      });
    } catch {
      scheduleChantTone();
    }
  }

  function bellVoice(output, time, frequency, peak, tail, ratio) {
    const oscillator = context.createOscillator();
    const envelope = gain(0);
    const attack = ratio < 4 ? .024 : ratio < 9 ? .007 : .002;
    oscillator.frequency.value = frequency;
    envelope.gain.setValueAtTime(FLOOR, time);
    envelope.gain.exponentialRampToValueAtTime(peak, time + attack);
    envelope.gain.exponentialRampToValueAtTime(peak * (ratio < 4 ? .32 : .20), time + tail * .27);
    envelope.gain.exponentialRampToValueAtTime(peak * .025, time + tail * .70);
    envelope.gain.exponentialRampToValueAtTime(FLOOR, time + tail);
    oscillator.connect(envelope).connect(output);
    oscillator.start(time);
    oscillator.stop(time + tail);
    return oscillator;
  }

  function playVillageBell(distance, indoors) {
    if (!enabled || context?.state !== 'running' || !volumes.effects || distance >= BELL_HEARING_DISTANCE) return;
    const time = context.currentTime + .012;
    const far = Math.max(0, distance - 4) / 5;
    const audible = normalizeVolume((BELL_HEARING_DISTANCE - distance) / (BELL_HEARING_DISTANCE - 4));
    const nearby = audible ** 2 / (1 + far ** 1.65) * (indoors ? .48 : 1);
    const sound = filter('lowpass', (900 + 5800 / (1 + far ** .95)) * (indoors ? .66 : 1), .55);
    const level = gain(nearby);
    sound.connect(level).connect(buses.effects);

    if (!villageBellImpulse) {
      const duration = 2.4;
      villageBellImpulse = context.createBuffer(2, Math.round(context.sampleRate * duration), context.sampleRate);
      for (let channel = 0; channel < villageBellImpulse.numberOfChannels; channel++) {
        const samples = villageBellImpulse.getChannelData(channel);
        for (let i = 0; i < samples.length; i++) samples[i] = randomBetween(-1, 1) * (1 - i / samples.length) ** 3.3;
      }
    }
    const reverb = context.createConvolver();
    reverb.buffer = villageBellImpulse;
    const wet = gain(.52 + .35 * (1 - audible));
    level.connect(reverb).connect(wet).connect(buses.effects);
    const fundamental = 82 * randomBetween(.998, 1.002);
    let lastVoice;
    for (const [ratio, peak, tail] of VILLAGE_BELL_PARTIALS) {
      const pitch = fundamental * ratio;
      if (ratio < 9) {
        const main = bellVoice(sound, time, pitch * .998, peak * .64, tail, ratio);
        bellVoice(sound, time, pitch * 1.002, peak * .36, tail, ratio);
        lastVoice ??= main;
      } else bellVoice(sound, time, pitch, peak, tail, ratio);
    }
    dust(sound, time, 410, .050, .19, 'lowpass', .006);
    lastVoice.onended = () => setTimeout(() => {
      sound.disconnect();
      level.disconnect();
      reverb.disconnect();
      wet.disconnect();
    }, villageBellImpulse.duration * 1000);
  }

  const effects = {
    bell(out, time) {
      for (const [frequency, peak, length] of [[126, 0.18, 4.8], [254, 0.090, 4.3], [337, 0.11, 3.1], [510, 0.064, 2.35], [747, 0.039, 1.55], [1189, 0.023, 0.66], [1562, 0.012, 0.38]]) {
        note(out, { time, frequency, peak, length, attack: 0.024 });
      }
      dust(out, time, 850, 0.13, 0.18);
    },
    moktak(out, time, strength) {
      if (moktakSample) {
        const source = context.createBufferSource();
        const hit = gain(strength);
        source.buffer = moktakSample;
        source.connect(hit).connect(out);
        source.onended = () => {
          source.disconnect();
          hit.disconnect();
        };
        source.start(time);
        return;
      }
      const pitch = randomBetween(0.97, 1.03);
      for (const [frequency, peak, length] of [[433, 0.25, 0.20], [757, 0.11, 0.13], [1114, 0.063, 0.11], [1751, 0.029, 0.072]]) {
        note(out, { time, frequency: frequency * pitch, endFrequency: frequency * pitch * 0.985, peak: peak * strength, length, attack: 0.0025 });
      }
      dust(out, time, 1500, 0.26 * strength, 0.08);
    },
    bead(out, time) {
      note(out, { time, frequency: randomBetween(1050, 1470), peak: 0.08, length: 0.045, attack: 0.0025 });
      dust(out, time + 0.009, 2040, 0.23, 0.075);
      dust(out, time + 0.047, 1740, 0.11, 0.041);
    },
    bow(out, time) {
      dust(out, time, 680, 0.15, 0.34, 'bandpass', 0.042);
      dust(out, time + 0.21, 390, 0.115, 0.23, 'lowpass', 0.015);
    },
    greet(out, time) {
      note(out, { time, frequency: 486, peak: 0.034, length: 0.54, attack: 0.04 });
      note(out, { time, frequency: 730, peak: 0.022, length: 0.28, attack: 0.024 });
    },
    step(out, time) {
      dust(out, time, randomBetween(420, 720), 0.075, 0.11, 'lowpass');
    },
  };

  async function setEnabled(value) {
    if (disposed) return false;
    const attempt = ++enableAttempt;
    enabled = Boolean(value);
    clearTimeout(suspendTimeout);
    clearTimeout(birdsTimeout);
    stopChant();

    if (!enabled) {
      if (context) {
        smooth(master.gain, 0, 0.028);
        suspendTimeout = setTimeout(() => {
          if (!enabled && !disposed) context.suspend().catch(() => {});
        }, 150);
      }
      return false;
    }

    try {
      if (!context && !initialize()) {
        enabled = false;
        return false;
      }
      await context.resume();
      if (attempt === enableAttempt && enabled && !disposed) {
        smooth(master.gain, CEILING, 0.065);
        scheduleBirds(true);
        playChant();
        return true;
      }
    } catch {
      if (attempt === enableAttempt) enabled = false;
    }
    return false;
  }

  return {
    setEnabled,
    playVillageBell,
    setVolumes(values) {
      if (disposed) return;
      for (const name of Object.keys(volumes)) {
        if (!Number.isFinite(values?.[name])) continue;
        volumes[name] = normalizeVolume(values[name]);
        if (buses && (name !== 'chant' || chant)) smooth(buses[name].gain, volumes[name]);
      }
    },
    setAmbience(key) {
      const next = Object.hasOwn(AMBIENCES, key) ? key : AMBIENCE_ALIASES[key] ?? 'hall';
      if (next === ambience) return;
      ambience = next;
      if (context && !disposed) {
        applyAmbience();
        scheduleBirds();
      }
    },
    setChant(value, options) {
      if (disposed) return;
      const elapsedSeconds = options?.elapsedSeconds;
      const next = Boolean(value);
      const enteringGroup = chantStartedAt === undefined;
      chantStartedAt = next && Number.isFinite(elapsedSeconds)
        ? performance.now() - Math.max(0, elapsedSeconds) * 1000
        : undefined;
      if (chant === next) {
        syncChantTrack(enteringGroup);
        return;
      }
      chant = next;
      if (buses) smooth(buses.chant.gain, chant ? volumes.chant : 0, 0.09);
      if (chant) playChant();
      else stopChant();
    },
    play(key, options) {
      if (!enabled || context?.state !== 'running') return;
      const canonicalKey = Object.hasOwn(effects, key) ? key : EFFECT_ALIASES[key];
      const strength = Number.isFinite(options?.strength) ? normalizeVolume(options.strength) : 1;
      if (strength && Object.hasOwn(effects, canonicalKey)) {
        effects[canonicalKey](buses.effects, context.currentTime + 0.012, strength);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      enabled = false;
      clearTimeout(birdsTimeout);
      stopChant();
      if (chantTrack) {
        chantTrack.removeEventListener('loadedmetadata', onChantMetadata);
        chantTrack.removeAttribute('src');
        chantTrack.load();
      }
      clearTimeout(suspendTimeout);
      if (context) context.close().catch(() => {});
    },
  };
}
