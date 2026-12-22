import assert from 'node:assert/strict';
import test from 'node:test';

let serial = 0;
const cues = ['hit', 'clear', 'partial', 'fever', 'link', 'start', 'tap', 'finish'];

// 실제 출력 장치를 열지 않고 모노 파형과 Web Audio 예약만 수집한다.
async function fixture(t, { rate = 44100, support = true, pending = false, music = false } = {}) {
  const contexts = [];
  const sources = [];
  const timers = new Set();
  const page = new EventTarget();
  const doc = Object.assign(new EventTarget(), { hidden: false });
  const activation = { isActive: true };
  t.after(() => {
    page.dispatchEvent(new Event('pagehide'));
    assert.equal(timers.size, 0);
    assert.ok(contexts.every(ctx => ctx.state === 'closed'));
  });
  class Context extends EventTarget {
    currentTime = 0;
    sampleRate = rate;
    state = pending ? 'suspended' : 'running';
    destination = {};
    constructor() {
      super();
      if (support === 'blocked') throw new Error('Audio unavailable');
      if (!music) this.createGain = undefined;
      contexts.push(this);
    }
    resume() {
      return new Promise((resolve, reject) => {
        this.resolve = () => { this.state = 'running'; resolve(); };
        this.reject = reject;
      });
    }
    async close() { this.state = 'closed'; }
    createBuffer(channels, length, sampleRate) {
      assert.equal(channels, 1);
      const data = new Float32Array(length);
      return { getChannelData: () => data, sampleRate, duration: length / sampleRate };
    }
    createGain() {
      return {
        gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {} },
        connect(node) { this.output = node; },
        disconnect() { this.output = null; },
      };
    }
    createBufferSource() {
      const audio = this;
      const source = {
        playbackRate: { value: 1 },
        start(at) {
          if (audio.fail === this.kind) throw new Error('Playback unavailable');
          this.at = at;
        },
        stop(at) { this.stopped = true; this.stopAt = at ?? audio.currentTime; },
        connect(node) {
          this.output = node;
          this.kind = node === audio.destination ? 'effects' : 'music';
        },
        disconnect() { this.output = null; },
      };
      sources.push(source);
      return source;
    }
  }
  function replace(key, value) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
  }
  replace('AudioContext', support && support !== 'webkit' ? Context : undefined);
  replace('webkitAudioContext', support === 'webkit' ? Context : undefined);
  replace('document', doc);
  replace('addEventListener', page.addEventListener.bind(page));
  replace('navigator', { userActivation: activation });
  replace('localStorage', { getItem: () => '1', setItem: assert.fail });
  replace('setInterval', callback => { timers.add(callback); return callback; });
  replace('clearInterval', callback => timers.delete(callback));
  const sound = await import(`../public/lib/sound.mjs?case=${serial++}`);
  return { ...sound, contexts, sources, page, doc, activation, timers };
}

test('저장값이나 게임 동작만으로는 소리를 켜지 않는다', async t => {
  const s = await fixture(t);
  assert.equal(s.soundOn(), false);
  for (const cue of cues) s.ring(cue, 3, 5, 1);
  s.activation.isActive = false;
  assert.equal(s.toggleSound(), false);
  s.activation.isActive = true;
  s.doc.hidden = true;
  assert.equal(s.toggleSound(), false);
  assert.equal(s.contexts.length, 0);
});

for (const support of [false, 'blocked']) {
  test(`Web Audio를 쓸 수 없으면 조용히 계속한다 (${support})`, async t => {
    const s = await fixture(t, { support });
    assert.equal(s.toggleSound(), false);
    s.ring('hit');
    assert.equal(s.soundOn(), false);
    assert.equal(s.sources.length, 0);
  });
}

test('켜기 확인음, 탭 숨김, 재시작, 음소거와 페이지 이탈이 예약음까지 제어한다', async t => {
  const s = await fixture(t);
  assert.equal(s.toggleSound(), true);
  const [ctx] = s.contexts;
  assert.equal(s.sources[0].output, ctx.destination);
  s.ring('toString');
  assert.equal(s.sources.length, 1);
  for (let i = 1; i <= 6; i++) s.ring('hit', i);
  s.ring('clear');
  s.ring('fever');
  assert.ok(s.sources.at(-1).at > ctx.currentTime + 0.25);
  s.doc.hidden = true;
  s.doc.dispatchEvent(new Event('visibilitychange'));
  assert.ok(s.sources.every(src => src.stopped && !src.output));
  const count = s.sources.length;
  s.ring('hit');
  s.doc.hidden = false;
  s.doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(s.sources.length, count);
  s.ring('hit');
  assert.ok(s.sources.at(-1).at < ctx.currentTime + 0.005);
  s.ring('finish');
  s.ring('start');
  assert.ok(s.sources.slice(0, -1).every(src => src.stopped));
  s.ring('hit');
  s.ring('hit', 2);
  assert.equal(s.toggleSound(), false);
  assert.ok(s.sources.every(src => src.stopped && !src.output));
  assert.equal(ctx.state, 'closed');
  assert.equal(s.toggleSound(), true);
  s.page.dispatchEvent(new Event('pagehide'));
  assert.equal(s.soundOn(), false);
  assert.equal(s.contexts[1].state, 'closed');
});

test('늦게 도착한 오디오 재개 실패나 종료 신호가 다시 켠 소리를 끄지 않는다', async t => {
  const s = await fixture(t, { pending: true });
  assert.equal(s.toggleSound(), true);
  assert.equal(s.toggleSound(), false);
  assert.equal(s.toggleSound(), true);
  s.contexts[0].reject(new Error('Cancelled'));
  s.sources[0].onended();
  await Promise.resolve();
  assert.equal(s.soundOn(), true);
  assert.equal(s.sources[1].output, s.contexts[1].destination);
  s.contexts[1].reject(new Error('Blocked'));
  await Promise.resolve();
  assert.equal(s.soundOn(), false);
  assert.equal(s.sources[1].output, null);
});

test('공통 출처 보너스를 먼저 호출해도 마지막 젤리와 완주음 뒤에 이어진다', async t => {
  const s = await fixture(t);
  s.toggleSound();
  const [ctx] = s.contexts;
  ctx.currentTime = 1;
  for (let i = 1; i <= 4; i++) s.ring('hit', i, 3, i);
  s.ring('link', 4, 3);
  s.ring('clear', 4, 3);
  s.ring('fever', 4, 3);
  const [hit, link, clear, fever] = s.sources.slice(-4);
  assert.equal(clear.at, hit.at);
  assert.ok(link.at - clear.at > 0.08);
  assert.ok(fever.at - link.at > 0.08);
  for (const source of s.sources) source.onended();
  ctx.currentTime = 2;
  s.ring('hit', 1);
  assert.equal(s.sources.at(-1).at, 2.004);
  s.toggleSound();
  assert.ok(s.sources.slice(0, -1).every(source => !source.stopped && !source.output));
});

test('한 프레임의 여섯 음은 오음계로 오르고 실제 순위는 짧은 윗음만 바꾼다', async t => {
  const s = await fixture(t, { rate: 48000 });
  s.toggleSound();
  const [ctx] = s.contexts;
  ctx.currentTime = 1;
  for (let i = 1; i <= 6; i++) s.ring('hit', i, 0, i);
  const line = s.sources.slice(1);
  assert.equal(line.length, 6);
  for (const [i, source] of line.entries()) {
    assert.ok(Math.abs(source.at - 1.004 - 0.04 * i) < 1e-6);
    const pcm = source.buffer.getChannelData(0);
    const zeroes = [];
    for (let j = 2400; j < 4700; j++) if (pcm[j - 1] < 0 && pcm[j] >= 0) zeroes.push(j);
    const hz = 48000 * (zeroes.length - 1) / (zeroes.at(-1) - zeroes[0]);
    assert.ok(Math.abs(hz - [293.66, 329.63, 369.99, 440, 493.88, 587.33][i]) < 1);
  }
  ctx.currentTime = 2;
  s.ring('hit', 1, 0, 6);
  const first = line[0].buffer.getChannelData(0);
  const sixth = s.sources.at(-1).buffer.getChannelData(0);
  assert.notDeepEqual(first.subarray(0, 2100), sixth.subarray(0, 2100));
  assert.deepEqual(first.subarray(2300), sixth.subarray(2300));
  const rates = [0, 3, 6, 9, 12, 200].map(combo => {
    ctx.currentTime += 0.5;
    s.ring('hit', 1, combo, 1);
    assert.equal(s.sources.at(-1).buffer, line[0].buffer);
    return s.sources.at(-1).playbackRate.value;
  });
  assert.ok(rates[0] < rates[1] && rates[1] < rates[2] && rates[2] < rates[3]);
  assert.equal(rates[3], rates[4]);
  assert.equal(rates[4], rates[5]);
});

test('동시 입력한 타격, 완주, 연쇄, 피버와 결산을 합쳐도 파형에 여유가 있다', async t => {
  const s = await fixture(t, { rate: 96000 });
  s.toggleSound();
  const [ctx] = s.contexts;
  s.ring('start');
  s.ring('partial');
  for (const combo of [0, 3, 6, 9, 12]) {
    ctx.currentTime += 2;
    const offset = s.sources.length;
    for (let i = 1; i <= 6; i++) s.ring('hit', i, combo, 7 - i);
    for (const key of ['clear', 'link', 'fever', 'finish']) s.ring(key, 6, combo);
    const voices = s.sources.slice(offset);
    assert.equal(voices.length, 10);
    assert.equal(voices[5].at, voices[6].at);
    for (let i = 7; i < 10; i++) assert.ok(voices[i].at - voices[i - 1].at >= 0.08);
    const mix = new Float32Array(48000 * 2);
    for (const voice of voices) {
      const pcm = voice.buffer.getChannelData(0);
      const speed = voice.playbackRate.value;
      const start = Math.round((voice.at - ctx.currentTime) * 48000);
      for (let j = 0; j * speed < pcm.length; j++) mix[start + j] += pcm[Math.floor(j * speed)];
    }
    const peak = mix.reduce((value, sample) => Math.max(value, Math.abs(sample)), 0);
    assert.ok(peak > 0.2 && peak < 0.5, `combo ${combo}, peak ${peak}`);
  }
  for (const { buffer } of s.sources) {
    const pcm = buffer.getChannelData(0);
    assert.ok(buffer.duration <= 0.75);
    assert.equal(Math.abs(pcm[0]) + Math.abs(pcm.at(-1)), 0);
    assert.ok(pcm.every(x => Math.abs(x) <= 0.261));
    assert.ok(pcm.some(x => Math.abs(x) > 0.08));
  }
});

function settings(s) {
  return [s.soundOn(), s.musicOn(), s.effectsOn()];
}

function hide(s, hidden) {
  s.doc.hidden = hidden;
  s.doc.dispatchEvent(new Event('visibilitychange'));
}

test('배경음악과 효과음은 하나의 장치에서 따로 켜고 전체 버튼으로 함께 끈다', async t => {
  const s = await fixture(t, { support: 'webkit', music: true });
  assert.deepEqual(settings(s), [false, false, false]);
  const updates = [];
  const unsubscribe = s.onSoundChange(() => updates.push(settings(s)));
  s.setStage(5);
  assert.equal(s.contexts.length, 0);
  assert.equal(s.toggleMusic(), true);
  assert.deepEqual(settings(s), [true, true, false]);
  const [ctx] = s.contexts;
  const [timer] = s.timers;
  assert.equal(s.timers.size, 1);
  const first = s.sources.slice();
  assert.ok(first.length && first.every(src => src.kind === 'music'));
  for (const cue of cues) s.ring(cue);
  assert.equal(s.sources.length, first.length);

  assert.equal(s.toggleEffects(), true);
  assert.equal(s.sources.at(-1).output, ctx.destination);
  s.ring('hit');
  s.ring('finish');
  s.ring('start');
  s.setStage(7);
  assert.ok(s.sources.slice(first.length, -1).every(src => src.stopped && !src.output));
  assert.ok(first.every(src => src.output && src.stopAt > ctx.currentTime));
  assert.deepEqual([...s.timers], [timer]);
  assert.equal(s.toggleMusic(), false);
  assert.equal(s.timers.size, 0);
  assert.equal(s.sources.at(-1).output, ctx.destination);
  assert.equal(s.contexts.length, 1);
  assert.equal(s.toggleSound(), false);
  assert.equal(ctx.state, 'closed');
  assert.deepEqual(updates, [
    [true, true, false], [true, true, true], [true, false, true], [false, false, false],
  ]);
  unsubscribe();
  assert.equal(s.toggleSound(), true);
  assert.deepEqual(settings(s), [true, true, true]);
  assert.equal(s.toggleEffects(), false);
  assert.deepEqual(settings(s), [true, true, false]);
  assert.equal(s.timers.size, 1);
  assert.equal(s.toggleSound(), false);
  assert.equal(s.timers.size, 0);
  assert.equal(updates.length, 4);
});

test('숨긴 탭은 예약까지 멈추고 복귀하면 켰던 음악만 한 번 시작한다', async t => {
  const s = await fixture(t, { music: true });
  s.toggleSound();
  s.ring('hit', 1);
  s.ring('hit', 2);
  const [ctx] = s.contexts;
  const old = s.sources.slice();
  assert.ok(old.some(src => src.kind === 'music' && src.at > 0));
  hide(s, true);
  assert.equal(s.timers.size, 0);
  assert.ok(old.every(src => src.stopped && src.stopAt <= ctx.currentTime && !src.output));
  assert.deepEqual(settings(s), [true, true, true]);
  s.ring('finish');
  s.setStage(6);
  s.toggleEffects();
  assert.equal(s.sources.length, old.length);
  hide(s, false);
  hide(s, false);
  assert.equal(s.timers.size, 1);
  assert.equal(s.contexts.length, 1);
  assert.ok(s.sources.length > old.length);
  assert.ok(s.sources.slice(old.length).every(src => src.kind === 'music'));
  s.page.dispatchEvent(new Event('pagehide'));
  assert.deepEqual(settings(s), [false, false, false]);
  assert.equal(ctx.state, 'closed');
  assert.equal(s.timers.size, 0);
  assert.ok(s.sources.every(src => !src.output));
  hide(s, false);
  assert.equal(s.contexts.length, 1);
  assert.equal(s.timers.size, 0);
});

test('기능 미지원과 활성화 차단을 알리고 켜지 못한 음악은 효과음을 막지 않는다', async t => {
  const s = await fixture(t);
  const updates = [];
  s.onSoundChange(() => updates.push(settings(s)));
  s.activation.isActive = false;
  assert.equal(s.toggleEffects(), false);
  assert.equal(s.toggleMusic(), false);
  s.activation.isActive = true;
  hide(s, true);
  assert.equal(s.toggleMusic(), false);
  assert.equal(s.contexts.length, 0);
  hide(s, false);
  assert.equal(s.toggleMusic(), false);
  assert.equal(s.contexts[0].state, 'closed');
  assert.deepEqual(updates, Array(4).fill([false, false, false]));
  assert.equal(s.toggleSound(), true);
  assert.deepEqual(settings(s), [true, false, true]);
  s.ring('hit');
  assert.equal(s.sources.at(-1).output, s.contexts[1].destination);
  hide(s, true);
  hide(s, false);
  assert.deepEqual(settings(s), [true, false, true]);
  assert.equal(s.timers.size, 0);
});

test('음악 예약 실패와 효과음 재생 실패는 각각 실패한 소리만 끈다', async t => {
  const s = await fixture(t, { music: true });
  const updates = [];
  s.onSoundChange(() => updates.push(settings(s)));
  s.toggleSound();
  const [ctx] = s.contexts;
  const [stale] = s.timers;
  ctx.fail = 'music';
  ctx.currentTime = 1;
  stale();
  assert.deepEqual(updates.at(-1), [true, false, true]);
  assert.equal(s.timers.size, 0);
  assert.equal(s.toggleMusic(), false);
  s.ring('hit', 4);
  assert.equal(s.sources.at(-1).output, ctx.destination);
  ctx.fail = 'effects';
  assert.equal(s.toggleMusic(), true);
  stale();
  assert.deepEqual(settings(s), [true, true, true]);
  s.ring('finish');
  assert.deepEqual(updates.at(-1), [true, true, false]);
  assert.ok(s.sources.filter(src => src.kind === 'effects').every(src => !src.output));
  assert.equal(s.timers.size, 1);
  const count = s.sources.length;
  ctx.currentTime += 1;
  for (const pump of s.timers) pump();
  assert.ok(s.sources.length > count);
  assert.equal(s.toggleEffects(), false);
  assert.equal(ctx.state, 'running');
  ctx.fail = undefined;
  assert.equal(s.toggleEffects(), true);
  assert.equal(s.contexts.length, 1);
  ctx.state = 'closed';
  ctx.dispatchEvent(new Event('statechange'));
  assert.deepEqual(updates.at(-1), [false, false, false]);
  assert.equal(s.timers.size, 0);
});

test('음악만 재개할 때 이전 탭의 늦은 응답은 무시하고 이번 재개 실패를 알린다', async t => {
  const s = await fixture(t, { music: true, pending: true });
  const updates = [];
  s.onSoundChange(() => updates.push(settings(s)));
  assert.equal(s.toggleMusic(), true);
  const [ctx] = s.contexts;
  const oldReject = ctx.reject;
  hide(s, true);
  hide(s, false);
  assert.notEqual(ctx.reject, oldReject);
  oldReject(new Error('Previous interruption'));
  await Promise.resolve();
  assert.deepEqual(settings(s), [true, true, false]);
  ctx.resolve();
  await Promise.resolve();
  hide(s, true);
  ctx.state = 'interrupted';
  hide(s, false);
  ctx.reject(new Error('Playback blocked'));
  await Promise.resolve();
  assert.deepEqual(updates.at(-1), [false, false, false]);
  assert.equal(ctx.state, 'closed');
  assert.equal(s.timers.size, 0);
});

test('켜기 전과 탭을 숨긴 동안 지정한 판의 편곡으로 시작한다', async t => {
  const s = await fixture(t, { music: true });
  const phrase = () => s.sources.filter(src => src.output).map(src => [
    src.at, src.stopAt, src.playbackRate.value, src.buffer.duration,
  ]);
  s.setStage(7);
  assert.equal(s.contexts.length, 0);
  s.toggleMusic();
  const ending = phrase();
  assert.ok(ending.length);
  hide(s, true);
  s.setStage(0);
  hide(s, false);
  assert.notDeepEqual(phrase(), ending);
  hide(s, true);
  s.setStage(7);
  hide(s, false);
  assert.deepEqual(phrase(), ending);
  s.toggleMusic();
  s.toggleMusic();
  assert.deepEqual(phrase(), ending);
});

test('복귀 후 자동 재개가 대기 중이면 다음 입력에서 한 번 다시 요청한다', async t => {
  const s = await fixture(t, { music: true });
  s.toggleMusic();
  const [ctx] = s.contexts;
  hide(s, true);
  ctx.state = 'suspended';
  s.activation.isActive = false;
  hide(s, false);
  const pending = ctx.reject;
  s.ring('tap');
  assert.equal(ctx.reject, pending);
  s.activation.isActive = true;
  s.ring('hit');
  const retry = ctx.reject;
  assert.notEqual(retry, pending);
  s.ring('clear');
  assert.equal(ctx.reject, retry);
  pending(new Error('Not allowed without a gesture'));
  ctx.resolve();
  await Promise.resolve();
  assert.deepEqual(settings(s), [true, true, false]);
  assert.equal(s.timers.size, 1);
  hide(s, true);
  ctx.state = 'interrupted';
  ctx.resume = () => { throw new Error('Device lost'); };
  hide(s, false);
  assert.deepEqual(settings(s), [false, false, false]);
  assert.equal(ctx.state, 'closed');
  assert.equal(s.timers.size, 0);
});

test('대결 합주는 누른 순간에만 한 번 재생하고 끝나면 원래 믹스로 돌아온다',async t=>{
  const s=await fixture(t,{music:true})
  const clip={rate:24000,samples:new Float32Array([0,.4,0])}
  let done=0
  s.activation.isActive=false
  assert.equal(s.playRecording(clip,()=>done++),null)
  assert.equal(s.contexts.length,0)
  s.activation.isActive=true
  const first=s.playRecording(clip,()=>done++)
  assert.equal(s.soundOn(),true)
  assert.equal(s.effectsOn(),false)
  s.sources.at(-1).onended()
  assert.equal(s.soundOn(),false)
  assert.equal(done,1)
  first.stop()
  assert.equal(done,1)
  assert.equal(s.toggleSound(),true)
  assert.equal(s.timers.size,1)
  const second=s.playRecording(clip,()=>done++)
  assert.equal(s.timers.size,0)
  second.stop()
  assert.equal(s.timers.size,1)
  assert.equal(s.musicOn(),true)
  assert.equal(done,2)
  s.playRecording(clip,()=>done++)
  s.doc.hidden=true
  s.doc.dispatchEvent(new Event('visibilitychange'))
  assert.equal(done,3)
  assert.equal(s.timers.size,0)
  s.toggleSound()
})
