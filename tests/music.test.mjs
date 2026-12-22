import assert from 'node:assert/strict';
import test from 'node:test';
import { createMusic } from '../public/lib/music.mjs';

// 실제 스피커를 열지 않고 예약 시간과 음량 곡선을 수집한다.
function studio(t) {
  const timers = new Set(), playing = new Set();
  const clips = [], sources = [], errors = [], pans = [], delays = [];
  t.mock.method(globalThis, 'setInterval', callback => { timers.add(callback); return callback; });
  t.mock.method(globalThis, 'clearInterval', callback => timers.delete(callback));
  function node() {
    return {
      targets: new Set(),
      connect(to) { this.targets.add(to); },
      disconnect() { this.targets.clear(); },
    };
  }
  const audio = {
    state: 'running', currentTime: 0, destination: {}, close: assert.fail,
    createBuffer(channels, size, sampleRate) {
      assert.equal(channels, 1);
      const pcm = new Float32Array(size);
      clips.push(pcm);
      return { getChannelData: () => pcm, sampleRate, duration: size / sampleRate };
    },
    createGain() {
      const events = [];
      return { ...node(), gain: {
        events, value: 1,
        setValueAtTime(value, at) { events.push([value, at]); },
        linearRampToValueAtTime(value, at) { events.push([value, at]); },
      } };
    },
    createStereoPanner() { const pan = {}; pans.push(pan); return { ...node(), pan }; },
    createDelay() { const delayTime = {}; delays.push(delayTime); return { ...node(), delayTime }; },
    createBufferSource() {
      const source = {
        ...node(), playbackRate: { value: 1 },
        start(at) {
          if (audio.fail) throw new Error('start failed');
          this.at = at;
          this.envelope = [...this.targets][0].gain.events;
          playing.add(this);
        },
        stop(at = audio.currentTime) { this.end = at; },
      };
      sources.push(source);
      return source;
    },
  };
  function tick(time) {
    audio.currentTime = time;
    for (const source of playing) {
      if (source.end <= time) {
        source.onended?.();
        playing.delete(source);
      }
    }
    for (const callback of timers) callback();
  }
  const music = createMusic(audio, error => errors.push(error));
  t.after(() => music.dispose());
  return { audio, music, clips, sources, timers, playing, pans, delays, errors, tick };
}

test('재생 전에는 합성과 예약이 없고 정지, 재시작과 영구 해제가 구분된다', t => {
  const { music, clips, sources, timers, tick } = studio(t);
  music.setStage(2);
  assert.equal(clips.length + sources.length + timers.size, 0);
  assert.ok(music.start());
  const count = sources.length;
  const [old] = timers;
  assert.ok(count > 0 && sources.some(source => source.at < 0.03));
  assert.ok(music.start());
  assert.equal(sources.length, count);
  assert.equal(timers.size, 1);
  music.stop();
  assert.equal(timers.size, 0);
  assert.ok(sources.every(source => source.end <= 0.02));
  tick(0.03);
  assert.ok(sources.every(source => !source.targets.size));
  const firstBank = clips.slice();
  assert.ok(music.start());
  assert.deepEqual(clips, firstBank);
  const resumed = sources.length;
  old();
  assert.equal(sources.length, resumed);
  tick(0.12);
  music.stop(true);
  assert.ok(sources.every(source => !source.targets.size && source.end <= 0.12));
  assert.ok(music.start());
  music.dispose();
  assert.equal(music.start(), false);
  assert.equal(timers.size, 0);
  assert.ok(sources.every(source => !source.targets.size));
});

test('판 변경은 예약한 박자를 유지하고, 오래 멈춘 시계가 돌아와도 밀린 음을 쌓지 않는다', t => {
  const { music, sources, timers, tick } = studio(t);
  music.start();
  const [timer] = timers;
  const first = sources.slice();
  for (let i = 1; i <= 7; i++) music.setStage(i);
  assert.deepEqual(sources, first);
  assert.deepEqual([...timers], [timer]);
  tick(0.08);
  assert.ok(first.every(source => source.targets.size));
  tick(0.95);
  const index = sources.length;
  music.setStage(6);
  tick(7200);
  const fresh = sources.slice(index);
  assert.ok(fresh.length > 0 && fresh.length < 12);
  assert.ok(fresh.every(source => source.at >= 7200 && source.at < 7200.35));
});

test('시작 실패와 재생 중 실패 모두 출력을 분리하고 나중에 발생한 실패만 통지한다', t => {
  const { audio, music, timers, errors, sources, tick } = studio(t);
  audio.fail = true;
  assert.equal(music.start(), false);
  assert.equal(errors.length + timers.size, 0);
  assert.ok(sources.every(source => !source.targets.size));
  audio.fail = false;
  assert.ok(music.start());
  audio.fail = true;
  tick(0.1);
  assert.match(errors[0].message, /start failed/);
  assert.equal(timers.size, 0);
  assert.ok(sources.every(source => !source.targets.size));
  audio.state = 'closed';
  assert.equal(music.start(), false);
});

const bar = 4 * 60 / 108;
const loop = bar * 32;
function perform(t) {
  const s = studio(t);
  s.music.setStage(6);
  assert.ok(s.music.start());
  for (let i = 1; i * 0.08 < loop + bar; i++) {
    s.tick(i * 0.08);
    assert.ok(s.playing.size < 24);
  }
  assert.equal(s.errors.length, 0);
  return s;
}

test('32마디에 선율과 반주 변화가 있고 다음 첫 마디가 같은 박자로 이어진다', t => {
  const { sources, pans, delays } = perform(t);
  function phrase(i) {
    return sources.filter(s => s.at >= i * bar && s.at < (i + 1) * bar)
      .map(s => [Math.round(1000 * (s.at - i * bar)), s.buffer.duration, s.playbackRate.value]);
  }
  const bars = Array.from({ length: 32 }, (_, i) => phrase(i));
  assert.ok(new Set(bars.map(p => JSON.stringify(p))).size >= 24);
  assert.deepEqual(phrase(32), bars[0]);
  assert.ok(pans.some(p => p.value < 0) && pans.some(p => p.value > 0));
  assert.ok(delays.length && delays.every(d => d.value > 0 && d.value < 0.1));
  // 새 음 사이에 쉼이 있어도 앞 음의 길이를 포함해 연주가 이어져야 한다.
  let until = 0;
  for (const { at, end } of sources.sort((a, b) => a.at - b.at)) {
    assert.ok(at - until < 0.35, `gap ${until} to ${at}`);
    until = Math.max(until, end);
  }
});

test('한 곡의 모노 합산에 여유가 있고 악기 샘플을 1MiB 이하로 재사용한다', t => {
  const { clips, sources } = perform(t);
  assert.ok(clips.length >= 6 && clips.reduce((n, pcm) => n + pcm.byteLength, 0) < 1024 ** 2);
  assert.ok(clips.every(pcm => pcm.every(Number.isFinite) && Math.abs(pcm[0]) + Math.abs(pcm.at(-1)) === 0));
  const rate = 24000;
  const mix = new Float32Array(Math.round(rate * loop));
  for (const { buffer, playbackRate, at, envelope } of sources) {
    const data = buffer.getChannelData(0);
    const [[gain], [, fade], [, end]] = envelope;
    const start = Math.round(rate * at);
    const step = playbackRate.value * buffer.sampleRate / rate;
    const length = Math.min(mix.length - start, (end - at) * rate, data.length / step);
    for (let i = 0; i < length; i++) {
      const volume = gain * Math.min(1, (end - at - i / rate) / (end - fade));
      mix[start + i] += volume * data[Math.floor(i * step)];
    }
  }
  let peak = 0, energy = 0;
  for (const value of mix) {
    peak = Math.max(peak, Math.abs(value));
    energy += value * value;
  }
  const rms = Math.sqrt(energy / mix.length);
  assert.ok(peak > 0.1 && peak < 0.4 && rms > 0.015 && rms < 0.06, JSON.stringify({ peak, rms }));
});
