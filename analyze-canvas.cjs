const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });

  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  const c = await page.$('canvas');
  const b = await c.boundingBox();
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;

  // Sample canvas pixel colors at specific positions using canvas API
  async function sampleCanvas(label, positions) {
    const results = await page.evaluate(({ posList }) => {
      const canvas = document.querySelector('canvas');
      if (!canvas) return [];
      // Try WebGL context first, then 2D
      let ctx = canvas.getContext('webgl2') || canvas.getContext('webgl');
      const results = [];

      // For Phaser (WebGL), we can't readPixels easily without complex setup.
      // Instead, let's analyze the DOM and scene objects.

      // Get Phaser game state
      const g = window.__GAME__;
      const s = g ? g.scene.getScene('GameScene') : null;
      const info = {
        gameObjects: s ? s.children.list.map(c => ({ type: c.type, x: Math.round(c.x), y: Math.round(c.y), visible: c.visible, depth: c.depth, alpha: Math.round(c.alpha * 100) / 100 })) : [],
        totalChildren: s ? s.children.length : 0,
        camera: s ? { x: Math.round(s.cameras.main.scrollX), y: Math.round(s.cameras.main.scrollY), zoom: s.cameras.main.zoom } : null,
        bgColor: g ? g.config.backgroundColor : null,
      };
      return info;
    }, { posList: positions });

    console.log(`\n=== CANVAS ANALYSIS: ${label} ===`);
    console.log(JSON.stringify(results, null, 2));
  }

  // Helper: get scene object info focused on visuals
  async function getSceneVisuals() {
    return page.evaluate(() => {
      const g = window.__GAME__;
      if (!g) return null;
      const s = g.scene.getScene('GameScene');

      // Get all text objects
      const texts = [];
      s.children.each(c => {
        if (c.type === 'Text') {
          texts.push({
            text: c.text,
            x: Math.round(c.x),
            y: Math.round(c.y),
            style: c.style ? { fontSize: c.style.fontSize, color: c.style.color, fontFamily: c.style.fontFamily } : null,
            visible: c.visible,
            depth: c.depth,
            alpha: c.alpha,
          });
        }
      });

      // Get graphics objects (gates, effects, etc.)
      const graphics = [];
      s.children.each(c => {
        if (c.type === 'Graphics') {
          graphics.push({
            x: Math.round(c.x),
            y: Math.round(c.y),
            visible: c.visible,
            depth: c.depth,
            alpha: c.alpha,
            name: c.name || 'unnamed',
          });
        }
      });

      // Get sprite objects
      const sprites = [];
      s.children.each(c => {
        if (c.type === 'Sprite') {
          sprites.push({
            x: Math.round(c.x),
            y: Math.round(c.y),
            tex: c.texture ? c.texture.key : 'none',
            vis: c.visible,
            depth: c.depth,
            alpha: Math.round(c.alpha * 100) / 100,
            scaleX: Math.round(c.scaleX * 100) / 100,
            scaleY: Math.round(c.scaleY * 100) / 100,
            tint: c.tintTopLeft,
          });
        }
      });

      // Get particle emitters
      const particles = [];
      s.children.each(c => {
        if (c.type === 'ParticleEmitter') {
          particles.push({
            x: Math.round(c.x),
            y: Math.round(c.y),
            active: c.active,
            depth: c.depth,
            quantity: c.quantity,
          });
        }
      });

      // Get image/tileSprite
      const images = [];
      s.children.each(c => {
        if (c.type === 'TileSprite') {
          images.push({
            x: Math.round(c.x), y: Math.round(c.y),
            w: Math.round(c.width), h: Math.round(c.height),
            tex: c.texture.key,
            depth: c.depth,
            tileX: Math.round(c.tilePositionX),
          });
        }
      });

      return {
        textCount: texts.length,
        texts,
        graphicsCount: graphics.length,
        graphics,
        spriteCount: sprites.length,
        sprites,
        particleCount: particles.length,
        particles,
        images,
        totalChildren: s.children.length,
      };
    });
  }

  // Initial state
  console.log('\n===== INITIAL STATE VISUALS =====');
  let visuals = await getSceneVisuals();
  console.log(JSON.stringify(visuals, null, 2));

  // Stacking
  console.log('\n===== STACKING STATE VISUALS =====');
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.waitForTimeout(500);
  visuals = await getSceneVisuals();
  console.log(JSON.stringify(visuals, null, 2));
  await page.mouse.up();

  // Dashing
  console.log('\n===== DASHING STATE VISUALS =====');
  await page.waitForTimeout(200);
  visuals = await getSceneVisuals();
  console.log(JSON.stringify(visuals, null, 2));

  // Gameplay after a few gates
  await page.waitForTimeout(4000);
  console.log('\n===== MID-GAMEPLAY VISUALS =====');
  visuals = await getSceneVisuals();
  console.log(JSON.stringify(visuals, null, 2));

  // Let's also check what the game state looks like
  let gs = await page.evaluate(() => {
    const g = window.__GAME__;
    const s = g.scene.getScene('GameScene');
    return {
      gameOver: s.gameOver,
      gates: s.gatesPassed,
      score: s.scoreSystem.getScore(),
      tower: Math.round(s.player.towerHeight * 100) / 100,
      state: s.player.state,
      dashTrailActive: !!s.__lookupGetter__,
      timeScale: s.time.timeScale,
    };
  });
  console.log('\n===== GAME STATE =====');
  console.log(JSON.stringify(gs, null, 2));

  // Game over
  if (!gs.gameOver) {
    // Force game over by not stacking
    for (let i = 0; i < 8; i++) {
      await page.mouse.down();
      await page.mouse.up();
      await page.waitForTimeout(2500);
      gs = await page.evaluate(() => {
        const g = window.__GAME__;
        const s = g.scene.getScene('GameScene');
        return { gameOver: s.gameOver };
      });
      if (gs && gs.gameOver) break;
    }
    await page.waitForTimeout(1000);
  }

  console.log('\n===== GAME OVER VISUALS =====');
  visuals = await getSceneVisuals();
  console.log(JSON.stringify(visuals, null, 2));

  await browser.close();
})();
