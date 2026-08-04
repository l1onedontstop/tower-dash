# 叠塔冲刺（Tower Dash）v38 设计升级方案（可直接照着实现）

> **依据**：v38 独立审美评审（`docs/v38-aesthetic-review.md`，综合 4.1/10）的全部批评项，逐条转成可实施规格。
> **环境约束**：Phaser 3.90 + 竖屏 390×844，canvas 文字（无 web 字体），`src/visuals/Juice.ts` 工具箱保留不推翻。
> **原则**：每项给具体数值——hex 色值、tween 时长/缓动、字号、坐标、层级、实现函数/文件。禁止"更亮/更好看"式空话。
> **优先级**：按评审结论 1→3→5→4（面板/过渡 → 塔色 → 按钮 → Perfect），最后补 E（字体/商店/布局）。

---

## 0. 本轮分层：必做 / 可选 / 可不做

| 层 | 项目 | 说明 |
|---|---|---|
| 🔴 **本轮必做** | A 实体按钮组件 | 全游戏 11 处方括号按钮替换，观感提升最快的一刀 |
| 🔴 **本轮必做** | B 塔渐变 + 提亮 | 核心玩法每帧都盯着塔；含 tint×贴图相乘变暗修复（一行改动） |
| 🔴 **本轮必做** | C 结算面板入场 + 场景过渡 | 100% 玩家都会看到的大时刻，性价比最高 |
| 🔴 **本轮必做** | D Perfect 反馈升级 | hit-stop 冻结 bug 修复 + 粒子/屏闪/zoom |
| 🟡 **可选** | E3 商店卡片待机呼吸 / hover 抬升 / 购买金粒 | 呼吸可零重构；抬升需卡片改 Container |
| 🟡 **可选** | E4 中屏留白利用 | 太阳光球 + 3 组视差云 + 地平线光带，纯背景层加法 |
| 🟡 **可选** | D4 Perfect 冲击波圆环 | D2/D3 做完后的追加奖励 |
| ⚪ **可不做** | Web 字体加载 / 玩家造型重绘 / 地图解锁卡片重设计 / 新 meta 内容 | 本轮不阻塞观感目标 |

**本轮目标**：观感从"开发原型"跳到"可上架 demo"——4.1 → 目标 7.0+。

---

## A. 实体按钮组件（GameButton）

### A.1 新文件 `src/ui/GameButton.ts`

Container 结构：`Graphics 渐变底 + Graphics 顶部高光 + Graphics 底部阴影 + Text 标签`，整体可缩放。

```ts
interface GameButtonOptions {
  label: string;
  variant: 'primary' | 'gold' | 'ghost';   // 主操作 / 金钱解锁 / 次级
  width?: number;    // 默认 140
  height?: number;   // 默认 48
  fontSize?: number; // 主按钮 20；卡片内紧凑按钮 14
  disabled?: boolean;
  onClick: () => void;
}
new GameButton(scene, x, y, opts).setDepth(d);
```

### A.2 三变体规格（含禁用态）

| 变体 | 渐变底（顶部→底部） | 描边 | 文字色 | 用途 |
|---|---|---|---|---|
| primary | `#53e0d0` → `#2ea69c` | `#1f7a72` 2px | `#ffffff` bold | 再来一次 / 开始游戏 |
| gold | `#ffe066` → `#f5a623` | `#b86f00` 2px | `#2c3e50` bold | 升级商店 / 解锁 / 角色皮肤地图 |
| ghost | `#4a6076` → `#34495e` | `#7f9cae` 1.5px | `#ffffff` bold | 返回商店 / 选择 |
| **禁用** | `#333d4a` 纯色 | `#4a5560` 1px | `#88929e` | 还差 N / MAX / 已选中 |

> Phaser Graphics 无渐变填充，用**三层叠色**模拟："纯色底 + 上部 45% 白色 `0xffffff` 0.18 高光矩形 + 下部 25% 黑色 0.10 阴影矩形 + 底部 2px 深色描边（3D 厚底）"。这是最便宜的"渐变感"做法，视觉接近实体按钮。

### A.3 交互态数值

| 状态 | 行为 | 数值 |
|---|---|---|
| 圆角 | 统一 `16px`（48 高时 r=高/3） | 紧凑按钮 r=10 |
| 按下 | Container `scale 0.94` + `y+2` + 底部厚边 alpha 降到 0.3 | 90ms `Quad.easeOut` |
| 抬起 | 回到 `scale 1.0 / y 原值 / 厚边 1.0` | 120ms `Back.easeOut` |
| hover（桌面） | 顶部高光 rect alpha `0.18→0.32` | 120ms `Sine.easeOut` |
| 禁用 | 不响应 pointer，无 hover/press | — |

### A.4 替换清单（11 处方括号按钮）

| 位置 | 现文案 | 变体 | 尺寸 |
|---|---|---|---|
| GameOverPanel | `[再来一次]` | primary | 140×48 / 20px |
| GameOverPanel | `[升级商店]` | gold | 140×48 / 20px |
| UpgradeScene | `[角色/皮肤/地图]` | gold | 200×44 / 18px |
| UpgradeScene | `[开始游戏]` | primary | 140×48 / 20px |
| MetaSelectScene | `[返回商店]` | ghost | 120×44 / 18px |
| MetaSelectScene | `[开始游戏]` | primary | 120×44 / 18px |
| MetaSelectScene | `[选择]` | ghost 紧凑 | 88×32 / 14px |
| MetaSelectScene | `[解锁]` / `[解锁 💰N]` / `[解锁(分数)]` | gold 紧凑 | 88×32 / 14px |
| MetaSelectScene | `已选中` | disabled | 88×32 / 14px |
| MetaSelectScene | `还差 N` | disabled | 88×32 / 14px |
| UpgradeScene | `MAX` / `还差 N`（卡片内） | disabled | 88×32 / 14px |

**实现提示**：把按钮从纯 Text 改成 Container 后，GameOverPanel 的 `setPosition(x,y).setVisible()` 直接作用于 Container，`show()`/`hide()` 逻辑基本不动；重试按钮现有的 600ms alpha 脉冲改为"等入场动画结束后再启"。

---

## B. 塔渐变 + 整体提亮

### B.1 塔渐变脏灰 —— 根因与两套修法

**根因**：`src/visuals/Theme.ts` 的 `towerBlockColor()` 用 `ColorWithColor`（RGB 线性插值）在 `#4ecdc4`（teal）→ `#ff6b6b`（coral）之间插值。RGB 中线 = (166,156,151) 灰。且 **`COLORS.TOWER_MID #ffd93d` 定义了但从没被用过**——这是现成的 bug。

**推荐修法（一行改动，全皮肤通用）**：改成 **HSL 空间插值**。teal(h≈174)→coral(h≈6) 在 HSL 里走最短 hue 路径（174→6 经过绿/黄/橙，全部高饱和，天然无灰区），且对 neon/ice/lava 皮肤同样生效。

```ts
// src/visuals/Theme.ts → towerBlockColor()
// 替换 ColorWithColor(...) 为：
const c1 = Phaser.Display.Color.IntegerToColor(start).getHsl(); // 或直接构造 Color
const c2 = Phaser.Display.Color.IntegerToColor(end).getHsl();
return Phaser.Display.Color.Interpolate.HSLWithColor(
  new Phaser.Display.Color(start>>16 & 0xff, start>>8 & 0xff, start & 0xff),
  new Phaser.Display.Color(end>>16 & 0xff, end>>8 & 0xff, end & 0xff),
  1, t,
).color;
```

**备选修法（3 段品牌色硬切，经典皮肤专用，若想"青→金→红"各管一段）**：分段插值，**相邻段共享端点色所以边界天然无缝**（不突兀的答案就是：段 1 终点 = 段 2 起点）。

```
t = layerIndex / (totalLayers - 1)
t < 0.40 : lerp(#3fd9a8 → #ffd93d,  t / 0.40)      // 青→金（下半段）
t < 0.70 : lerp(#ffd93d → #ff9f43,  (t-0.40)/0.30) // 金→橙（中段）
否则     : lerp(#ff9f43 → #ff6b6b,  (t-0.70)/0.30) // 橙→珊瑚（塔顶）
```
- `#3fd9a8` = 更亮的 teal（比 `#4ecdc4` 亮一档）；`#ff9f43` = 橙（金→珊瑚的安全桥）。
- 段边界 `t=0.40` 处 `#ffd93d`、`t=0.70` 处 `#ff9f43`，两段同色，视觉无缝。
- 缺点：自定义皮肤（如 lava 橙→红）仍走各自 start/end，无法套品牌色表 → 所以**默认推 HSL 法**。

### B.2 tint×贴图相乘变暗 —— 最省事修法（贴图填白 + tint 上色）

**根因**：渲染色 = 贴图像素 × tint 逐通道相乘（÷255）。贴图 `tex_tower_block` 底就是 `#4ecdc4`，再 `setTint(渐变色)` → 结果 ≈ 渐变色 × 0.19（teal 相对亮度）≈ 实测的 `#0c4c69`。路面同理：`#34495e × #34495e ≈ #142030`。

**修法分三处（都在 `src/visuals/TextureFactory.ts`）：**

1. **塔块 `createTowerBlock`**（一行改动）：填充从 `COLORS.TOWER_BASE` 改为 **`0xffffff` 白色**；描边 `#2c3e50`、顶缘高光白色 0.35 **保留**。白色 × tint = 精确渐变色，描边 × tint ≈ 近黑细边（保持轮廓），顶缘高光 = 亮边。→ 塔块从此渲染为**调色板里的真色** `#4ecdc4` 起。

2. **玩家 `createPlayerTexture`**：改成**灰度剪影**后 tint：
   - 身体/头填充 `0xffffff`；身体描边 `#b0b0b0`；眼睛白 `0xffffff` 瞳孔 `#808080`；腿 `#cccccc`。
   - 保留 `setTint(playerTint)` → 玩家 = 精确 `#3498db`（蓝），内部明暗对比不丢。

3. **路面 `createRoadTile(scene, roadColor)`**：把 `selectedMapPalette.road` **直接烘进贴图**（`fillStyle(roadColor,1)`），并删掉 GameScene `createRoad` 里的 `roadTile.setTint(...)`（或改 `setTint(0xffffff)`）。路面色块（白虚线/边线）按原样画在烘好的底色上，对比度保留。
   - 传参写法：`createRoadTile(this, this.selectedMapPalette.road)`，每局开始生成一次即可（3 张地图 = 3 种底色，够用）。

### B.3 整体拉亮 20-30% —— 目标色值表

**核心杠杆 = 调亮地图调色板**（天空/山/云/路全部派生自 palette），改一处全局生效。`src/systems/progress/maps.ts`：

| 地图 | 键 | 现值 | 目标值 | 备注 |
|---|---|---|---|---|
| sunrise | skyTop | `0x667eea` | `0x8c9eef` | +25% 提亮（向白 25%） |
| sunrise | skyBottom | `0x764ba2` | `0x9878b9` | +25% |
| sunrise | farMountain | `0x5b4a8f` | `0x8477ab` | +25%，同时与 skyBottom 拉开对比 |
| sunrise | nearMountain | `0x4a3f7a` | `0x776f9b` | +25% |
| sunrise | road | `0x34495e` | `0x4a6c92` | +15%（路保持比天空暗，聚焦玩法） |
| sunrise | cloud | `0xffffff` | 不变 | |
| sunset | skyTop | `0xf97316` | `0xfa8f45` | +20% |
| sunset | skyBottom | `0xa855f7` | `0xb977f9` | +20% |
| sunset | farMountain | `0x7c3aed` | `0x9661f1` | +20% |
| sunset | nearMountain | `0x6d28d9` | `0x8a53e1` | +20% |
| sunset | road | `0x44403c` | `0x696663` | +15% |
| sunset | cloud | `0xfed7aa` | 不变 | |
| midnight | 全部 | 保持原值 | **只修 tint 相乘** | 深夜主题就该暗，勿全局提亮 |

> 提亮公式（给实现者）：`v' = v + (255 - v) * 0.25`（sunrise）/ `0.20`（sunset）。塔/玩家经 B.2 白烤后即渲染为调色板真色，无需额外色值。

### B.4 天空/山对比弱、地平线糊

- 山与天空同为紫系 → 加一条 **地平线光带**：在 `ROAD_Y=720` 上方画 60px 竖向渐变带 `#ffffff` alpha `0.12→0`，加 2px 地平线 `#ffffff` alpha 0.2。放入 `createBackground()`，depth `-0.6`。
- 近山 `nearMountain` 再压深一档（`#4a3f7a → #3d3570`）增强纵深。

---

## C. 结算面板入场 + 场景过渡

### C.1 结算面板错峰入场（`src/ui/GameOverPanel.ts`）

**前置关键修复（否则全是白做）**：`triggerGameOver()` 现在同步调用 `showGameOverUI()`，而 slow-mo 已把 `timeScale` 降到 0.15 → 面板里所有 tween/`time.addEvent` 全被拖慢 6.7×。改为：

1. `triggerGameOver()` 里不再同步 show，改成 `window.setTimeout(() => this.showGameOverUI(), 600)`（**真实时间**，不受 timeScale 影响）——给慢动作下的撞击粒子/震屏 600ms 的戏剧空间。
2. `showGameOverUI()` 第一行调用 `this.slowMoRestore?.()`（300ms 恢复 timeScale→1），再执行面板入场 → 入场动画以正常速度跑。

**错峰时间轴**（以 `panel.show()` 为 t=0，此时 timeScale 已在恢复中）：

| t (ms) | 元素 | 动画 | 数值 |
|---|---|---|---|
| 0 | 遮罩 overlay | alpha 淡入 | 0→0.75，**250ms**，`Sine.easeOut` |
| +120 | 面板 panel | 缩放 + 上滑 | scale 0.85→1.0、y `+30→0`，**320ms**，`Back.easeOut` |
| +240 | 标题 GAME OVER | 淡入 + 下落 | y `-20→0`，**220ms**，`Cubic.easeOut` |
| +340 | 分数 count-up | 滚动 | 0→target，**700ms**，`Cubic.easeOut`（改 tween 代理对象，见下） |
| +340 | 明细行 ×6 | 逐行浮现 | 每行错峰 **60ms**，行内淡入 **150ms** |
| +700 | 最高分 / 过门数 | 淡入 | **180ms** |
| +820 | 金币行 💰 | 缩放 pop | scale 1.15→1，**200ms**，`Back.easeOut` |
| +920 | 重试按钮 | pop 入场 | scale 0.8→1，**220ms**，`Back.easeOut` |
| +1080 | 商店按钮 | pop 入场 | scale 0.8→1，**220ms**，`Back.easeOut` |
| +1300 | 重试脉冲 | 启动 | 600ms yoyo（现有效果，延迟到此才开） |

**分数 count-up 的健壮写法**（摆脱 `time.addEvent` 依赖）：tween 一个代理对象 `{ v: 0 }`，`onUpdate` 写文本：

```ts
this.scene.tweens.add({
  targets: { v: 0 }, v: this.animTargetScore,
  duration: 700, ease: 'Cubic.easeOut',
  onUpdate: (tw) => this.scoreText.setText(String(Math.round(tw.targets[0].v))),
});
```

### C.2 场景过渡 300ms 淡入淡出（最省事写法 = camera fade，零额外对象）

新文件 `src/ui/SceneTransitions.ts`：

```ts
export function transitionTo(scene: Phaser.Scene, key: string, data?: object): void {
  scene.cameras.main.once('camerafadeoutcomplete', () => {
    scene.scene.start(key, data);
  });
  scene.cameras.main.fadeOut(150, 0, 0, 0);   // 150ms 淡出
}
// 目标场景 create() 第一行：
this.cameras.main.fadeIn(150, 0, 0, 0);        // 150ms 淡入
```

- 替换所有 `scene.start(...)`：UpgradeScene 的 `openMetaSelect`/`startGame`、MetaSelectScene 的 `goBack`/`startGame`、GameScene 的 `openUpgradeShop`/`restartGame`。
- 触发前加 30ms 延迟让点击落点有体感（可选）。
- 对比：不建 overlay 对象、不碰 depth，是 Phaser 上最省事的方案。

---

## D. Perfect 反馈升级

### D.1 hit-stop 修法（只冻世界，不冻反馈）

现状：`Juice.hitStop(this, 150)` 把 `timeScale=0` 冻 150ms → **PERFECT 文字和粒子一起冻住**，体感是"卡了一下"。

**修法**（`GameScene.ts` 的 perfect pass 分支，第 854-864 行附近）：

1. 冻结时长 **150ms → 90ms**，恢复 ramp **80ms → 60ms**（Juice.hitStop 参数）。
2. 庆典**不在冻结期播**：用 `window.setTimeout(celebrate, 95)`（真实时间）在冻结刚结束时触发——此时 timeScale 正 ramp 回 1，粒子/文字以近正常速度播。
3. 屏幕震动从 `screenShake(4,100)` 降为 `screenShake(3,80)`（下面加了 zoom，别叠太吵）。

### D.2 粒子加量加粗

`celebrate()` 里（替代当前 `particleBurst(..., 20)`）：

| 参数 | 现值 | 目标值 |
|---|---|---|
| 金色粒子颗数 | 20 | **48** |
| 粒子直径 | 4px | **6px**（新增 `tex_particle_dot_lg`，或给 `createParticleDot` 加 size 参数） |
| 速度 | 40–160 | **60–260** |
| 寿命 | 300–600 | **450–750** |
| 缩放 | 0.8→0 | **1.1→0** |
| 白闪粒子 | 无 | **10 颗 5px 白 `#ffffff`**，寿命 150–250，速度 80–200 |
| 大块碎粒 | 无 | 6 颗 8px `#ffec8b`，寿命 600–800 |

### D.3 金色屏闪 + 轻微 camera zoom

```ts
// 屏闪：全屏矩形 depth 999，tint 金色
const flash = scene.add.rectangle(GAME_WIDTH/2, GAME_HEIGHT/2, GAME_WIDTH, GAME_HEIGHT, 0xffd700, 0.55)
  .setDepth(999);
scene.tweens.add({ targets: flash, alpha: 0, duration: 250, ease: 'Sine.easeOut',
  onComplete: () => flash.destroy() });

// zoom：1 → 1.08 → 1
scene.cameras.main.zoomTo(1.08, 180, 'Sine.easeOut');
scene.time.delayedCall(180, () => scene.cameras.main.zoomTo(1, 240, 'Sine.easeInOut'));
```

### D.4（可选）冲击波圆环

`celebrate()` 追加：Graphics 描边圆从 r=6 扩到 r=70，**350ms**，`#ffd700` 4px，alpha 1→0，`Quart.easeOut`，画完 destroy。与屏闪同时触发。

---

## E. 字体系统 + 商店/选择页动效 + 布局小修

### E.1 3 档字体表（消灭 ≤11px 蚂蚁字）

`src/visuals/Theme.ts` 的 `FONTS` 收编成 3 档，**13px 为绝对下限**：

| 档 | 用途 | 字号 | 现有字号（对照） | 处置 |
|---|---|---|---|---|
| Display-1 | 结算标题 / 场景标题 | **44px / 32px bold** | 44 / 36 / 28 | 结算 44，商店/选择页标题 28→32 |
| Display-2 | 分数 / PERFECT / Combo | **28px bold** | 28 / 30 / 22 | 统一 28 |
| Body | 主按钮 / 卡名 / 提示 | **20 / 16 / 14px bold** | 20 / 18 / 16 / 14 | 按钮 20，卡名 16，次级标注 14 |
| Caption | 明细行 / 描述 / 价格 / 分数条 | **13px**（最小） | 9 / 10 / 11 / 12 / 13 | **9→12、10→13、11→13、12→13** |

逐处对照（消灭蚂蚁字的具体坐标）：

| 位置 | 现值 | 目标值 | 改法 |
|---|---|---|---|
| 升级卡 `1/25` | 9px | **12px** | 移到进度条上方 y-12，别塞在条尾 |
| `还差 X`（升级卡） | 10px | **13px** | 放到 cost 正下方 |
| 槽位指示器 `门 N…` | 10px | **12px** | y 从 `BAR_Y-14` 改 `BAR_Y-15` |
| 槽位指示器 `塔 N 层` | 12px | **13px** | y `BAR_Y-26`→`BAR_Y-28` |
| 地图解锁条件 `需 N 分…` | 10–11px | **12px** | |
| 升级卡描述 | 11px | **13px** | |
| 升级卡 value / 下值预览 | 12 / 11px | **13px** | |
| HUD 最高分 | 13px | **14px** | |
| 明细行（结算面板） | 13px | **14px** | LINE_H 22→24 |

**布局连锁反应**：升级卡 `CARD_H 72→84`、MetaSelect 卡 `CARD_H 84→92`（卡内行高从 16/16px 拉开成 18px）。字体族保持系统栈 `'Segoe UI', Arial, sans-serif`（无网络依赖），小字靠 **加粗 + 1.5px 描边** 保可读，不靠硬缩字号。

### E.2 教程两行重叠修复

现状：`GameScene.create()` 的静态 `hintText` 在 `(195, 502)` 显示 `'Hold to stack\nRelease to dash'`，`TutorialHints.tutorialText` 也在 `(195, 502)` 显示 `'按住屏幕堆高塔'` → 开场两行叠字。

修法（`GameScene.ts` 第 379-387 行）：
1. 静态 hintText 文案改中文 `'按住堆塔　松手冲刺'`，y **502→552**（挪到教程文案下方）。
2. `if (!progressSystem.tutorialCompleted)` 时 `hintText.setVisible(false)`——首局教学由 tutorialText 全权负责。
3. `completeTutorial()` 回调里再 `setVisible(true)` 淡入（TutorialHints 已有 `fadeOut`，在 `completeTutorial` 后调一次淡入）。

### E.3 商店卡片动效（可选）

- **待机呼吸（零重构，必做级便宜）**：每张卡加一个同圆角的高光 rect（`#ffffff` 0.05 填充），tween alpha `0.04↔0.12`，**1600ms** yoyo `repeat:-1`，`delay: i*180ms` 错峰。卡片不改 Container 也能"活"。
- **hover 抬升（需改 Container，可选）**：每张卡包 Container。hover：`container.y -6` + scale 1.03，**140ms** `Back.easeOut`；卡底加椭圆阴影（offset y+6，alpha 0.3）。卡片 bg 需 `.setInteractive()`。
- **购买/解锁金粒**：`Juice.particleBurst(scene, cardX+CARD_W/2, cardY+CARD_H/2, 0xffd700, 16)` + `floatingText('解锁成功!', ...)`；金币数字 pop（`scale 1.3→1`，100ms `Back.easeOut`）。UpgradeScene `buyUpgrade` 已有 pop，MetaSelect 的 unlock/select 分支补上。

### E.4 中屏 55% 留白利用（可选，纯背景层加法）

`createBackground()` 内追加（depth 介于 sky 与山之间）：

1. **太阳光球**：`(300, 150)`，r=28，`#fff6d5` alpha 0.9，外圈辉光 r=48 alpha 0.35；y 正弦呼吸 ±4px，周期 4s `Sine.easeInOut`。
2. **3 组云簇**（现只有 1 组）：y=120 / 260 / 420，视差 0.15 / 0.25 / 0.35，alpha 0.3。
3. **地平线光带**（见 B.4）：6 层天空条叠上 60px 白色渐变，把"天空吞山"的边界切开。

---

## 附录：涉及文件清单（按改动量排序）

| 文件 | 改动 |
|---|---|
| `src/ui/GameButton.ts` | **新建**：实体按钮组件 |
| `src/ui/SceneTransitions.ts` | **新建**：camera fade 转场工具 |
| `src/visuals/TextureFactory.ts` | 塔块/玩家白烤、路面烘色 |
| `src/visuals/Theme.ts` | `towerBlockColor` HSL 插值、FONTS 3 档表 |
| `src/ui/GameOverPanel.ts` | 错峰入场、按钮换组件、count-up 改 tween |
| `src/scenes/GameScene.ts` | slow-mo 时序、Perfect 庆典、hintText 重叠、转场 |
| `src/scenes/UpgradeScene.ts` | 按钮换组件、转场、卡高、字体 |
| `src/scenes/MetaSelectScene.ts` | 按钮换组件、转场、卡片动效、卡高 |
| `src/systems/progress/maps.ts` | sunrise/sunset 调色板提亮 |

**验收建议**：改完跑 `npx tsc --noEmit` + 现有 v3 回归（`v3-integration` / `verify-economy` / `verify-meta-asserts` / `stuck-after-upgrade`），再让独立审美评审按同管线复测打分，目标 7.0+。
