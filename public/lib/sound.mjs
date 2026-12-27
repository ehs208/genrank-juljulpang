import {action} from './usage.mjs'
import { createMusic } from './music.mjs';

// D 장조 오음계. 젤리가 터지는 순서와 실제 추천 순위를 두 성부로 나눈다.
const scale = [0, 2, 4, 7, 9, 12];
const gap = 0.04;
const clamp = (n, max) => Number.isFinite(n) ? Math.min(max, Math.max(0, Math.floor(n))) : 0;

// 시작과 길이(ms), D4 기준 반음 수, 세기, 첫 순간의 음높이 변화율
const phrases = {
  tap: [[0, 68, 2, 0.54, 0.62], [5, 30, 14, 0.17, -0.18]],
  start: [[0, 96, -5, 0.61, -0.27], [56, 136, 0, 0.64, -0.15], [62, 80, 12, 0.21]],
  clear: [[0, 166, -12, 0.91, 1.9], [2, 50, 0, 0.36, 0.83], [46, 114, 7, 0.39, -0.25]],
  partial: [[0, 108, 2, 0.43, 0.24], [57, 116, -5, 0.35, 0.25]],
  link: [
    [0, 102, 4, 0.62, -0.47], [33, 125, -5, 0.4, 1],
    [37, 117, 12, 0.58, -0.19], [42, 76, 16, 0.25],
  ],
  fever: [
    [0, 160, -5, 0.55, 0.81], [0, 107, 7, 0.46, -0.33], [51, 115, 9, 0.56, -0.29],
    [97, 116, 14, 0.53, -0.17], [148, 208, 19, 0.47], [148, 220, 7, 0.33],
  ],
  finish: [
    [0, 210, -12, 0.7, 0.95], [0, 162, 0, 0.54, -0.22], [74, 141, 7, 0.58],
    [139, 162, 12, 0.57], [234, 184, -5, 0.59, 0.44], [234, 176, 9, 0.57],
    [320, 142, 14, 0.49], [397, 326, -12, 0.66, 0.65], [397, 292, 12, 0.52],
    [410, 271, 16, 0.35], [425, 308, 19, 0.38],
  ],
};

function hit(step, rank) {
  const pitch = scale[step - 1];
  const pluck = rank ? 12 + scale[6 - rank] : pitch + 12;
  return [[0, 111, pitch, 0.83, -0.38], [3, 43, pluck, 0.29, 0.14]];
}

// 탄력이 있는 몸통과 짧은 배음을 합성한다. 무작위 잡음이나 긴 잔향은 두지 않는다.
function render(audio, notes) {
  const rate = Math.min(48000, audio.sampleRate);
  const frames = ms => Math.round(rate * ms / 1000);
  const end = Math.max(...notes.map(([at, length]) => at + length));
  const buffer = audio.createBuffer(1, frames(end), rate);
  const data = buffer.getChannelData(0);
  const relax = Math.exp(-1 / (0.008 * rate));
  const attack = frames(1.8);
  for (const [at, length, key, strength, bend = 0] of notes) {
    const start = frames(at);
    const size = frames(at + length) - start;
    const speed = 2 * Math.PI * 293.665 * 2 ** (key / 12) / rate;
    let phase = 0;
    let tension = 1;
    for (let i = 0; i < size; i++) {
      const envelope = Math.min(1, i / attack) * (1 - i / (size - 1)) ** 2;
      phase += speed * (1 + bend * tension);
      const body = Math.sin(phase + 0.43 * tension * Math.sin(2.31 * phase));
      data[start + i] += strength * envelope * body;
      tension *= relax;
    }
  }
  for (let i = 0; i < data.length; i++) data[i] = 0.26 * Math.tanh(data[i]);
  return buffer;
}

let session;
let stage = 0;
const listeners = new Set();

export function onSoundChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify() {
  for (const listener of listeners) listener();
}

function stopEffects(run) {
  for (const source of run.voices) {
    try { source.stop(); } catch {}
    try { source.disconnect(); } catch {}
  }
  run.voices.clear();
  run.last.clear();
  run.reward = 0;
}

function releaseMusic(run) {
  const player = run.music;
  run.music = undefined;
  try { player?.dispose(); } catch {}
}

// 두 소리가 모두 꺼졌을 때만 공유 장치를 닫는다.
function changed(run) {
  if (session !== run) return;
  if (!run.music && !run.effects && !run.recording) {
    session = undefined;
    const { audio } = run;
    audio.removeEventListener?.('statechange', run.onState);
    try {
      if (audio.state !== 'closed') audio.close?.()?.catch(() => {});
    } catch {}
  }
  notify();
}

function disable() {
  if (!session) return;
  const run = session;
  run.effects = false;
  stopEffects(run);
  releaseMusic(run);
  run.recording?.stop();
  changed(run);
}

function canActivate() {
  return !globalThis.document?.hidden && globalThis.navigator?.userActivation?.isActive !== false;
}

function resume(run, fromTab = false) {
  const { audio } = run;
  if (audio.state === 'closed') return disable();
  if (audio.state === 'running') {
    run.resuming = undefined;
    return true;
  }
  // 탭 복귀 시 자동 재개가 보류된 경우 다음 사용자 입력으로 한 번 더 시도한다.
  const retry = run.resuming?.fromTab && !fromTab && canActivate();
  if (run.resuming && !retry) return true;
  const attempt = { fromTab };
  run.resuming = attempt;
  try {
    audio.resume().then(() => {
      if (run.resuming === attempt) run.resuming = undefined;
    }, () => {
      if (session === run && run.resuming === attempt) disable();
    });
    return true;
  } catch {
    disable();
    return false;
  }
}

function startMusic(run) {
  try {
    if (!run.music) {
      const player = createMusic(run.audio, () => {
        if (session !== run || run.music !== player) return;
        releaseMusic(run);
        changed(run);
      });
      run.music = player;
    }
    run.music.setStage(stage);
    if (run.music.start() === false) releaseMusic(run);
  } catch {
    releaseMusic(run);
  }
}

export function setStage(index) {
  const next = Number.isInteger(index) && index >= 0 && index <= 7 ? index : 0;
  if (next === stage) return;
  stage = next;
  const run = session;
  if (!run?.music || globalThis.document?.hidden) return;
  try {
    run.music.setStage(stage);
  } catch {
    releaseMusic(run);
    changed(run);
  }
}

globalThis.document?.addEventListener?.('visibilitychange', () => {
  const run = session;
  if (!run) return;
  if (globalThis.document.hidden) {
    run.resuming = undefined;
    run.recording?.stop();
    stopEffects(run);
    try {
      run.music?.stop(true);
    } catch {
      releaseMusic(run);
      changed(run);
    }
  } else if (resume(run, true) && run.music) {
    startMusic(run);
    if (!run.music) changed(run);
  }
});
globalThis.addEventListener?.('pagehide', disable);

export function musicOn() { return Boolean(session?.music); }
export function effectsOn() { return Boolean(session?.effects); }
export function recordingOn() { return Boolean(session?.recording); }
export function soundOn() { return musicOn() || effectsOn() || recordingOn(); }

function device() {
  if (!session) {
    const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Context) return notify();
    try {
      const audio = new Context({ latencyHint: 'interactive' });
      const run = { audio, voices: new Set(), clips: new Map(), last: new Map(), reward: 0, effects: false };
      run.onState = () => { if (session === run && audio.state === 'closed') disable(); };
      audio.addEventListener?.('statechange', run.onState);
      session = run;
    } catch {
      return notify();
    }
  }
  return session;
}

// Play the two paths once. Pause the backing track without changing the
// player's music/effects settings, even when the tab disappears mid-phrase.
export function playRecording({ samples, rate }, onEnd) {
  let started=false,completed=false
  if (!canActivate()) {
    action('audio_fail')
    return null
  }
  const run = device();
  if (!run || run.recording || !resume(run)) {
    action('audio_fail')
    return null
  }
  const { audio } = run;
  let source;
  const recording = {
    elapsed: () => Math.max(0,audio.currentTime-recording.start),
    stop() {
      if (run.recording !== recording) return;
      run.recording = undefined;
      try { source.onended = null; source.stop(); source.disconnect(); } catch {}
      if (run.music && !globalThis.document?.hidden) startMusic(run);
      changed(run);
      if (started) action(completed?'audio_end':'audio_stop')
      onEnd(completed);
    }
  };
  run.recording = recording;
  try {
    run.music?.stop(true);
    stopEffects(run);
    const buffer = audio.createBuffer(1,samples.length,rate);
    buffer.getChannelData(0).set(samples);
    source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(audio.destination);
    source.onended = () => {
      completed=true
      recording.stop()
    };
    recording.start = audio.currentTime;
    source.start(recording.start);
    started=true
    action('audio_start')
    notify();
    return recording;
  } catch {
    action('audio_fail')
    recording.stop();
    return null;
  }
}

function setMix(music, effects) {
  if (!music && !effects) return disable();
  const enabling = (music && !musicOn()) || (effects && !effectsOn());
  if (enabling && !canActivate()) return notify();
  session?.recording?.stop();
  const run = device();
  if (!run) return;
  // iOS에서도 사용자 입력을 처리하는 동안 동기적으로 재개를 요청한다.
  if (enabling && !resume(run)) return;
  if (effects !== run.effects) {
    run.effects = effects;
    if (effects) play(run, 'tap');
    else stopEffects(run);
  }
  if (!music) releaseMusic(run);
  else if (!run.music) startMusic(run);
  changed(run);
}

export function toggleMusic() {
  setMix(!musicOn(), effectsOn());
  return musicOn();
}

export function toggleEffects() {
  setMix(musicOn(), !effectsOn());
  return effectsOn();
}

export function toggleSound() {
  const enable = !soundOn();
  setMix(enable, enable);
  return soundOn();
}

function schedule(run, key, now) {
  if (key === 'start') stopEffects(run);
  const last = run.last.get(key) ?? -1;
  let at = now;
  if (key === 'hit') {
    // 한 프레임에 여섯 개를 맞혀도 첫음부터 끝음까지 200ms에 나눠 놓는다.
    at = Math.max(now, last + gap);
    if (at - now > 0.24) return;
  } else {
    if (now - last < gap) return;
    if (key === 'clear' || key === 'partial') {
      // 마지막 젤리에는 저음 타격을 포개고 보너스 선율은 한 박자 뒤로 보낸다.
      at = Math.max(now, run.last.get('hit') ?? 0);
      run.reward = Math.max(run.reward, at + 0.085);
    } else if (key === 'link' || key === 'fever' || key === 'finish') {
      at = Math.max(now, run.reward, (run.last.get('hit') ?? -1) + 0.085);
      run.reward = at + (key === 'fever' ? 0.17 : 0.09);
    }
  }
  run.last.set(key, at);
  return at;
}

function play(run, key, step = 0, combo = 0, rank = 0) {
  const { audio, clips, voices } = run;
  try {
    const pos = clamp(step, 6) || 1;
    const order = clamp(rank, 6);
    const id = key === 'hit' ? `hit-${pos}-${order}` : key;
    if (!clips.has(id)) clips.set(id, render(audio, key === 'hit' ? hit(pos, order) : phrases[key]));
    const at = schedule(run, key, audio.currentTime + 0.004);
    if (at === undefined) return;
    const source = audio.createBufferSource();
    voices.add(source);
    source.buffer = clips.get(id);
    const streak = clamp(combo, 12);
    const lift = streak >= 9 ? 5 : streak >= 6 ? 4 : streak >= 3 ? 2 : 0;
    source.playbackRate.value = 2 ** (lift / 12);
    source.connect(audio.destination);
    source.onended = () => {
      if (voices.delete(source)) source.disconnect();
    };
    source.start(at);
  } catch {
    run.effects = false;
    stopEffects(run);
  }
}

export function ring(key, step, combo, rank) {
  const run = session;
  if (!run || globalThis.document?.hidden || (key !== 'hit' && !Object.hasOwn(phrases, key))) return;
  if (!resume(run) || !run.effects) return;
  play(run, key, step, combo, rank);
  if (!run.effects) changed(run);
}
