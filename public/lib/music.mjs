// 젤리 공장의 점심시간. D 장조, 108 BPM. 한 마디를 16칸으로 나눈다.
const stepTime = 60 / 108 / 4;
const rate = 24000;
const center = { mallet: 69, keys: 62, reed: 66, bass: 42, kick: 0, rim: 0, sand: 0, wood: 0 };
const pan = { mallet: -0.09, keys: -0.39, reed: 0.35, rim: 0.12, sand: -0.33, wood: 0.42 };

// 악기마다 한 음만 만들고 연주할 때 높이와 길이를 바꾼다.
// 각 배음은 두 샘플로 다음 값을 구하는 감쇠 정현파다.
function sample(audio, part) {
  const seconds = { mallet: 1, keys: 1.35, reed: 1.2, bass: 1.1, kick: 0.29, rim: 0.18, sand: 0.13, wood: 0.17 };
  const clip = audio.createBuffer(1, Math.ceil(seconds[part] * rate), rate);
  const data = clip.getChannelData(0);
  const base = center[part] ? 440 * 2 ** ((center[part] - 69) / 12) : 1;
  function partial(ratio, amplitude, decay) {
    const angle = 2 * Math.PI * base * ratio / rate;
    const loss = Math.exp(-decay / rate);
    const a = 2 * loss * Math.cos(angle), b = loss ** 2;
    let y = 0, z = -amplitude * Math.sin(angle) / loss;
    for (let i = 0; i < data.length; i++) {
      data[i] += y;
      const next = a * y - b * z;
      z = y;
      y = next;
    }
  }
  function brush(strength, decay, smooth, delay = 0) {
    let seed = 107 + delay, low = 0, high = 0;
    const loss = Math.exp(-decay / rate);
    for (let i = delay; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      low += smooth * (seed / 2147483648 - 1 - low);
      high += 0.19 * (low - high);
      data[i] += strength * (low - high);
      strength *= loss;
    }
  }

  let attack = 0.002;
  switch (part) {
    case 'mallet':
      partial(1, 1, 4.9);
      partial(2.003, 0.39, 11);
      partial(3.98, 0.37, 33);
      partial(7.65, 0.18, 73);
      brush(0.12, 100, 0.62);
      break;
    case 'keys':
      attack = 0.012;
      partial(1, 0.73, 2.8);
      partial(1.004, 0.32, 3.4);
      partial(2, 0.34, 5.8);
      partial(3.01, 0.17, 10);
      partial(5.02, 0.07, 17);
      break;
    case 'reed':
      attack = 0.042;
      partial(1, 0.72, 1.55);
      partial(0.995, 0.31, 1.85);
      partial(2.01, 0.17, 2.9);
      partial(3, 0.32, 3.6);
      partial(5.01, 0.09, 4);
      brush(0.08, 7, 0.45);
      break;
    case 'bass':
      attack = 0.004;
      partial(1, 1, 2.7);
      partial(2, 0.61, 3.5);
      partial(3.002, 0.38, 5.4);
      partial(4.006, 0.2, 9);
      partial(5.01, 0.15, 18);
      partial(8.03, 0.09, 39);
      break;
    case 'kick':
      for (let i = 0; i < data.length; i++) {
        const t = i / rate;
        const a = 2 * Math.PI * 60 * t + 14 * (1 - Math.exp(-58 * t));
        data[i] = (Math.sin(a) + 0.24 * Math.sin(2 * a)) * Math.exp(-17 * t);
      }
      brush(0.28, 240, 0.77);
      break;
    case 'rim':
      partial(327, 0.68, 47);
      partial(739, 0.43, 58);
      partial(1510, 0.22, 89);
      brush(1.14, 41, 0.69);
      brush(0.69, 34, 0.57, 184);
      break;
    case 'sand':
      attack = 0.009;
      brush(1, 42, 0.97);
      break;
    case 'wood':
      partial(533, 0.76, 34);
      partial(835, 0.48, 49);
      partial(1616, 0.23, 78);
      brush(0.23, 100, 0.8);
      break;
  }
  for (let i = 0; i < data.length; i++) {
    data[i] *= Math.min(1, i / (rate * attack), (data.length - 1 - i) / 240);
  }
  return clip;
}

// 베이스 근음과 건반 보이싱. 같은 선율에 다른 저음을 받치는 구간이 있다.
const harmony = {
  D: [38, 57, 62, 66],
  Bm7: [35, 57, 62, 66],
  Gmaj9: [43, 57, 59, 62, 66],
  A9: [33, 55, 61, 64, 71],
  'D/F#': [42, 57, 62, 64],
  Em7: [40, 55, 59, 62],
  'F#m7': [42, 57, 61, 64],
  G6: [43, 55, 59, 64],
  A13: [33, 55, 61, 64, 66],
};
const chart = [
  'D', 'Bm7', 'Gmaj9', 'A9', 'D/F#', 'Bm7', 'Em7', 'A13',
  'D', 'Bm7', 'Gmaj9', 'A13', 'F#m7', 'Bm7', 'Em7', 'D',
  'Gmaj9', 'F#m7', 'Em7', 'A9', 'G6', 'Bm7', 'Em7', 'A13',
  'D', 'Bm7', 'Gmaj9', 'A9', 'D/F#', 'G6', 'Em7', 'A13',
];

// 마디 안의 위치, MIDI 음높이, 길이. 나무 건반과 리드가 가운데 여덟 마디에서 자리를 바꾼다.
const hook = [[0,66,2],[3,69,2],[6,71,3],[10,69,1],[12,66,2]];
const tune = [
  hook,
  [[0,64,2],[3,62,4],[13,62,1],[15,64,1]],
  [[0,66,2],[3,69,2],[6,71,2],[9,74,3],[13,71,2]],
  [[0,69,4],[6,64,2],[10,66,1],[12,64,2]],
  [[0,66,2],[3,69,2],[6,71,3],[10,69,2],[13,76,2]],
  [[0,74,4],[6,71,2],[9,66,2],[12,69,2]],
  [[2,67,2],[5,71,2],[8,69,3],[12,67,2]],
  [[0,66,2],[3,64,4],[12,61,1],[14,64,1]],

  hook,
  [[0,62,3],[5,66,1],[7,69,2],[10,71,3],[14,74,2]],
  [[2,71,3],[6,69,2],[9,66,2],[12,64,2]],
  [[0,64,1],[2,66,2],[5,69,4],[12,64,2]],
  [[0,66,2],[3,69,2],[6,73,3],[10,69,1],[12,64,2]],
  [[0,62,2],[3,66,2],[6,69,3],[11,71,2],[14,74,2]],
  [[2,71,2],[5,69,1],[7,67,3],[11,66,1],[13,64,2]],
  [[0,62,6],[10,57,2],[13,62,2]],

  [[0,67,4],[6,71,4],[12,69,2]],
  [[0,66,5],[8,64,3],[12,61,2]],
  [[0,62,4],[6,64,2],[9,67,3],[13,71,2]],
  [[0,69,6],[10,64,3]],
  [[2,67,3],[6,71,3],[10,74,4]],
  [[0,71,3],[5,69,2],[8,66,5]],
  [[0,64,4],[6,67,3],[10,66,2],[13,62,2]],
  [[0,61,3],[4,64,3],[8,69,4]],

  hook,
  [[0,64,2],[3,62,3],[8,66,1],[10,69,2],[13,71,2]],
  [[0,74,3],[5,71,2],[8,69,2],[11,66,1],[13,64,2]],
  [[0,69,5],[8,64,2],[11,66,1],[13,69,2]],
  [[0,74,2],[3,73,2],[6,69,2],[9,66,4]],
  [[0,67,2],[3,69,2],[6,71,2],[10,74,2],[13,71,2]],
  [[0,69,3],[5,67,2],[8,64,4],[13,62,2]],
  [[0,61,2],[3,64,3],[8,57,2],[12,62,1],[14,64,1]],
];
const replies = {
  1: [[7,59,2],[10,62,2]], 3: [[4,61,2],[7,57,3]],
  5: [[4,62,2],[7,59,3]], 7: [[7,57,2],[9,61,2]],
  9: [[0,59,3],[4,62,3]], 11: [[9,61,2],[12,57,3]],
  13: [[8,62,2],[11,66,3]], 15: [[5,66,2],[8,69,2]],
  16: [[11,62,1],[13,66,2]], 17: [[5,69,1],[7,66,2]],
  18: [[4,59,1],[6,62,1]], 19: [[8,69,2],[11,71,1],[14,69,2]],
  20: [[0,62,1],[2,64,1]], 21: [[12,62,1],[14,66,1]],
  22: [[4,59,2],[7,62,1]], 23: [[10,64,1],[12,61,1],[14,64,1]],
  25: [[4,59,2],[7,62,2]], 27: [[5,61,1],[7,64,2]],
  28: [[11,62,2],[14,57,2]], 30: [[9,59,2],[12,55,2]],
};

// 16분음표 단위로 나눈 베이스와 피아노 리듬.
const bassLines = [
  [[0,0,4],[6,7,1],[8,12,2],[11,7,2]],
  [[0,0,3],[5,12,1],[7,7,3],[12,0,2]],
  [[0,0,4],[6,0,1],[9,7,2],[12,12,2]],
  [[0,0,3],[5,7,2],[8,12,3],[13,7,1]],
];
const keys = [
  [[2,2],[7,1],[10,4]],
  [[0,3],[6,2],[11,2]],
  [[2,3],[8,2],[13,2]],
  [[0,2],[5,2],[10,3]],
];
function score(tick, stage, play) {
  const bar = Math.floor(tick / 16), pos = tick % 16;
  const ending = stage === 7;
  const bridge = bar >= 16 && bar < 24;
  const lift = (bar >= 8 && bar < 16) || bar >= 24;
  const space = ending || (bridge && bar < 20);
  const fill = bar % 8 === 7;
  const groove = (bar + (lift ? 2 : 0)) % 4;
  const [root, ...chord] = harmony[chart[bar]];

  for (const [at, note, length] of tune[bar]) {
    if (at !== pos) continue;
    const weight = (length === 1 ? 0.74 : pos % 4 ? 0.92 : 1) * (note >= 73 ? 0.87 : 1);
    play(bridge || ending ? 'reed' : 'mallet', note, length, weight * (ending ? 0.047 : bridge ? 0.066 : 0.082), 0.004);
  }
  for (const [at, note, length] of replies[bar] ?? []) {
    if (at === pos) play(bridge || ending ? 'mallet' : 'reed', note, length, stage >= 3 ? 0.039 : 0.033, 0.013);
  }

  const line = space ? [[0,0,6],[9,7,3]] : bassLines[groove];
  for (const [at, interval, length] of line) {
    if (at === pos) play('bass', root + interval, length, (interval ? 0.034 : 0.045) * (ending ? 0.76 : 1), 0.003);
  }
  if (!space && pos === 15 && (fill || (stage >= 4 && bar % 4 === 1))) {
    const next = harmony[chart[(bar + 1) % 32]][0];
    play('bass', next - 1, 0.8, 0.026);
  }
  for (const [at, length] of space ? [[0,5],[9,4]] : keys[groove]) {
    if (at !== pos) continue;
    const strength = (at === 0 ? 0.020 : 0.025) * (length === 1 ? 0.76 : 1);
    chord.forEach((note, i) => play('keys', note, length, strength, 0.005 * i));
  }

  if (pos === 0 || (!space && pos === [9,7,10,8][groove])) {
    play('kick', 0, 2, (pos ? 0.064 : 0.078) * (ending ? 0.56 : 1));
  }
  if (!ending && (pos === 12 || (!space && pos === 4))) play('rim', 0, 1, pos === 4 ? 0.044 : 0.05, 0.011);
  if (!space && pos % 4 === 2) play('sand', pos === 6 ? 1 : 0, 1, [0.03,0.045,0.029,0.04][pos >> 2], 0.007);
  if (!space && (lift || stage >= 2) && (pos === 5 || pos === 15)) play('sand', -1, 1, 0.018);
  if (!space && (stage >= 1 || lift) && pos === (bar % 2 ? 3 : 11)) play('wood', bar % 2 ? 0 : -5, 1, 0.026);
  if (!space && (fill || (stage >= 5 && bar % 4 === 3)) && pos >= 13) {
    play('wood', [2,-3,-7][pos - 13], 1, pos === 14 ? 0.034 : 0.021);
  }
  if (!space && stage === 6 && bar % 2 === 0 && pos === 7) play('kick', 3, 1, 0.039);
}

// 저역은 가운데 둔다. 반주와 선율에만 짧은 반사음 두 개를 보낸다.
function makeBus(audio, master) {
  const bus = {};
  if (!audio.createStereoPanner) return bus;
  function position(value) {
    const node = audio.createStereoPanner();
    node.pan.value = value;
    node.connect(master);
    return node;
  }
  for (const [part, value] of Object.entries(pan)) bus[part] = position(value);
  if (audio.createDelay) {
    for (const [seconds, gain, side] of [[0.031, 0.16, 0.71], [0.067, 0.11, -0.76]]) {
      const delay = audio.createDelay(0.1);
      const level = audio.createGain();
      delay.delayTime.value = seconds;
      level.gain.value = gain;
      delay.connect(level);
      level.connect(position(side));
      for (const part of ['mallet', 'keys', 'reed']) bus[part].connect(delay);
    }
  }
  return bus;
}

export function createMusic(audio, onError = () => {}) {
  const clips = new Map();
  let active, fading, disposed = false, stage = 0;

  function play(run, at, part, note, length, volume, lag = 0) {
    if (!clips.has(part)) clips.set(part, sample(audio, part));
    const source = audio.createBufferSource();
    const level = audio.createGain();
    source.buffer = clips.get(part);
    const speed = 2 ** ((note - center[part]) / 12);
    source.playbackRate.value = speed;
    at += lag;
    const end = at + Math.min(source.buffer.duration / speed, length * stepTime + 0.055);
    level.gain.setValueAtTime(volume, at);
    level.gain.setValueAtTime(volume, end - 0.052);
    level.gain.linearRampToValueAtTime(0, end);
    function release() {
      if (!source.onended) return;
      source.onended = null;
      source.disconnect();
      level.disconnect();
      run.voices.delete(source);
      if (fading === run && !run.voices.size) {
        run.master.disconnect();
        fading = undefined;
      }
    }
    source.onended = release;
    try {
      source.connect(level);
      level.connect(run.bus[part] ?? run.master);
      source.start(at);
      run.voices.set(source, release);
      source.stop(end);
    } catch (error) {
      release();
      throw error;
    }
  }

  function pump(run, horizon = 0.3) {
    if (audio.state === 'closed') throw new Error('Audio closed');
    const now = audio.currentTime;
    // 탭이나 게임이 오래 멈췄을 때 지난 박자를 몰아서 연주하지 않는다.
    run.tick = Math.max(run.tick, Math.floor((now - run.origin) / stepTime));
    while (run.origin + run.tick * stepTime < now + horizon) {
      const tick = run.tick++;
      const time = run.origin + tick * stepTime + (tick % 2 ? 0.014 : 0);
      if (time >= now) score(tick % 512, stage, play.bind(null, run, time));
    }
  }

  function silence(run) {
    if (fading === run) fading = undefined;
    run.master.disconnect();
    for (const [source, release] of run.voices) {
      try { source.stop(); } catch { /* 이미 닫힌 출력 */ }
      release();
    }
  }

  function stop(immediate = false) {
    if (fading && immediate) silence(fading);
    const run = active;
    if (!run) return;
    active = undefined;
    if (run.timer !== undefined) clearInterval(run.timer);
    if (immediate || !run.voices.size || audio.state !== 'running') return silence(run);
    fading = run;
    const now = audio.currentTime;
    run.master.gain.setValueAtTime(1, now);
    run.master.gain.linearRampToValueAtTime(0, now + 0.015);
    for (const source of run.voices.keys()) source.stop(now + 0.015);
  }

  function start() {
    if (active) return true;
    if (disposed || audio.state === 'closed' || !audio.createGain) return false;
    try {
      if (fading) silence(fading);
      const master = audio.createGain();
      const bus = makeBus(audio, master);
      const run = { master, bus, voices: new Map(), origin: audio.currentTime + 0.018, tick: 0 };
      active = run;
      master.connect(audio.destination);
      // 첫 박의 악기만 즉시 만들고 나머지는 다음 예약 때 준비한다.
      pump(run, 0.19);
      run.timer = setInterval(() => {
        if (active !== run) return;
        try { pump(run); } catch (error) { stop(true); onError(error); }
      }, 80);
      return true;
    } catch {
      stop(true);
      return false;
    }
  }

  return {
    start, stop,
    setStage(index) { stage = Number.isInteger(index) && index >= 0 && index <= 7 ? index : 0; },
    dispose() { disposed = true; stop(true); clips.clear(); },
  };
}
