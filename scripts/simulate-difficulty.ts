// ============================================================
// Tower Dash — Difficulty Curve Quantitative Validation
//
// Three player models:
//   OPTIMAL: GDD §6.1 — stack to gate+2, 0.5s hesitation, high collect rate
//   AVERAGE: Typical first-game player — variable buffer + hesitation, moderate collect rate
//   BEGINNER: True first-timer — doesn't know strategy, long hesitation, low collect rate
//
// Run: npx tsx scripts/simulate-difficulty.ts
// ============================================================

import { GateRhythm } from '../src/game/gateRhythm';
import {
  SLIDE_SPEED,
  DASH_SPEED,
  STACK_RATE,
  MAX_TOWER,
  INITIAL_TOWER,
  FIRST_GATE_DISTANCE,
  COLLECTIBLE_SMALL_LAYERS,
  COLLECTIBLE_LARGE_LAYERS,
} from '../src/game/constants';
import { getSegmentForDistance } from '../src/game/levelConfig';

const NUM_GAMES = 300;

interface PlayerModel {
  name: string;
  bufferMin: number;
  bufferMax: number;
  hesitationMin: number;
  hesitationMax: number;
  collectProb: number;
  largeCollectProb: number;
}

const OPTIMAL: PlayerModel = {
  name: '精确玩家',
  bufferMin: 2, bufferMax: 2,
  hesitationMin: 0.5, hesitationMax: 0.5,
  collectProb: 0.85, largeCollectProb: 0.35,
};

const AVERAGE: PlayerModel = {
  name: '普通首局玩家',
  bufferMin: 1, bufferMax: 2,
  hesitationMin: 0.8, hesitationMax: 1.2,
  collectProb: 0.55, largeCollectProb: 0.25,
};

const BEGINNER: PlayerModel = {
  name: '纯新手',
  bufferMin: 0, bufferMax: 1,
  hesitationMin: 1.2, hesitationMax: 2.0,
  collectProb: 0.30, largeCollectProb: 0.15,
};

interface GameMetrics {
  survivalTime: number;
  gatesPassed: number;
  firstFailDistance: number;
  firstFailGateHeight: number;
  towerAtFailure: number;
  segment: number;
}

function getSpacingForDistance(distance: number): number {
  const seg = getSegmentForDistance(distance);
  return seg.spacingMin + Math.random() * (seg.spacingMax - seg.spacingMin);
}

function simulateGame(seed: number, model: PlayerModel): GameMetrics {
  let rngState = seed;
  function rng(): number {
    rngState = (rngState * 1664525 + 1013904223) & 0xffffffff;
    return (rngState >>> 0) / 0xffffffff;
  }

  const rhythm = new GateRhythm();
  let towerHeight = INITIAL_TOWER;
  let distance = 0;
  let gameTime = 0;
  let gatesPassed = 0;
  let nextGateSpawnDist = FIRST_GATE_DISTANCE;
  const gateQueue: Array<{ distance: number; height: number }> = [];

  while (nextGateSpawnDist < 500) {
    const height = rhythm.getNextHeight(nextGateSpawnDist);
    gateQueue.push({ distance: nextGateSpawnDist, height });
    const spacing = getSpacingForDistance(nextGateSpawnDist);
    nextGateSpawnDist += spacing;
  }

  for (const gate of gateQueue) {
    const distToGate = gate.distance - distance;
    const buffer = model.bufferMin + rng() * (model.bufferMax - model.bufferMin);
    const hesitation = model.hesitationMin + rng() * (model.hesitationMax - model.hesitationMin);
    const neededStack = Math.max(0, gate.height + buffer - towerHeight);

    if (neededStack > 0) {
      const stackTime = neededStack / STACK_RATE;
      const stackDist = stackTime * SLIDE_SPEED;
      const hesitationDist = hesitation * SLIDE_SPEED;
      const totalPrepDist = stackDist + hesitationDist;

      if (totalPrepDist > distToGate) {
        const availableStackTime = distToGate / SLIDE_SPEED - hesitation;
        if (availableStackTime <= 0) {
          if (towerHeight >= gate.height) {
            distance = gate.distance;
            gameTime += distToGate / DASH_SPEED;
            towerHeight -= gate.height;
            gatesPassed++;
            continue;
          }
          return { survivalTime: gameTime + distToGate / SLIDE_SPEED, gatesPassed,
            firstFailDistance: gate.distance, firstFailGateHeight: gate.height,
            towerAtFailure: towerHeight, segment: getSegmentForDistance(gate.distance).minDist };
        }
        const stacked = availableStackTime * STACK_RATE;
        towerHeight = Math.min(towerHeight + stacked, MAX_TOWER);
        gameTime += availableStackTime + hesitation;
        if (towerHeight >= gate.height) {
          const remainingDist = gate.distance - distance;
          distance = gate.distance;
          gameTime += remainingDist / DASH_SPEED;
          towerHeight -= gate.height;
          gatesPassed++;
          continue;
        } else {
          return { survivalTime: gameTime, gatesPassed,
            firstFailDistance: gate.distance, firstFailGateHeight: gate.height,
            towerAtFailure: towerHeight, segment: getSegmentForDistance(gate.distance).minDist };
        }
      }
      gameTime += stackTime + hesitation;
      distance += stackDist + hesitationDist;
      towerHeight = Math.min(towerHeight + neededStack, MAX_TOWER);
    } else {
      const hesitationDist = hesitation * SLIDE_SPEED;
      if (hesitationDist > distToGate) {
        distance = gate.distance;
        gameTime += distToGate / DASH_SPEED;
        towerHeight -= gate.height;
        gatesPassed++;
        continue;
      }
      gameTime += hesitation;
      distance += hesitationDist;
    }

    const remainingDist = gate.distance - distance;
    if (remainingDist <= 0) {
      if (towerHeight >= gate.height) { towerHeight -= gate.height; gatesPassed++; distance = gate.distance; continue; }
    }
    distance = gate.distance;
    gameTime += remainingDist / DASH_SPEED;

    if (towerHeight >= gate.height) {
      towerHeight -= gate.height;
      gatesPassed++;
      if (rng() < model.collectProb) towerHeight = Math.min(towerHeight + COLLECTIBLE_SMALL_LAYERS, MAX_TOWER);
      const seg = getSegmentForDistance(distance);
      if (distance < 200 && seg.largeEveryNGates > 0 && rng() < model.largeCollectProb)
        towerHeight = Math.min(towerHeight + COLLECTIBLE_LARGE_LAYERS, MAX_TOWER);
    } else {
      return { survivalTime: gameTime, gatesPassed,
        firstFailDistance: gate.distance, firstFailGateHeight: gate.height,
        towerAtFailure: towerHeight, segment: getSegmentForDistance(gate.distance).minDist };
    }
  }
  return { survivalTime: gameTime, gatesPassed, firstFailDistance: -1, firstFailGateHeight: -1, towerAtFailure: towerHeight, segment: -1 };
}

function median(v: number[]): number { const s = [...v].sort((a,b)=>a-b); const m=Math.floor(s.length/2); return s.length%2===0?(s[m-1]+s[m])/2:s[m]; }
function mean(v: number[]): number { return v.reduce((a,b)=>a+b,0)/v.length; }
function pct(v: number[], p: number): number { const s=[...v].sort((a,b)=>a-b); return s[Math.max(0,Math.ceil(p/100*s.length)-1)]; }

function run(model: PlayerModel): { s: number; g: number; d: number } {
  const ms: GameMetrics[] = [];
  for (let i=0;i<NUM_GAMES;i++) ms.push(simulateGame(i*7919+12345,model));
  const surv=ms.map(m=>m.survivalTime), gates=ms.map(m=>m.gatesPassed);
  const fd=ms.filter(m=>m.firstFailDistance>0).map(m=>m.firstFailDistance);
  const fs=ms.filter(m=>m.firstFailDistance>0).map(m=>m.segment);

  console.log(`\n=== ${model.name} (${NUM_GAMES}局) ===`);
  console.log(`  存活: 中位 ${median(surv).toFixed(1)}s | 均值 ${mean(surv).toFixed(1)}s | P25 ${pct(surv,25).toFixed(1)}s | P75 ${pct(surv,75).toFixed(1)}s`);
  console.log(`  过门: 中位 ${median(gates)} 道 | 均值 ${mean(gates).toFixed(1)} 道`);
  const d: Record<number,number>={}; for(const g of gates) d[g]=(d[g]||0)+1;
  const ds=Object.entries(d).sort((a,b)=>Number(a[0])-Number(b[0])).map(([k,v])=>`${k}道:${v}`).join(' ');
  console.log(`  门数分布: ${ds}`);
  if(fd.length>0) console.log(`  失败位置: 中位 ${median(fd).toFixed(0)}u | 均值 ${mean(fd).toFixed(0)}u`);
  const sn=['入门(0-60)','热身(60-130)','施压(130-200)','高压(200-300)','传说(300+)'];
  const sd=[0,60,130,200,300];
  let segStr=''; for(let s=0;s<5;s++){const c=fs.filter(seg=>seg===sd[s]).length; if(c>0)segStr+=`${sn[s]}:${c}次(${(c/fs.length*100).toFixed(0)}%) `;}
  if(segStr) console.log(`  失败段位: ${segStr}`);

  // Gate 1 pass rate
  const g1passed = gates.filter(g=>g>=1).length;
  console.log(`  门1通过率: ${g1passed}/${NUM_GAMES} (${(g1passed/NUM_GAMES*100).toFixed(1)}%)`);

  return { s: median(surv), g: median(gates), d: fd.length>0?median(fd):-1 };
}

console.log('═══════════════════════════════════════════');
console.log(' Tower Dash 难度曲线量化验证');
console.log(` 模拟局数: ${NUM_GAMES} / 模型`);
console.log(' 策略: 按住堆到 [门高+buffer], 犹豫后松手冲刺');
console.log('═══════════════════════════════════════════');

const opt = run(OPTIMAL);
const avg = run(AVERAGE);
const beg = run(BEGINNER);

console.log('\n═══════════════════════════════════════════');
console.log(' 汇总 vs GDD 指标');
console.log('═══════════════════════════════════════════');
console.log(` 指标              | 目标      | 精确玩家 | 普通玩家 | 纯新手`);
console.log(` 存活时长中位(s)    | 15-25     | ${opt.s.toFixed(1).padStart(5)}   | ${avg.s.toFixed(1).padStart(5)}  | ${beg.s.toFixed(1).padStart(5)}`);
console.log(` 通过门数中位(道)    | 3-5       | ${String(opt.g).padStart(5)}   | ${String(avg.g).padStart(5)}  | ${String(beg.g).padStart(5)}`);
console.log(` 失败位置中位(u)     | 80-150    | ${opt.d.toFixed(0).padStart(5)}   | ${avg.d.toFixed(0).padStart(5)}  | ${beg.d.toFixed(0).padStart(5)}`);
