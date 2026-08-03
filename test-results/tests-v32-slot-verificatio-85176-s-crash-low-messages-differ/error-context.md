# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: tests/v32-slot-verification.spec.ts >> V3.2 Slot Mechanic — Verification >> d. Failure attribution — crash_high vs crash_low messages differ
- Location: tests/v32-slot-verification.spec.ts:212:3

# Error details

```
Error: crash_low should result in game over

expect(received).toBe(expected) // Object.is equality

Expected: true
Received: false
```

# Test source

```ts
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
  253 |     await page2.waitForTimeout(2500);
  254 | 
  255 |     // Tap to start but barely hold (tower stays ~1, gate=3, window=[3,6] → crash_low)
  256 |     await tap(page2);
  257 |     await page2.waitForTimeout(5000); // Just slide into the gate with tower=1
  258 | 
  259 |     await page2.screenshot({ path: 'test-results/v32-crash-low.png' });
  260 | 
  261 |     const stateLow = await page2.evaluate(() => {
  262 |       const game = (window as any).__GAME__;
  263 |       const scene = game.scene.getScene('GameScene');
  264 |       const s = scene as any;
  265 |       return {
  266 |         gameOver: s.gameOver,
  267 |         gatesPassed: s.gatesPassed,
  268 |         towerHeight: s.player?.towerHeight,
  269 |       };
  270 |     });
  271 |     console.log('crash_low state:', JSON.stringify(stateLow, null, 2));
  272 | 
  273 |     // Check crash_low attribution
  274 |     const hasCrashLowText = await page2.evaluate(() => {
  275 |       const game = (window as any).__GAME__;
  276 |       const scene = game.scene.getScene('GameScene');
  277 |       const s = scene as any;
  278 |       const texts = s.floatingTexts || [];
  279 |       for (const t of texts) {
  280 |         if (t.text && (t.text.includes('不够高') || t.text.includes('堆得太少'))) return true;
  281 |       }
  282 |       return false;
  283 |     });
  284 | 
  285 |     console.log('Has crash_low floating text:', hasCrashLowText);
  286 |     console.log('StateLow.gameOver:', stateLow.gameOver);
  287 |     console.log('StateLow.gatesPassed:', stateLow.gatesPassed);
  288 | 
> 289 |     expect(stateLow.gameOver, 'crash_low should result in game over').toBe(true);
      |                                                                       ^ Error: crash_low should result in game over
  290 |     expect(errors2.length, `crash_low errors: ${errors2.join(', ')}`).toBe(0);
  291 |   });
  292 | });
  293 | 
```