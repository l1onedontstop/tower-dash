# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: tests/v32-slot-verification.spec.ts >> V3.2 Slot Mechanic — Verification >> b. Precision play — stack to window, release, passes gates
- Location: tests/v32-slot-verification.spec.ts:113:3

# Error details

```
Error: Precision play should survive 3 gates

expect(received).toBe(expected) // Object.is equality

Expected: false
Received: true
```

# Test source

```ts
  52  |     const game = (window as any).__GAME__;
  53  |     if (!game) return { error: 'no game instance' };
  54  |     const scene = game.scene.getScene('GameScene');
  55  |     if (!scene || !scene.scene.isActive()) return { error: 'GameScene not active' };
  56  | 
  57  |     // Access private fields via type assertion
  58  |     const s = scene as any;
  59  |     return {
  60  |       gameOver: s.gameOver,
  61  |       distance: Math.floor(s.distance),
  62  |       gatesPassed: s.gatesPassed,
  63  |       towerHeight: s.player?.towerHeight ?? -1,
  64  |       playerState: s.player?.state ?? 'unknown',
  65  |       isHolding: s.player?.isHolding ?? false,
  66  |       stackRate: s.player?.stackRate ?? 0,
  67  |       maxTower: s.player?.maxTower ?? 0,
  68  |       nextGateHeight: (() => {
  69  |         for (const g of s.gateManager?.gates ?? []) {
  70  |           if (!g.passed) return g.requiredHeight;
  71  |         }
  72  |         return 0;
  73  |       })(),
  74  |       slotWindow: (() => {
  75  |         // Reconstruct from constants for verification
  76  |         return 3; // BASE_SLOT_WINDOW at level 1
  77  |       })(),
  78  |       combo: s.player?.combo ?? 0,
  79  |       score: s.scoreSystem?.getScore() ?? -1,
  80  |     };
  81  |   });
  82  | }
  83  | 
  84  | test.describe('V3.2 Slot Mechanic — Verification', () => {
  85  |   test('a. Hold-to-win now FAILS: game over after extended hold', async ({ page }) => {
  86  |     const errors = await setupGame(page);
  87  | 
  88  |     // Start the game
  89  |     await tap(page);
  90  |     await page.waitForTimeout(300);
  91  | 
  92  |     // Strategy: hold continuously (simulates v2/v3 "hold to win")
  93  |     await mouseDown(page);
  94  |     await page.waitForTimeout(5000);
  95  |     await mouseUp(page);
  96  |     await page.waitForTimeout(1500);
  97  | 
  98  |     // Screenshot
  99  |     await page.screenshot({ path: 'test-results/v32-hold-result.png' });
  100 | 
  101 |     // Check game state via Phaser internals
  102 |     const state = await getGameState(page);
  103 |     console.log('State after hold-to-win:', JSON.stringify(state, null, 2));
  104 | 
  105 |     // Verify: game should be over, and gates passed should be 0 (died at first gate)
  106 |     // or at most 1 (if timing was perfect by accident)
  107 |     expect(state.gameOver, 'Game should be over after hold-to-win strategy').toBe(true);
  108 |     // With base window=3 and gate=3, holding 5s should produce ~41 layers → far exceeds window[3,6] → crash_high
  109 |     expect(state.gatesPassed, 'Hold-to-win should pass 0 or at most 1 gate').toBeLessThanOrEqual(1);
  110 |     expect(errors.length, `Runtime errors: ${errors.join(', ')}`).toBe(0);
  111 |   });
  112 | 
  113 |   test('b. Precision play — stack to window, release, passes gates', async ({ page }) => {
  114 |     const errors = await setupGame(page);
  115 | 
  116 |     // Start game
  117 |     await tap(page);
  118 |     await page.waitForTimeout(300);
  119 | 
  120 |     // First gate: height=3, window=3 → safe zone [3,6]
  121 |     // Initial tower=1, need +2 to enter window. At 8.33/s, need ~0.24s
  122 |     // Stack briefly then release to dash through
  123 |     await mouseDown(page);
  124 |     await page.waitForTimeout(380); // Stack ~3.2 layers → tower ~4.2, in [3,6]
  125 |     await mouseUp(page);
  126 |     await page.waitForTimeout(1500); // Dash through gate
  127 | 
  128 |     let state = await getGameState(page);
  129 |     console.log('State after gate 1:', JSON.stringify(state, null, 2));
  130 | 
  131 |     // Second gate: height=4, window=3 → safe [4,7]
  132 |     await mouseDown(page);
  133 |     await page.waitForTimeout(480); // Stack ~4 layers from ~1 remaining → tower ~5
  134 |     await mouseUp(page);
  135 |     await page.waitForTimeout(1500);
  136 | 
  137 |     state = await getGameState(page);
  138 |     console.log('State after gate 2:', JSON.stringify(state, null, 2));
  139 | 
  140 |     // Third gate: height=5, window=3 → safe [5,8]
  141 |     await mouseDown(page);
  142 |     await page.waitForTimeout(550); // Stack ~4.6 layers
  143 |     await mouseUp(page);
  144 |     await page.waitForTimeout(2000);
  145 | 
  146 |     state = await getGameState(page);
  147 |     console.log('State after precision play:', JSON.stringify(state, null, 2));
  148 | 
  149 |     await page.screenshot({ path: 'test-results/v32-precision-result.png' });
  150 | 
  151 |     // Verify: should NOT be game over after precision play
> 152 |     expect(state.gameOver, 'Precision play should survive 3 gates').toBe(false);
      |                                                                     ^ Error: Precision play should survive 3 gates
  153 |     expect(state.gatesPassed, 'Should pass at least 2 gates with precision').toBeGreaterThanOrEqual(2);
  154 |     expect(errors.length, `Runtime errors: ${errors.join(', ')}`).toBe(0);
  155 |   });
  156 | 
  157 |   test('c. Slot indicator renders — green/red/white zones', async ({ page }) => {
  158 |     const errors = await setupGame(page);
  159 | 
  160 |     // Start game
  161 |     await tap(page);
  162 |     await page.waitForTimeout(200);
  163 | 
  164 |     // Screenshot: initial state with slot indicator
  165 |     await page.screenshot({ path: 'test-results/v32-indicator-initial.png' });
  166 | 
  167 |     // Verify SlotIndicator exists by checking game internals
  168 |     const indicatorExists = await page.evaluate(() => {
  169 |       const game = (window as any).__GAME__;
  170 |       if (!game) return false;
  171 |       const scene = game.scene.getScene('GameScene');
  172 |       if (!scene) return false;
  173 |       const s = scene as any;
  174 |       return s.slotIndicator != null && s.slotIndicator !== undefined;
  175 |     });
  176 |     expect(indicatorExists, 'SlotIndicator should exist on GameScene').toBe(true);
  177 | 
  178 |     // Verify slot indicator has the right components (Graphics for bar + Text for labels)
  179 |     const indicatorState = await page.evaluate(() => {
  180 |       const game = (window as any).__GAME__;
  181 |       const scene = game.scene.getScene('GameScene');
  182 |       const s = scene as any;
  183 |       const si = s.slotIndicator;
  184 |       if (!si) return { error: 'no slot indicator' };
  185 |       return {
  186 |         hasGraphics: si.gfx != null,
  187 |         hasMarker: si.marker != null,
  188 |         hasTowerText: si.towerText != null,
  189 |         hasGateText: si.gateText != null,
  190 |         isHidden: si.isHidden,
  191 |       };
  192 |     });
  193 |     console.log('Slot indicator state:', JSON.stringify(indicatorState, null, 2));
  194 | 
  195 |     expect(indicatorState.hasGraphics, 'Slot bar should have graphics').toBe(true);
  196 |     expect(indicatorState.hasMarker, 'Tower marker should exist').toBe(true);
  197 |     expect(indicatorState.hasTowerText, 'Tower text should exist').toBe(true);
  198 |     expect(indicatorState.hasGateText, 'Gate text should exist').toBe(true);
  199 |     expect(indicatorState.isHidden, 'Slot indicator should be visible initially').toBe(false);
  200 | 
  201 |     // Stack and check indicator updates
  202 |     await mouseDown(page);
  203 |     await page.waitForTimeout(600);
  204 |     await mouseUp(page);
  205 |     await page.waitForTimeout(300);
  206 | 
  207 |     await page.screenshot({ path: 'test-results/v32-indicator-stacked.png' });
  208 | 
  209 |     expect(errors.length, `Runtime errors: ${errors.join(', ')}`).toBe(0);
  210 |   });
  211 | 
  212 |   test('d. Failure attribution — crash_high vs crash_low messages differ', async ({ page }) => {
  213 |     // ---- Part 1: crash_high (stack far past window) ----
  214 |     const errors = await setupGame(page);
  215 | 
  216 |     // Start and stack WAY past window
  217 |     await tap(page);
  218 |     await page.waitForTimeout(200);
  219 |     await mouseDown(page);
  220 |     await page.waitForTimeout(3500); // Stack ~29 layers, first gate window=[3,6] → crash_high
  221 |     await mouseUp(page);
  222 |     await page.waitForTimeout(1500);
  223 | 
  224 |     await page.screenshot({ path: 'test-results/v32-crash-high.png' });
  225 | 
  226 |     const stateHigh = await getGameState(page);
  227 |     console.log('crash_high state:', JSON.stringify(stateHigh, null, 2));
  228 |     expect(stateHigh.gameOver, 'crash_high should result in game over').toBe(true);
  229 | 
  230 |     // Check crash attribution: the floating text "堆过头了！撞上门顶" should exist in Phaser's text list
  231 |     const hasCrashHighText = await page.evaluate(() => {
  232 |       const game = (window as any).__GAME__;
  233 |       const scene = game.scene.getScene('GameScene');
  234 |       const s = scene as any;
  235 |       // Check floating texts for crash_high message
  236 |       const texts = s.floatingTexts || [];
  237 |       for (const t of texts) {
  238 |         if (t.text && t.text.includes('堆过头')) return true;
  239 |       }
  240 |       return false;
  241 |     });
  242 | 
  243 |     console.log('Has crash_high floating text:', hasCrashHighText);
  244 |     expect(errors.length, `crash_high errors: ${errors.join(', ')}`).toBe(0);
  245 | 
  246 |     // ---- Part 2: crash_low (don't stack at all) ----
  247 |     const page2 = await page.context().newPage();
  248 |     const errors2: string[] = [];
  249 |     page2.on('pageerror', (err: Error) => errors2.push(err.message));
  250 | 
  251 |     await page2.goto(GAME_URL, { waitUntil: 'domcontentloaded' });
  252 |     await page2.waitForSelector('canvas', { timeout: 15000 });
```