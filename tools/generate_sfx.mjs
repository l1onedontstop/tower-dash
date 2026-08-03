#!/usr/bin/env node
/**
 * generate_sfx.mjs — 叠塔冲刺（Tower Dash）程序化音效生成器
 *
 * 零版权、零外部素材、纯 JS 手写 WAV（PCM 16bit mono 44100Hz）。
 *
 * 用法：
 *   node tools/generate_sfx.mjs
 *
 * 输出：
 *   assets/audio/sfx/sfx_stack_player.wav   — 堆叠 tick（支持 rate/detune 变调）
 *   assets/audio/sfx/sfx_dash_player.wav    — 冲刺 whoosh 下滑音
 *   assets/audio/sfx/sfx_gate_pass.wav      — 普通过门（软撞击+叮）
 *   assets/audio/sfx/sfx_gate_perfect.wav   — 完美过门（上行琶音+明亮叮）
 *   assets/audio/sfx/sfx_gate_smash.wav     — 撞碎失败（noise+低频下砸）
 *   assets/audio/sfx/sfx_collect_small.wav  — 收集小方块（轻快弹跳）
 *   assets/audio/sfx/sfx_collect_large.wav  — 收集大方块（厚重明亮和声）
 *   assets/audio/bgm/bgm_gameplay.wav       — 循环 BGM（4小节@120BPM）
 *
 * === 音高变化说明（sfx_stack_player）===
 *
 * sfx_stack_player 生成时使用固定基频 ~1000Hz。
 * 玩法侧通过 AudioSystem.playSfx 的 rate/detune 参数实现塔高→音高映射：
 *
 *   // 方案 A — rate（推荐，简单直观）
 *   const rate = 0.8 + (towerHeight / maxTower) * 1.2;
 *   // 塔高 1→rate≈0.85, 塔高 25→rate≈2.0（高八度）
 *   audio.playSfx('sfx_stack_player', { rate });
 *
 *   // 方案 B — detune（音分偏移，更精确）
 *   const detune = Math.round((towerHeight / maxTower) * 1200);
 *   // 塔高 1→detune≈48cents, 塔高 25→detune≈1200cents（+1 八度）
 *   audio.playSfx('sfx_stack_player', { detune });
 *
 * AudioSystem.playSfx 已将 rate/detune 传给 Phaser sound.play()，
 * Phaser 底层通过 Web Audio API 的 playbackRate/detune 实现实时变调，
 * 无需生成多个音高版本。
 */

import { writeFileSync, mkdirSync, statSync, openSync, readSync, closeSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SFX_DIR = join(ROOT, 'assets', 'audio', 'sfx');
const BGM_DIR = join(ROOT, 'assets', 'audio', 'bgm');

const SAMPLE_RATE = 44100;
const BITS_PER_SAMPLE = 16;
const NUM_CHANNELS = 1;

// ═══════════════════════════════════════════════════════════
// WAV 文件写入
// ═══════════════════════════════════════════════════════════

/**
 * Float32Array（-1..1）→ 16-bit PCM Buffer
 */
function floatTo16BitPCM(samples) {
  const buf = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    const val = s < 0 ? s * 0x8000 : s * 0x7FFF;
    buf.writeInt16LE(Math.round(val), i * 2);
  }
  return buf;
}

/**
 * 写入合法 WAV 文件（PCM 16-bit mono 44100Hz）
 *
 * WAV 结构：
 *   [RIFF header: 12B] [fmt chunk: 24B] [data chunk: 8B + N]
 *   总计 header = 44 bytes
 */
function writeWav(filePath, samples) {
  const dataBuf = floatTo16BitPCM(samples);
  const dataSize = dataBuf.length;
  const fileSize = 36 + dataSize;

  const header = Buffer.alloc(44);
  let off = 0;

  // RIFF chunk descriptor
  header.write('RIFF', off); off += 4;
  header.writeUInt32LE(fileSize, off); off += 4;
  header.write('WAVE', off); off += 4;

  // fmt sub-chunk
  header.write('fmt ', off); off += 4;
  header.writeUInt32LE(16, off); off += 4;                          // Subchunk1Size (PCM = 16)
  header.writeUInt16LE(1, off); off += 2;                           // AudioFormat (1 = PCM)
  header.writeUInt16LE(NUM_CHANNELS, off); off += 2;               // NumChannels
  header.writeUInt32LE(SAMPLE_RATE, off); off += 4;                // SampleRate
  header.writeUInt32LE(SAMPLE_RATE * NUM_CHANNELS * (BITS_PER_SAMPLE / 8), off); off += 4; // ByteRate
  header.writeUInt16LE(NUM_CHANNELS * (BITS_PER_SAMPLE / 8), off); off += 2;               // BlockAlign
  header.writeUInt16LE(BITS_PER_SAMPLE, off); off += 2;            // BitsPerSample

  // data sub-chunk
  header.write('data', off); off += 4;
  header.writeUInt32LE(dataSize, off); off += 4;

  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, Buffer.concat([header, dataBuf]));
}

/**
 * 验证 WAV 文件头合法性
 * 检查 RIFF 标识、文件大小一致性、fmt/data chunk 存在性
 */
function validateWav(filePath) {
  const fd = openSync(filePath, 'r');
  const buf = Buffer.alloc(44);
  readSync(fd, buf, 0, 44, 0);
  closeSync(fd);

  const riff = buf.toString('ascii', 0, 4);
  const wave = buf.toString('ascii', 8, 12);
  const fmt = buf.toString('ascii', 12, 16);
  const dataTag = buf.toString('ascii', 36, 40);
  const fileSize = buf.readUInt32LE(4);
  const dataSize = buf.readUInt32LE(40);
  const sampleRate = buf.readUInt32LE(24);
  const bitsPerSample = buf.readUInt16LE(34);
  const numChannels = buf.readUInt16LE(22);
  const audioFormat = buf.readUInt16LE(20);

  const errors = [];
  if (riff !== 'RIFF') errors.push(`Bad RIFF: "${riff}"`);
  if (wave !== 'WAVE') errors.push(`Bad WAVE: "${wave}"`);
  if (fmt !== 'fmt ') errors.push(`Bad fmt: "${fmt}"`);
  if (dataTag !== 'data') errors.push(`Bad data tag: "${dataTag}"`);
  if (fileSize !== 36 + dataSize) errors.push(`Size mismatch: header says ${fileSize}, data says ${36 + dataSize}`);
  if (sampleRate !== SAMPLE_RATE) errors.push(`Bad sample rate: ${sampleRate} (expected ${SAMPLE_RATE})`);
  if (bitsPerSample !== BITS_PER_SAMPLE) errors.push(`Bad bits: ${bitsPerSample}`);
  if (numChannels !== NUM_CHANNELS) errors.push(`Bad channels: ${numChannels}`);
  if (audioFormat !== 1) errors.push(`Not PCM: ${audioFormat}`);

  return { valid: errors.length === 0, errors };
}

// ═══════════════════════════════════════════════════════════
// 合成基础函数
// ═══════════════════════════════════════════════════════════

function sine(freq, duration, amp = 1) {
  const len = Math.floor(SAMPLE_RATE * duration);
  const s = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    s[i] = Math.sin(2 * Math.PI * freq * i / SAMPLE_RATE) * amp;
  }
  return s;
}

function triangle(freq, duration, amp = 1) {
  const len = Math.floor(SAMPLE_RATE * duration);
  const s = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const phase = (freq * i / SAMPLE_RATE) % 1;
    s[i] = (4 * Math.abs(phase - 0.5) - 1) * amp;
  }
  return s;
}

function whiteNoise(duration, amp = 1) {
  const len = Math.floor(SAMPLE_RATE * duration);
  const s = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    s[i] = (Math.random() * 2 - 1) * amp;
  }
  return s;
}

/** 线性频率扫描 */
function chirp(f0, f1, duration, amp = 1) {
  const len = Math.floor(SAMPLE_RATE * duration);
  const s = new Float32Array(len);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const freq = f0 + (f1 - f0) * (t / duration);
    phase += freq / SAMPLE_RATE;
    phase %= 1;
    s[i] = Math.sin(2 * Math.PI * phase) * amp;
  }
  return s;
}

function applyDecay(samples, decayTime) {
  const decaySamples = SAMPLE_RATE * decayTime;
  for (let i = 0; i < samples.length; i++) {
    samples[i] *= Math.exp(-i / decaySamples);
  }
  return samples;
}

/**
 * 混合多个信号（取最长，短则补零）
 * 自动归一化防止削波
 */
function mix(...arrays) {
  const maxLen = Math.max(...arrays.map(a => a.length));
  const result = new Float32Array(maxLen);
  for (const arr of arrays) {
    for (let i = 0; i < arr.length; i++) result[i] += arr[i];
  }
  const peak = result.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  if (peak > 1) {
    for (let i = 0; i < result.length; i++) result[i] /= peak;
  }
  return result;
}

/** 在前面插入静音（延迟） */
function delay(samples, sec) {
  const n = Math.floor(SAMPLE_RATE * sec);
  const out = new Float32Array(samples.length + n);
  out.set(samples, n);
  return out;
}

/** 简易低通（移动平均） */
function lowPass(samples, cutoffHz) {
  const w = Math.max(1, Math.floor(SAMPLE_RATE / cutoffHz / 2));
  const out = new Float32Array(samples.length);
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += samples[i];
    if (i >= w) sum -= samples[i - w];
    out[i] = sum / w;
  }
  return out;
}

// ═══════════════════════════════════════════════════════════
// 音效生成
// ═══════════════════════════════════════════════════════════

/**
 * 1. sfx_stack_player — 堆叠音
 *
 * 短促清脆 tick。基频 ~1000Hz + 二次谐波，快速衰减。
 * 玩法侧通过 rate/detune 实现塔高→音高变化。
 */
function genStackPlayer() {
  let s = mix(
    sine(1000, 0.06, 0.7),
    sine(2500, 0.06, 0.25),
  );
  s = applyDecay(s, 0.025);
  s = lowPass(s, 8000);
  return s;
}

/**
 * 2. sfx_dash_player — 冲刺 whoosh
 *
 * 高频→低频扫频 + 白噪声，模拟"嗖——"风声。
 */
function genDashPlayer() {
  let s = mix(
    chirp(2000, 300, 0.35, 0.5),
    whiteNoise(0.35, 0.35),
  );
  // 快入慢出
  const attackSamples = Math.floor(SAMPLE_RATE * 0.02);
  const decaySamples = Math.floor(SAMPLE_RATE * 0.25);
  for (let i = 0; i < s.length; i++) {
    const atk = Math.min(1, i / attackSamples);
    const dcy = Math.exp(-Math.max(0, i - attackSamples) / decaySamples);
    s[i] *= atk * dcy;
  }
  s = lowPass(s, 6000);
  return s;
}

/**
 * 3. sfx_gate_pass — 普通过门
 *
 * 低频"咚"（三角波 ~120Hz）+ 延迟的中频"叮"（正弦 ~880Hz）
 */
function genGatePass() {
  let thud = mix(triangle(120, 0.12, 0.6), sine(60, 0.12, 0.4));
  thud = applyDecay(thud, 0.06);

  let ding = sine(880, 0.3, 0.45);
  ding = applyDecay(ding, 0.2);

  return mix(thud, delay(ding, 0.08));
}

/**
 * 4. sfx_gate_perfect — 完美过门
 *
 * 上行琶音 C6→E6→G6→C7 + 明亮延音叮（1760Hz + 谐波）+ 轻柔低频
 */
function genGatePerfect() {
  const notes = [1047, 1319, 1568, 2093]; // C6 E6 G6 C7
  const arpParts = [];
  for (let i = 0; i < notes.length; i++) {
    let n = mix(sine(notes[i], 0.13, 0.4), sine(notes[i] * 3, 0.13, 0.12));
    n = applyDecay(n, 0.05);
    arpParts.push(delay(n, i * 0.08));
  }
  const arp = mix(...arpParts);

  let ding = mix(
    sine(1760, 0.35, 0.5),
    sine(3520, 0.35, 0.2),
    sine(7040, 0.35, 0.08),
  );
  ding = applyDecay(ding, 0.25);

  let thud = applyDecay(sine(150, 0.1, 0.3), 0.04);

  return mix(arp, delay(ding, 0.35), thud);
}

/**
 * 5. sfx_gate_smash — 撞碎失败
 *
 * 白噪声爆发 + 极低频重击（55Hz + 谐波），制造毁灭感
 */
function genGateSmash() {
  let noise = whiteNoise(0.5, 0.7);
  noise = applyDecay(noise, 0.15);
  noise = lowPass(noise, 4000);

  let boom = mix(
    sine(55, 0.35, 0.8),
    sine(110, 0.35, 0.4),
    sine(165, 0.3, 0.2),
  );
  boom = applyDecay(boom, 0.2);

  let impact = applyDecay(sine(80, 0.15, 0.5), 0.05);

  return mix(noise, boom, impact);
}

/**
 * 6. sfx_collect_small — 收集小方块
 *
 * 快速上行扫频 + 弹跳尾音，轻快愉悦
 */
function genCollectSmall() {
  let sweep = mix(
    chirp(600, 1400, 0.08, 0.5),
    chirp(1200, 2800, 0.08, 0.15),
  );
  sweep = applyDecay(sweep, 0.04);

  let tail = applyDecay(sine(1600, 0.1, 0.25), 0.06);

  return mix(sweep, delay(tail, 0.06));
}

/**
 * 7. sfx_collect_large — 收集大方块
 *
 * C 大调和弦 + 低八度贝斯 + 顶部闪耀，厚重明亮
 */
function genCollectLarge() {
  const chordNotes = [523, 659, 784]; // C5 E5 G5
  const chordParts = [];
  for (const f of chordNotes) {
    let n = mix(sine(f, 0.35, 0.3), sine(f * 2, 0.35, 0.12));
    n = applyDecay(n, 0.15);
    chordParts.push(n);
  }
  const chord = mix(...chordParts);

  let bass = applyDecay(sine(262, 0.35, 0.35), 0.12);
  let sparkle = delay(applyDecay(sine(1568, 0.2, 0.2), 0.12), 0.05);

  return mix(chord, bass, sparkle);
}

/**
 * 8. bgm_gameplay — 循环 BGM
 *
 * 4 小节 @ 120 BPM = 8 秒循环。
 * 乐器：底鼓 | 军鼓 | 踩镲 | 简易贝斯线
 *
 * 编排：
 *   小节 1-2：kick(1,3拍) + snare(2,4拍) + hihat(每八分) + bass C2→G2
 *   小节 3-4：同上 + 开镲装饰 + bass A2→F2
 */
function genBgmGameplay() {
  const BPM = 120;
  const BARS = 4;
  const BEAT_SEC = 60 / BPM;                       // 0.5s
  const TOTAL_SEC = BARS * 4 * BEAT_SEC;           // 8s
  const TOTAL = Math.floor(SAMPLE_RATE * TOTAL_SEC);
  const out = new Float32Array(TOTAL);

  const beatToSample = (beat) => Math.floor(beat * BEAT_SEC * SAMPLE_RATE);

  // ── 底鼓：正弦从 150Hz→50Hz 快速衰减 ──
  function kick(startBeat) {
    const start = beatToSample(startBeat);
    const dur = 0.15;
    const len = Math.floor(SAMPLE_RATE * dur);
    for (let i = 0; i < len && start + i < TOTAL; i++) {
      const t = i / SAMPLE_RATE;
      const freq = 150 - 100 * Math.min(t / dur, 1);
      const env = Math.exp(-t * 30);
      out[start + i] += Math.sin(2 * Math.PI * freq * t) * env * 0.65;
    }
  }

  // ── 军鼓：噪声 + 200Hz 腔体 ──
  function snare(startBeat) {
    const start = beatToSample(startBeat);
    const dur = 0.1;
    const len = Math.floor(SAMPLE_RATE * dur);
    for (let i = 0; i < len && start + i < TOTAL; i++) {
      const t = i / SAMPLE_RATE;
      const env = Math.exp(-t * 25);
      const nz = (Math.random() * 2 - 1) * 0.5;
      const body = Math.sin(2 * Math.PI * 200 * t) * 0.35;
      out[start + i] += (nz * 0.6 + body) * env * 0.55;
    }
  }

  // ── 闭镲：极短高频噪声 ──
  function hihat(startBeat) {
    const start = beatToSample(startBeat);
    const len = Math.floor(SAMPLE_RATE * 0.04);
    for (let i = 0; i < len && start + i < TOTAL; i++) {
      out[start + i] += (Math.random() * 2 - 1) * Math.exp(-i / (SAMPLE_RATE * 0.012)) * 0.2;
    }
  }

  // ── 开镲：稍长噪声 ──
  function openHat(startBeat) {
    const start = beatToSample(startBeat);
    const len = Math.floor(SAMPLE_RATE * 0.2);
    for (let i = 0; i < len && start + i < TOTAL; i++) {
      out[start + i] += (Math.random() * 2 - 1) * Math.exp(-i / (SAMPLE_RATE * 0.08)) * 0.15;
    }
  }

  // ── 贝斯：正弦，每两拍一个音 ──
  function bass(startBeat, freq, holdBeats = 2) {
    const start = beatToSample(startBeat);
    const dur = holdBeats * BEAT_SEC * 0.88;
    const len = Math.floor(SAMPLE_RATE * dur);
    for (let i = 0; i < len && start + i < TOTAL; i++) {
      const t = i / SAMPLE_RATE;
      const env = Math.exp(-t * 2);
      out[start + i] += Math.sin(2 * Math.PI * freq * t) * env * 0.3;
    }
  }

  // ── 编排 ──
  for (let bar = 0; bar < BARS; bar++) {
    const b = bar * 4;
    kick(b + 0); hihat(b + 0); hihat(b + 0.5);
    snare(b + 1); hihat(b + 1); hihat(b + 1.5);
    kick(b + 2); hihat(b + 2); hihat(b + 2.5);
    snare(b + 3);
    // 每小节末用开镲装饰（第1、3小节），第2、4小节用闭镲
    if (bar % 2 === 0) {
      openHat(b + 3);
    } else {
      hihat(b + 3); hihat(b + 3.5);
    }
  }

  // 贝斯线：C2(65)→C2→G2(98)→G2→A2(110)→A2→F2(87)→F2
  bass(0, 65, 2);   bass(2, 65, 2);
  bass(4, 98, 2);   bass(6, 98, 2);
  bass(8, 110, 2);  bass(10, 110, 2);
  bass(12, 87, 2);  bass(14, 87, 2);

  // 归一化
  const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  if (peak > 1) for (let i = 0; i < out.length; i++) out[i] /= peak;

  return out;
}

// ═══════════════════════════════════════════════════════════
// 主流程
// ═══════════════════════════════════════════════════════════

function main() {
  console.log('叠塔冲刺 — 程序化音效生成器');
  console.log('================================\n');

  const jobs = [
    { name: 'sfx_stack_player',  gen: genStackPlayer,  dir: SFX_DIR },
    { name: 'sfx_dash_player',   gen: genDashPlayer,   dir: SFX_DIR },
    { name: 'sfx_gate_pass',     gen: genGatePass,     dir: SFX_DIR },
    { name: 'sfx_gate_perfect',  gen: genGatePerfect,  dir: SFX_DIR },
    { name: 'sfx_gate_smash',    gen: genGateSmash,    dir: SFX_DIR },
    { name: 'sfx_collect_small', gen: genCollectSmall, dir: SFX_DIR },
    { name: 'sfx_collect_large', gen: genCollectLarge, dir: SFX_DIR },
    { name: 'bgm_gameplay',      gen: genBgmGameplay,  dir: BGM_DIR },
  ];

  const results = [];

  for (const { name, gen, dir } of jobs) {
    const samples = gen();
    const filePath = join(dir, `${name}.wav`);
    writeWav(filePath, samples);

    const stat = statSync(filePath);
    const duration = (samples.length / SAMPLE_RATE).toFixed(2);
    const sizeKB = (stat.size / 1024).toFixed(1);

    // 验证 WAV 头
    const validation = validateWav(filePath);

    results.push({ name, path: filePath, size: stat.size, duration });

    const status = validation.valid ? 'OK' : `HEADER ERROR: ${validation.errors.join('; ')}`;
    console.log(`  [${status}] ${name}.wav  —  ${duration}s  —  ${sizeKB} KB`);
  }

  console.log('\n================================');
  console.log(`生成完毕：${results.length} 个文件`);
  console.log(`  SFX → ${SFX_DIR}`);
  console.log(`  BGM → ${BGM_DIR}`);

  return results;
}

try {
  main();
} catch (err) {
  console.error('生成失败:', err);
  process.exit(1);
}
