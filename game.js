const canvas = document.getElementById("world");
const ctx = canvas.getContext("2d");
const mapCanvas = document.getElementById("map");
const mapCtx = mapCanvas.getContext("2d");

const ui = {
  hp: document.getElementById("hpBar"),
  stamina: document.getElementById("staminaBar"),
  xp: document.getElementById("xpBar"),
  quest: document.getElementById("questText"),
  prompt: document.getElementById("prompt"),
  toast: document.getElementById("toast"),
  region: document.getElementById("regionName"),
  level: document.getElementById("levelText"),
  coins: document.getElementById("coinText"),
  books: document.getElementById("bookText"),
  breath: document.getElementById("breathText"),
  levelReq: document.getElementById("levelReq"),
  volume: document.getElementById("bgmVolume"),
  settingsGear: document.getElementById("settingsGear"),
  settingsPanel: document.getElementById("settingsPanel"),
  settingsClose: document.getElementById("settingsClose"),
  start: document.getElementById("start"),
  startButton: document.getElementById("startButton"),
};

const spriteSheet = new Image();
spriteSheet.src = "gamerandsomemoney.png";
let audioContext = null;
let bgmGain = null;
let bgmBuffer = null;
let bgmSource = null;
const bgmAudio = new Audio("BGM.mp3");
const bossAudio = new Audio("boss music.mp3");
bgmAudio.loop = true;
bgmAudio.volume = 0.16;
bossAudio.loop = true;
bossAudio.volume = 0.28;

async function initAudio() {
  if (audioContext) return;
  audioContext = new (window.AudioContext || window.webkitAudioContext)();
  bgmGain = audioContext.createGain();
  bgmGain.gain.value = 0.16;
  bgmGain.connect(audioContext.destination);
}

function stopBgmSource() {
  if (!bgmSource) return;
  try {
    bgmSource.stop(0);
  } catch (e) {
    // ignore if already stopped
  }
  try {
    bgmSource.disconnect();
  } catch (e) {
    // ignore disconnect failures
  }
  bgmSource = null;
}

function stopBgm() {
  stopBgmSource();
  try {
    bgmAudio.pause();
  } catch (e) {
    // ignore
  }
}

function stopBossMusic() {
  try {
    bossAudio.pause();
    bossAudio.currentTime = 0;
  } catch (e) {
    // ignore
  }
}

function startBossMusic() {
  stopBgm();
  if (bossAudio.paused) {
    bossAudio.play().catch(() => {});
  }
}

async function initBgm() {
  try {
    await initAudio();
    if (bgmBuffer) return;
    const response = await fetch("BGM.mp3");
    const arrayBuffer = await response.arrayBuffer();
    bgmBuffer = await audioContext.decodeAudioData(arrayBuffer);
  } catch (error) {
    console.warn("BGM Web Audio init failed, falling back to HTMLAudioElement", error);
    bgmBuffer = null;
  }
}

function startBgmSource() {
  if (!bgmBuffer || bgmSource) return;
  bgmSource = audioContext.createBufferSource();
  bgmSource.buffer = bgmBuffer;
  bgmSource.loop = true;
  bgmSource.connect(bgmGain);
  bgmSource.start(0);
}

async function playBgm() {
  stopBossMusic();
  try {
    await initBgm();
    if (audioContext && audioContext.state === "suspended") {
      await audioContext.resume();
    }
    if (bgmBuffer) {
      startBgmSource();
      return;
    }
  } catch (error) {
    console.warn("BGM play failed in Web Audio", error);
  }
  bgmAudio.play().catch(() => {});
}

function setBgmVolume(value) {
  const volume = Number(value) / 100;
  if (bgmGain) bgmGain.gain.value = volume;
  bgmAudio.volume = volume;
}

const sprite = {
  idle: { x: 46, y: 42, w: 190, h: 315 },
  slash: { x: 44, y: 416, w: 245, h: 210 },
  cast: { x: 490, y: 403, w: 270, h: 230 },
  spin: { x: 48, y: 665, w: 290, h: 260 },
  coinBag: { x: 54, y: 1324, w: 220, h: 150 },
  chest: { x: 350, y: 1318, w: 240, h: 152 },
  breathIcon: { x: 870, y: 392, w: 120, h: 105 },
  feather: { x: 850, y: 670, w: 120, h: 110 },
};

const assetSources = {
  boss: "assets_clean/boss.png",
  bossAttack: "assets_clean/bossattack.png",
  finalBoss: "final boss.png",
  effect: "effect.png",
  flower: "assets_clean/flower.png",
  grass: "assets_clean/grass.png",
  npc: "assets_clean/npc.png",
  rock: "assets_clean/rock.png",
  slime: "assets_clean/slime.png",
  tower: "assets_clean/tower.png",
  tree: "assets_clean/tree.png",
  water: "assets_clean/water.png",
  newTree: "assets_clean/newtree.png",
  newTower: "assets_clean/newtower.png",
  money: "assets_clean/money.png",
};
const assets = {};
for (const [key, src] of Object.entries(assetSources)) {
  assets[key] = new Image();
  assets[key].src = src;
}

// 處理 final boss 去背：把近白色像素變為透明，並在記憶體建立處理後影像
if (assets.finalBoss) {
  assets.finalBoss.addEventListener("load", () => {
    try {
      const img = assets.finalBoss;
      const c = document.createElement("canvas");
      c.width = img.naturalWidth || img.width;
      c.height = img.naturalHeight || img.height;
      const cx = c.getContext("2d");
      cx.drawImage(img, 0, 0);
      const id = cx.getImageData(0, 0, c.width, c.height);
      const d = id.data;
      // 強制移除接近白色的像素並做小範圍擴張以消除白邊
      const threshold = 100; // 距離小於此視為白色並移除
      const expandThreshold = 25; // 擴張檢查的額外距離
      const w = c.width;
      const h = c.height;
      const mask = new Uint8Array(w * h);
      // 第一遍：標記並移除明顯白色像素
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3];
          if (a === 0) {
            mask[y * w + x] = 0;
            continue;
          }
          const dr = 255 - r;
          const dg = 255 - g;
          const db = 255 - b;
          const dist = Math.sqrt(dr * dr + dg * dg + db * db);
          if (dist <= threshold) {
            d[i + 3] = 0;
            mask[y * w + x] = 1;
          } else {
            mask[y * w + x] = 0;
          }
        }
      }
      // 第二遍：對標記像素做 1px 鄰域擴張，若鄰近像素也偏白則一併移除，減少殘留光暈
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (!mask[y * w + x]) continue;
          for (let oy = -1; oy <= 1; oy++) {
            for (let ox = -1; ox <= 1; ox++) {
              const nx = x + ox;
              const ny = y + oy;
              if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
              const ni = (ny * w + nx) * 4;
              const r = d[ni], g = d[ni + 1], b = d[ni + 2], a = d[ni + 3];
              if (a === 0) continue;
              const dr = 255 - r;
              const dg = 255 - g;
              const db = 255 - b;
              const dist = Math.sqrt(dr * dr + dg * dg + db * db);
              if (dist <= threshold + expandThreshold) d[ni + 3] = 0;
            }
          }
        }
      }
      cx.putImageData(id, 0, 0);
      const dataUrl = c.toDataURL();
      assets.finalBossProcessed = new Image();
      assets.finalBossProcessed.src = dataUrl;
    } catch (e) {
      console.warn("final boss processing failed", e);
    }
  });
}

const assetCrop = {
  boss: {
    teal: { x: 60, y: 190, w: 360, h: 430 },
    purple: { x: 450, y: 165, w: 360, h: 440 },
    pink: { x: 835, y: 180, w: 360, h: 430 },
  },
  bossAttack: {
    slash1: { x: 40, y: 60, w: 360, h: 190 },
    slash2: { x: 330, y: 300, w: 360, h: 190 },
    vortex: { x: 690, y: 55, w: 490, h: 420 },
    bolt: { x: 60, y: 548, w: 310, h: 100 },
    boltLong: { x: 640, y: 548, w: 500, h: 100 },
    tealOrb: { x: 60, y: 735, w: 215, h: 215 },
    purpleOrb: { x: 330, y: 735, w: 215, h: 215 },
    pinkOrb: { x: 600, y: 735, w: 215, h: 215 },
    ring: { x: 78, y: 1020, w: 500, h: 170 },
  },
  effect: {
    comet1: { x: 0, y: 0, w: 256, h: 256 },
    comet2: { x: 256, y: 0, w: 256, h: 256 },
    comet3: { x: 512, y: 0, w: 256, h: 256 },
    comet4: { x: 768, y: 0, w: 256, h: 256 },
    comet5: { x: 1024, y: 0, w: 256, h: 256 },
    comet6: { x: 1280, y: 0, w: 256, h: 256 },
    orb1: { x: 0, y: 256, w: 256, h: 256 },
    orb2: { x: 256, y: 256, w: 256, h: 256 },
    orb3: { x: 512, y: 256, w: 256, h: 256 },
    orb4: { x: 768, y: 256, w: 256, h: 256 },
    orb5: { x: 1024, y: 256, w: 256, h: 256 },
    orb6: { x: 1280, y: 256, w: 256, h: 256 },
    ring1: { x: 0, y: 512, w: 256, h: 256 },
    ring2: { x: 256, y: 512, w: 256, h: 256 },
    ring3: { x: 512, y: 512, w: 256, h: 256 },
    ring4: { x: 768, y: 512, w: 256, h: 256 },
    ring5: { x: 1024, y: 512, w: 256, h: 256 },
    ring6: { x: 1280, y: 512, w: 256, h: 256 },
    beam1: { x: 0, y: 768, w: 256, h: 256 },
    beam2: { x: 256, y: 768, w: 256, h: 256 },
    beam3: { x: 512, y: 768, w: 256, h: 256 },
    tower1: { x: 768, y: 768, w: 256, h: 256 },
    blast1: { x: 1024, y: 768, w: 256, h: 256 },
    blast2: { x: 1280, y: 768, w: 256, h: 256 },
  },
  slime: {
    teal: { x: 70, y: 130, w: 250, h: 270 },
    tealSpin: { x: 850, y: 105, w: 330, h: 310 },
    purple: { x: 60, y: 525, w: 300, h: 285 },
    purpleCast: { x: 820, y: 500, w: 330, h: 310 },
    fire: { x: 60, y: 890, w: 300, h: 300 },
    fireCast: { x: 820, y: 870, w: 340, h: 330 },
  },
  tower: {
    unlit: { x: 70, y: 150, w: 380, h: 900 },
    lit: { x: 475, y: 145, w: 380, h: 900 },
  },
  newTower: {
    unlitFan: { x: 70, y: 50, w: 320, h: 410 },
    unlitOrb: { x: 460, y: 75, w: 330, h: 390 },
    unlitRoof: { x: 855, y: 55, w: 310, h: 405 },
    litFan: { x: 70, y: 525, w: 320, h: 395 },
    litOrb: { x: 460, y: 525, w: 330, h: 395 },
    litRoof: { x: 855, y: 520, w: 310, h: 405 },
  },
  tree: {
    big: { x: 20, y: 115, w: 440, h: 570 },
    mid: { x: 465, y: 130, w: 355, h: 550 },
    small: { x: 160, y: 760, w: 210, h: 340 },
    log: { x: 810, y: 910, w: 360, h: 160 },
  },
  newTree: {
    flowerBig: { x: 35, y: 35, w: 365, h: 360 },
    deepBig: { x: 465, y: 35, w: 360, h: 365 },
    blueBig: { x: 890, y: 40, w: 335, h: 360 },
    oldBig: { x: 45, y: 455, w: 350, h: 365 },
    roundBig: { x: 455, y: 445, w: 370, h: 365 },
    darkBig: { x: 875, y: 470, w: 350, h: 340 },
    small: { x: 115, y: 825, w: 260, h: 250 },
    yellow: { x: 430, y: 835, w: 245, h: 245 },
    young: { x: 720, y: 875, w: 175, h: 205 },
    dead: { x: 955, y: 815, w: 245, h: 270 },
  },
  rock: {
    small: { x: 104, y: 132, w: 72, h: 62 },
    pebble: { x: 176, y: 144, w: 76, h: 52 },
    mid: { x: 470, y: 118, w: 158, h: 92 },
    tall: { x: 505, y: 490, w: 255, h: 230 },
    big: { x: 70, y: 485, w: 380, h: 260 },
    flat: { x: 650, y: 870, w: 545, h: 225 },
  },
  flower: {
    white: { x: 620, y: 75, w: 110, h: 130 },
    pink: { x: 750, y: 230, w: 130, h: 130 },
    blue: { x: 620, y: 420, w: 135, h: 130 },
    bush: { x: 620, y: 890, w: 190, h: 135 },
  },
  npc: {
    girl: { x: 250, y: 40, w: 245, h: 560 },
    blacksmith: { x: 230, y: 610, w: 310, h: 560 },
  },
  grass: {
    tile1: { x: 70, y: 70, w: 175, h: 170 },
    tile2: { x: 320, y: 70, w: 175, h: 170 },
    tileDark: { x: 570, y: 70, w: 175, h: 170 },
    tilePath: { x: 70, y: 320, w: 175, h: 170 },
  },
  water: {
    tile: { x: 72, y: 72, w: 154, h: 154 },
    ripple: { x: 682, y: 317, w: 154, h: 154 },
  },
  money: {
    coin: { x: 62, y: 50, w: 255, h: 255 },
    star: { x: 865, y: 875, w: 310, h: 305 },
  },
};

const keys = new Set();
const world = { w: 5200, h: 4200, time: 0, started: false };
const camera = { x: 0, y: 0, shake: 0 };
let dpr = 1;
let guide = false;
let last = performance.now();

const player = {
  x: 2480,
  y: 2230,
  vx: 0,
  vy: 0,
  hp: 100,
  stamina: 100,
  xp: 0,
  level: 1,
  maxLevel: 10,
  breakthrough: false,
  coins: 0,
  books: 0,
  breath: 0,
  facing: 0,
  attackCd: 0,
  skillCd: 0,
  rangedCd: 0,
  teleportCd: 0,
  invuln: 0,
};

const boss = {
  x: 3760,
  y: 3270,
  name: "風暴核心",
  hp: 1000,
  maxHp: 1000,
  active: false,
  defeated: false,
  phase: 1,
  cd: 1,
  summonCd: 6,
  hit: 0,
};

const finalBoss = {
  x: 0,
  y: 0,
  hp: 0,
  maxHp: 0,
  active: false,
  spawned: false,
  timer: 0,
  timeLimit: 60,
  hit: 0,
  attackCd: 0,
  state: "idle", // idle, warning, slash, beam
  stateTimer: 0,
  targetAngle: 0,
  warningType: null,
};


const towers = [
  { x: 1110, y: 760, lit: false, name: "東風塔" },
  { x: 4250, y: 980, lit: false, name: "赤風塔" },
  { x: 3670, y: 3190, lit: false, name: "湖風塔" },
];

const npcs = [
  { x: 2550, y: 2160, name: "璃洛", line: "這次回到 2D 手感。按 Q 會指向下一個目標。" },
  { x: 3340, y: 2740, name: "岬角鐵匠", line: "Boss 很兇，但畫面不會再被整片特效蓋住。" },
];

const enemies = [];
const bullets = [];
const drops = [];
const particles = [];
const rings = [];
const trees = [];
const rocks = [];
const flowers = [];
const rand = mulberry32(99173);

function mulberry32(seed) {
  return function random() {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function resize() {
  dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
  canvas.style.width = `${innerWidth}px`;
  canvas.style.height = `${innerHeight}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function imageReady(img) {
  return img && img.complete && img.naturalWidth > 0;
}

function drawAsset(img, crop, x, y, w, h) {
  if (!imageReady(img) || !crop) return false;
  ctx.drawImage(img, crop.x, crop.y, crop.w, crop.h, x, y, w, h);
  return true;
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function spawnWorld() {
  for (let i = 0; i < 260; i++) {
    const x = 120 + rand() * (world.w - 240);
    const y = 120 + rand() * (world.h - 240);
    if (distance({ x, y }, boss) > 520) trees.push({ x, y, size: 0.7 + rand() * 1.25, sway: rand() * 8 });
  }
  for (let i = 0; i < 70; i++) rocks.push({ x: rand() * world.w, y: rand() * world.h, r: 16 + rand() * 34 });
  for (let i = 0; i < 120; i++) flowers.push({ x: rand() * world.w, y: rand() * world.h, c: ["#fff1a6", "#ff7edb", "#7bffe3", "#aac8ff"][Math.floor(rand() * 4)] });

  const camps = [[850, 1150], [1340, 700], [4020, 1120], [4380, 790], [3480, 3060], [3920, 3370], [2780, 1780], [1960, 2950]];
  camps.forEach(([cx, cy], camp) => {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      enemies.push({
        x: cx + Math.cos(a) * (90 + rand() * 70),
        y: cy + Math.sin(a) * (90 + rand() * 70),
        sx: cx,
        sy: cy,
        hp: 45 + camp * 5,
        maxHp: 45 + camp * 5,
        type: camp % 3,
        cd: rand() * 1.3,
        hit: 0,
      });
    }
  });
}

function allTowersLit() {
  return towers.every((t) => t.lit);
}

function objective() {
  if (allTowersLit() && !boss.defeated) return boss;
  const unlit = towers.filter((t) => !t.lit);
  if (unlit.length) return unlit.reduce((best, t) => (distance(t, player) < distance(best, player) ? t : best), unlit[0]);
  return { x: 2480, y: 2230, name: "晨曦營地" };
}

function showToast(text) {
  ui.toast.textContent = text;
  ui.toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => ui.toast.classList.remove("show"), 2400);
}

function startGame() {
  if (world.started) return;
  world.started = true;
  if (ui.start) {
    ui.start.remove();
    ui.start = null;
  }
  playBgm();
  showToast("已切回 2D 手感。按 B 可直接測 Boss。");
}

function update(dt) {
  world.time += dt;
  player.attackCd = Math.max(0, player.attackCd - dt);
  player.skillCd = Math.max(0, player.skillCd - dt);
  player.rangedCd = Math.max(0, player.rangedCd - dt);
  player.teleportCd = Math.max(0, player.teleportCd - dt);
  player.invuln = Math.max(0, player.invuln - dt);
  camera.shake = Math.max(camera.shake, 0);
  camera.shake = Math.max(0, camera.shake - dt * 20);

  let ax = 0;
  let ay = 0;
  if (keys.has("w") || keys.has("arrowup")) ay -= 1;
  if (keys.has("s") || keys.has("arrowdown")) ay += 1;
  if (keys.has("a") || keys.has("arrowleft")) ax -= 1;
  if (keys.has("d") || keys.has("arrowright")) ax += 1;
  if (ax || ay) {
    const len = Math.hypot(ax, ay);
    ax /= len;
    ay /= len;
    player.facing = Math.atan2(ay, ax);
  }

  const sprint = keys.has("shift") && player.stamina > 3 && (ax || ay);
  const speed = sprint ? 390 : 245;
  player.stamina += sprint ? -32 * dt : 24 * dt;
  player.stamina = clamp(player.stamina, 0, 100);
  player.vx = lerp(player.vx, ax * speed, 1 - Math.pow(0.0008, dt));
  player.vy = lerp(player.vy, ay * speed, 1 - Math.pow(0.0008, dt));
  player.x = clamp(player.x + player.vx * dt, 60, world.w - 60);
  player.y = clamp(player.y + player.vy * dt, 60, world.h - 60);
  resolvePlayerObstacles();

  updateEnemies(dt);
  updateBoss(dt);
  updateFinalBoss(dt);
  updateBullets(dt);
  updateDrops(dt);
  autoLevelUp();
  updateEffects(dt);
  updateCamera(dt);
  updateUi();
}

function levelCost() {
  if (player.level >= player.maxLevel) {
    return { coins: 250, books: 16, breath: 3, breakthrough: true };
  }
  return { coins: 20 + player.level * 12, books: 1 + Math.floor(player.level / 2), breath: 0, breakthrough: false };
}

function tryLevelUp() {
  const cost = levelCost();
  if (cost.breakthrough) {
    if (player.breakthrough) {
      showToast("突破已完成，下一階段內容稍後開放。");
      return;
    }
    if (player.coins >= cost.coins && player.books >= cost.books && player.breath >= cost.breath) {
      player.coins -= cost.coins;
      player.books -= cost.books;
      player.breath -= cost.breath;
      player.breakthrough = true;
      player.maxLevel = 20;
      showToast("突破成功：等級上限提升至 Lv 20。");
    } else {
      showToast(`突破需要金幣 ${cost.coins}、等級之書 ${cost.books}、微風的氣息 ${cost.breath}。`);
    }
    return;
  }
  if (player.coins >= cost.coins && player.books >= cost.books) {
    player.coins -= cost.coins;
    player.books -= cost.books;
    player.level += 1;
    player.hp = 100;
    showToast(`升等成功：Lv ${player.level}`);
  } else {
    showToast(`升等需要金幣 ${cost.coins}、等級之書 ${cost.books}。`);
  }
}

function autoLevelUp() {
  while (true) {
    const cost = levelCost();
    if (cost.breakthrough) {
      if (player.breakthrough) break;
      if (player.coins >= cost.coins && player.books >= cost.books && player.breath >= cost.breath) {
        player.coins -= cost.coins;
        player.books -= cost.books;
        player.breath -= cost.breath;
        player.breakthrough = true;
        player.maxLevel = 20;
        showToast("突破成功：等級上限提升至 Lv 20。自動升級已完成。");
      } else {
        break;
      }
    } else {
      if (player.coins >= cost.coins && player.books >= cost.books) {
        player.coins -= cost.coins;
        player.books -= cost.books;
        player.level += 1;
        player.hp = 100;
        showToast(`自動升等：Lv ${player.level}`);
      } else {
        break;
      }
    }
  }
}

function updateCamera(dt) {
  const sx = (rand() - 0.5) * camera.shake;
  const sy = (rand() - 0.5) * camera.shake;
  camera.x = lerp(camera.x, player.x - innerWidth / 2 + sx, 1 - Math.pow(0.00002, dt));
  camera.y = lerp(camera.y, player.y - innerHeight / 2 + sy, 1 - Math.pow(0.00002, dt));
  camera.x = clamp(camera.x, 0, world.w - innerWidth);
  camera.y = clamp(camera.y, 0, world.h - innerHeight);
}

function resolvePlayerObstacles() {
  const playerRadius = 18;
  for (const rock of rocks) {
    if (Math.abs(player.x - rock.x) > rock.r * 2.9 || Math.abs(player.y - rock.y) > rock.r * 1.8) continue;
    const rx = Math.max(18, rock.r * 1.18);
    const ry = Math.max(12, rock.r * 0.62);
    const dx = player.x - rock.x;
    const dy = player.y - (rock.y - rock.r * 0.12);
    const nx = dx / (rx + playerRadius);
    const ny = dy / (ry + playerRadius * 0.72);
    const d = nx * nx + ny * ny;
    if (d >= 1 || d === 0) continue;
    const a = Math.atan2(ny, nx);
    const targetX = Math.cos(a) * (rx + playerRadius);
    const targetY = Math.sin(a) * (ry + playerRadius * 0.72);
    player.x += (targetX - dx) * 0.72;
    player.y += (targetY - dy) * 0.72;
    player.vx *= 0.25;
    player.vy *= 0.25;
  }
  player.x = clamp(player.x, 60, world.w - 60);
  player.y = clamp(player.y, 60, world.h - 60);
}

function isTeleportBlocked(x, y) {
  const playerRadius = 18;
  if (x < 60 || x > world.w - 60 || y < 60 || y > world.h - 60) return true;
  for (const rock of rocks) {
    const rx = Math.max(18, rock.r * 1.18);
    const ry = Math.max(12, rock.r * 0.62);
    const dx = x - rock.x;
    const dy = y - (rock.y - rock.r * 0.12);
    const nx = dx / (rx + playerRadius);
    const ny = dy / (ry + playerRadius * 0.72);
    if (nx * nx + ny * ny < 1) return true;
  }
  return false;
}

function teleportPlayer() {
  const teleportDistance = 3 * 120;
  const angle = player.facing || 0;
  const targetX = player.x + Math.cos(angle) * teleportDistance;
  const targetY = player.y + Math.sin(angle) * teleportDistance;
  let finalX = player.x;
  let finalY = player.y;
  const steps = 8;
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    const x = clamp(player.x + (targetX - player.x) * t, 60, world.w - 60);
    const y = clamp(player.y + (targetY - player.y) * t, 60, world.h - 60);
    if (!isTeleportBlocked(x, y)) {
      finalX = x;
      finalY = y;
      break;
    }
  }
  if (finalX === player.x && finalY === player.y) return;
  rings.push({ x: player.x, y: player.y, r: 28, max: 220, t: 0, life: 0.36, color: "#69f7d6", sprite: "vortex" });
  burst(player.x, player.y, "#72ffe2", 18, 180);
  player.x = finalX;
  player.y = finalY;
  player.vx = 0;
  player.vy = 0;
  player.teleportCd = 0.18;
  rings.push({ x: player.x, y: player.y, r: 28, max: 220, t: 0, life: 0.36, color: "#ffffff", sprite: "vortex" });
  burst(player.x, player.y, "#ffffff", 12, 130);
  showToast("瞬移啟動！");
}

function updateEnemies(dt) {
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    e.hit = Math.max(0, e.hit - dt);
    e.cd -= dt;
    const d = distance(e, player);
    const target = d < 560 ? player : { x: e.sx, y: e.sy };
    const a = Math.atan2(target.y - e.y, target.x - e.x);
    if (d > 64 || target !== player) {
      e.x += Math.cos(a) * (target === player ? 112 : 36) * dt;
      e.y += Math.sin(a) * (target === player ? 112 : 36) * dt;
    }
    if (target === player && d < 62 && e.cd <= 0) {
      e.cd = 1.05 + rand() * 0.5;
      damagePlayer(8 + e.type * 3, e);
    }
  }
}

function updateBoss(dt) {
  if (boss.defeated) return;
  boss.hit = Math.max(0, boss.hit - dt);
  boss.phase = boss.hp < boss.maxHp * 0.3 ? 3 : boss.hp < boss.maxHp * 0.64 ? 2 : 1;

  if (!boss.active) {
    if (allTowersLit() || distance(boss, player) < 360) {
      boss.active = allTowersLit();
      showToast(boss.active ? "風暴核心甦醒。" : "風暴核心仍被三座風塔封印。");
      if (boss.active) {
        camera.shake = 24;
        rings.push({ x: boss.x, y: boss.y, r: 80, max: 520, t: 0, life: 1.1, color: "#b482ff", sprite: "vortex" });
        burst(boss.x, boss.y, "#b482ff", 42, 420);
        startBossMusic();
      }
    }
    return;
  }

  boss.cd -= dt;
  boss.summonCd -= dt;
  if (distance(boss, player) < 138) damagePlayer(18 + boss.phase * 5, boss);
  if (boss.cd <= 0) {
    boss.cd = boss.phase === 3 ? 0.78 : boss.phase === 2 ? 1.05 : 1.35;
    bossVolley();
  }
  if (boss.summonCd <= 0) {
    boss.summonCd = boss.phase === 3 ? 4.2 : 6.2;
    summonAdds();
  }

  // final boss spawn/handling is separate (spawned when boss.phase === 3 and defeated)
}

function updateFinalBoss(dt) {
  if (!finalBoss.active) return;
  finalBoss.hit = Math.max(0, finalBoss.hit - dt);
  finalBoss.timer -= dt;
  // 緩慢追向玩家
  const a = Math.atan2(player.y - finalBoss.y, player.x - finalBoss.x);
  finalBoss.x += Math.cos(a) * 56 * dt;
  finalBoss.y += Math.sin(a) * 56 * dt;

  // 最終魔王攻擊狀態機器：斬擊與光束，並保留部分子彈攻擊
  finalBoss.attackCd -= dt;
  finalBoss.stateTimer -= dt;
  if (finalBoss.state === "idle" && finalBoss.attackCd <= 0) {
    finalBoss.targetAngle = Math.atan2(player.y - finalBoss.y, player.x - finalBoss.x);
    finalBoss.warningType = rand() < 0.5 ? "slash" : "beam";
    finalBoss.state = "warning";
    finalBoss.stateTimer = finalBoss.warningType === "slash" ? 1.1 : 1.4;
    finalBoss.attackCd = 4.5 - Math.min(1.4, player.level * 0.08);
    rings.push({ x: finalBoss.x, y: finalBoss.y, r: 28, max: 180, t: 0, life: finalBoss.stateTimer, color: "#ffe0ff", sprite: "vortex" });
  }

  if (finalBoss.state === "warning") {
    if (finalBoss.stateTimer <= 0) {
      finalBoss.state = finalBoss.warningType;
      finalBoss.stateTimer = finalBoss.warningType === "slash" ? 0.3 : 1.0;
      if (finalBoss.warningType === "beam") {
        burst(finalBoss.x, finalBoss.y, "#ff3a3a", 32, 360);
      }
    } else if (finalBoss.warningType === "slash") {
      rings.push({ x: finalBoss.x, y: finalBoss.y, r: 64, max: 320, t: 0, life: finalBoss.stateTimer, color: "rgba(255,80,80,0.28)", arc: finalBoss.targetAngle, sprite: "slash", angle: finalBoss.targetAngle, hit: false });
    } else {
      rings.push({ x: finalBoss.x, y: finalBoss.y, r: 40, max: 760, t: 0, life: finalBoss.stateTimer, color: "rgba(255,50,50,0.28)" });
    }
  }

  if (finalBoss.state === "slash") {
    if (finalBoss.stateTimer <= 0) {
      finalBoss.state = "idle";
      finalBoss.stateTimer = 0;
      const slashAngle = finalBoss.targetAngle;
      const reach = 220;
      const slashDamage = 64 + player.level * 6;
      const slashR = 82;
      const hitX = finalBoss.x + Math.cos(slashAngle) * reach;
      const hitY = finalBoss.y + Math.sin(slashAngle) * reach;
      burst(hitX, hitY, "#ff95ff", 20, 260);
      rings.push({ x: hitX, y: hitY, r: 24, max: 132, t: 0, life: 0.55, color: "#ff69d2" });
      if (distance({ x: hitX, y: hitY }, player) < slashR + 18) {
        damagePlayer(slashDamage, finalBoss);
      }
      finalBoss.attackCd = 2.2 - Math.min(0.8, player.level * 0.04);
    }
  }

  if (finalBoss.state === "beam") {
    if (finalBoss.stateTimer <= 0) {
      finalBoss.state = "idle";
      finalBoss.stateTimer = 0;
      const beamAngle = finalBoss.targetAngle;
      const beamLength = 860;
      const beamWidth = 58;
      const beamDamage = 56 + player.level * 5;
      burst(finalBoss.x, finalBoss.y, "#ff2fff", 22, 320);
      rings.push({ x: finalBoss.x, y: finalBoss.y, r: 26, max: 220, t: 0, life: 0.72, color: "#ff8cff" });
      const px = player.x - finalBoss.x;
      const py = player.y - finalBoss.y;
      const proj = Math.cos(beamAngle) * px + Math.sin(beamAngle) * py;
      const perp = Math.abs(-Math.sin(beamAngle) * px + Math.cos(beamAngle) * py);
      if (proj > 0 && proj < beamLength && perp < beamWidth) {
        damagePlayer(beamDamage, finalBoss);
      }
      finalBoss.attackCd = 3.1 - Math.min(1.1, player.level * 0.05);
    }
  }

  // 原本的子彈攻擊保留作次要壓力
  if (Math.random() < 0.06) {
    const angle = Math.atan2(player.y - finalBoss.y, player.x - finalBoss.x) + (rand() - 0.5) * 0.5;
    const speed = 300 + rand() * 80;
    bullets.push({ x: finalBoss.x, y: finalBoss.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, a: angle, speed, turn: 2.4, r: 14, damage: 24 + Math.floor(player.level * 2.2), color: "#ff4cf0", life: 4.8 });
  }

  // 與玩家碰撞
  if (distance(finalBoss, player) < 110) {
    damagePlayer(20, finalBoss);
  }

  // 成功或失敗判定
  if (finalBoss.hp <= 0) {
    finalBoss.active = false;
    spawnDrops(finalBoss.x, finalBoss.y, true);
    burst(finalBoss.x, finalBoss.y, "#ffffff", 120, 720);
    showToast("最終魔王被擊敗！真結局觸發。請回報成果。");
    player.coins += 300;
    player.books += 6;
    bullets.length = 0;
  } else if (finalBoss.timer <= 0) {
    // 倒數結束：回到第一階段
    finalBoss.active = false;
    showToast("倒數結束：回到第一階段的魔王！");
    boss.defeated = false;
    boss.hp = boss.maxHp;
    boss.phase = 1;
    boss.active = true;
    bullets.length = 0;
  }
}



function updateBullets(dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.life -= dt;
    if (b.turn) {
      const target = Math.atan2(player.y - b.y, player.x - b.x);
      const diff = Math.atan2(Math.sin(target - b.a), Math.cos(target - b.a));
      b.a += clamp(diff, -b.turn * dt, b.turn * dt);
      b.vx = Math.cos(b.a) * b.speed;
      b.vy = Math.sin(b.a) * b.speed;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.friendly) {
      let hit = false;
      for (const e of enemies) {
        if (e.hp <= 0) continue;
        if (distance(b, e) < b.r + 18) {
          damageEnemy(e, b.damage);
          hit = true;
          break;
        }
      }
      if (!hit && boss.active && !boss.defeated && distance(b, boss) < b.r + 70) {
        damageBoss(b.damage);
        hit = true;
      }
      if (!hit && finalBoss.active && distance(b, finalBoss) < b.r + 90) {
        damageFinalBoss(b.damage);
        hit = true;
      }
      if (hit) {
        rings.push({ x: b.x, y: b.y, r: 16, max: 120, t: 0, life: 0.3, color: b.color });
        burst(b.x, b.y, b.color, 14, 180);
        bullets.splice(i, 1);
        continue;
      }
    } else if (distance(b, player) < b.r + 18) {
      damagePlayer(b.damage, b);
      rings.push({ x: b.x, y: b.y, r: 12, max: 110, t: 0, life: 0.35, color: b.color });
      burst(b.x, b.y, b.color, 12, 180);
      bullets.splice(i, 1);
      continue;
    }
    if (b.life <= 0) bullets.splice(i, 1);
  }
}

function updateDrops(dt) {
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    d.t += dt;
    if (distance(d, player) < 42) {
      if (d.type === "coin") player.coins += d.amount;
      if (d.type === "book") player.books += d.amount;
      if (d.type === "breath") player.breath += d.amount;
      burst(d.x, d.y, d.color, 10, 120);
      drops.splice(i, 1);
    }
  }
}

function updateEffects(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.pow(0.18, dt);
    p.vy *= Math.pow(0.18, dt);
    if (p.life <= 0) particles.splice(i, 1);
  }
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i];
    r.t += dt;
    if (r.t >= r.life) rings.splice(i, 1);
  }
}

function bossVolley() {
  const base = Math.atan2(player.y - boss.y, player.x - boss.x);
  const count = boss.phase === 3 ? 16 : boss.phase === 2 ? 11 : 7;
  const color = boss.phase === 3 ? "#ff69d2" : boss.phase === 2 ? "#b482ff" : "#72ffe2";
  rings.push({ x: boss.x, y: boss.y, r: 70, max: 280 + boss.phase * 70, t: 0, life: 0.7, color });
  for (let i = 0; i < count; i++) {
    const a = boss.phase === 1 ? base + (i - count / 2) * 0.16 : base + (i / count) * Math.PI * 2 + world.time;
    const speed = 245 + boss.phase * 42;
    bullets.push({ x: boss.x, y: boss.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, a, speed, turn: boss.phase === 3 ? 0.85 : boss.phase === 2 ? 0.22 : 0, r: 12 + boss.phase * 2, damage: 12 + boss.phase * 4, color, life: 3.2 });
  }
}

function summonAdds() {
  const count = boss.phase === 3 ? 4 : 2;
  for (let i = 0; i < count; i++) {
    const a = world.time + (i / count) * Math.PI * 2;
    enemies.push({ x: boss.x + Math.cos(a) * 250, y: boss.y + Math.sin(a) * 250, sx: boss.x, sy: boss.y, hp: 80 + boss.phase * 24, maxHp: 80 + boss.phase * 24, type: 2, cd: 0.3, hit: 0 });
  }
  rings.push({ x: boss.x, y: boss.y, r: 100, max: 360, t: 0, life: 0.7, color: "#ff9cfc" });
  showToast("風暴核心召喚裂隙守衛。");
}

function attack() {
  if (player.attackCd > 0) return;
  player.attackCd = 0.36;
  let hit = false;
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    const d = distance(e, player);
    const a = Math.atan2(e.y - player.y, e.x - player.x);
    const diff = Math.atan2(Math.sin(a - player.facing), Math.cos(a - player.facing));
    if (d < 130 && Math.abs(diff) < 0.9) {
      damageEnemy(e, 24 + player.level * 4);
      hit = true;
    }
  }
  if (boss.active && !boss.defeated && distance(boss, player) < 210) {
    const a = Math.atan2(boss.y - player.y, boss.x - player.x);
    const diff = Math.atan2(Math.sin(a - player.facing), Math.cos(a - player.facing));
    if (Math.abs(diff) < 0.95) {
      damageBoss(25 + player.level * 5);
      hit = true;
    }
  }
  // 攻擊最終魔王（若存在）
  if (finalBoss.active && distance(finalBoss, player) < 210) {
    const a2 = Math.atan2(finalBoss.y - player.y, finalBoss.x - player.x);
    const diff2 = Math.atan2(Math.sin(a2 - player.facing), Math.cos(a2 - player.facing));
    if (Math.abs(diff2) < 0.95) {
      damageFinalBoss(25 + player.level * 5);
      hit = true;
    }
  }
  windSlash(player.x, player.y, player.facing, hit);
}

function skill() {
  if (player.skillCd > 0 || player.stamina < 18) return;
  player.skillCd = 3.1;
  player.stamina -= 18;
  camera.shake = 18;
  rings.push({ x: player.x, y: player.y, r: 50, max: 330, t: 0, life: 0.75, color: "#69f7d6", sprite: "vortex" });
  burst(player.x, player.y, "#69f7d6", 58, 380);
  for (const e of enemies) if (e.hp > 0 && distance(e, player) < 310) damageEnemy(e, 40 + player.level * 6);
  if (boss.active && !boss.defeated && distance(boss, player) < 380) damageBoss(55 + player.level * 8);
  if (finalBoss.active && distance(finalBoss, player) < 380) damageFinalBoss(55 + player.level * 8);
}

function rangedAttack() {
  player.rangedCd = 0.4;
  const range = 5 * 120;
  const speed = 760;
  const angle = player.facing || 0;
  const vx = Math.cos(angle) * speed;
  const vy = Math.sin(angle) * speed;
  bullets.push({
    x: player.x + Math.cos(angle) * 34,
    y: player.y + Math.sin(angle) * 34,
    vx,
    vy,
    a: angle,
    speed,
    r: 12,
    damage: 22 + player.level * 3,
    color: "#72ffe2",
    life: range / speed,
    friendly: true,
  });
  camera.shake = Math.max(camera.shake, 8);
  rings.push({ x: player.x, y: player.y, r: 24, max: 220, t: 0, life: 0.36, color: "#72ffe2", sprite: "vortex" });
  burst(player.x, player.y, "#72ffe2", 16, 190);
  showToast("遠距離攻擊發射！");
}

function windSlash(x, y, angle, hit) {
  const color = hit ? "#fff1a6" : "#a7fff0";
  const cx = x + Math.cos(angle) * 72;
  const cy = y + Math.sin(angle) * 72;
  rings.push({ x: cx, y: cy, r: 18, max: 150, t: 0, life: 0.26, color, arc: angle, sprite: "slash", angle, hit });
  for (let i = 0; i < 10; i++) {
    const a = angle + (rand() - 0.5) * 0.85;
    const s = 160 + rand() * 180;
    particles.push({
      x: cx,
      y: cy,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      r: 2 + rand() * 3,
      color,
      life: 0.18 + rand() * 0.18,
      maxLife: 0.4,
    });
  }
}

function interact() {
  for (const npc of npcs) {
    if (distance(npc, player) < 100) {
      showToast(`${npc.name}：${npc.line}`);
      return;
    }
  }
  for (const tower of towers) {
    if (!tower.lit && distance(tower, player) < 120) {
      tower.lit = true;
      showToast(`${tower.name} 已點亮。`);
      return;
    }
  }
}

function damageBoss(amount) {
  boss.hp = clamp(boss.hp - amount, 0, boss.maxHp);
  boss.hit = 0.16;
  camera.shake = Math.max(camera.shake, 9);
  burst(boss.x, boss.y, boss.phase === 3 ? "#ff69d2" : "#b482ff", 18, 240);
  if (boss.hp <= 0) {
    boss.active = false;
    boss.defeated = true;
    bullets.length = 0;
    camera.shake = 45;
    spawnDrops(boss.x, boss.y, true);
    burst(boss.x, boss.y, "#ffffff", 90, 620);
    for (let i = 0; i < 5; i++) rings.push({ x: boss.x, y: boss.y, r: 40 + i * 25, max: 360 + i * 90, t: 0, life: 1 + i * 0.12, color: ["#ffffff", "#72ffe2", "#ffe875", "#ff69d2", "#b482ff"][i] });
    showToast("風暴核心崩解。");
      // 如果是第 3 階段，召喚最終魔王並啟動 60 秒倒數
      if (boss.phase === 3) {
        finalBoss.x = boss.x;
        finalBoss.y = boss.y - 120;
        finalBoss.maxHp = 520 + player.level * 60;
        finalBoss.hp = finalBoss.maxHp;
        finalBoss.timer = finalBoss.timeLimit = 55;
        finalBoss.attackCd = 0;
        finalBoss.active = true;
        finalBoss.spawned = true;
        finalBoss.hit = 0;
        showToast("最終魔王出現！55 秒內擊敗，開始混沌彈幕！");
        camera.shake = 30;
        rings.push({ x: finalBoss.x, y: finalBoss.y, r: 40, max: 520, t: 0, life: 1.6, color: "#ff69d2", sprite: "vortex" });
      } else {
        playBgm();
      }
  }
}

  function damageFinalBoss(amount) {
    if (!finalBoss.active) return;
    finalBoss.hp = clamp(finalBoss.hp - amount, 0, finalBoss.maxHp);
    finalBoss.hit = 0.16;
    camera.shake = Math.max(camera.shake, 14);
    burst(finalBoss.x, finalBoss.y, "#ff69d2", 20, 360);
    if (finalBoss.hp <= 0) {
      finalBoss.active = false;
      finalBoss.spawned = false;
      finalBoss.state = "idle";
      finalBoss.stateTimer = 0;
      finalBoss.attackCd = 0;
      finalBoss.timer = 0;
      finalBoss.hp = 0;
      finalBoss.maxHp = 0;
      finalBoss.hit = 0;
      spawnDrops(finalBoss.x, finalBoss.y, true);
      burst(finalBoss.x, finalBoss.y, "#ffffff", 140, 820);
      showToast("最終魔王被擊敗！真結局觸發。恭喜！");
      player.coins += 300;
      player.books += 6;
      bullets.length = 0;
      stopBossMusic();
      playBgm();
    }
  }
 

function damageEnemy(e, amount) {
  e.hp -= amount;
  e.hit = 0.2;
  burst(e.x, e.y, e.type === 2 ? "#ff9c66" : "#7ef7d9", 10, 140);
  if (e.hp <= 0) {
    player.hp = clamp(player.hp + 3, 0, 100);
    spawnDrops(e.x, e.y, false);
    burst(e.x, e.y, "#ffe28c", 24, 250);
  }
}

function spawnDrops(x, y, bossDrop) {
  const coinAmount = bossDrop ? 120 : 8 + Math.floor(rand() * 9);
  drops.push({ x: x + randOffset(), y: y + randOffset(), type: "coin", amount: coinAmount, color: "#ffd75d", t: 0 });
  if (bossDrop || rand() < 0.45) drops.push({ x: x + randOffset(), y: y + randOffset(), type: "book", amount: bossDrop ? 5 : 1, color: "#7fc1ff", t: 0 });
  if (bossDrop || rand() < 0.12) drops.push({ x: x + randOffset(), y: y + randOffset(), type: "breath", amount: bossDrop ? 3 : 1, color: "#72ffe2", t: 0 });
}

function randOffset() {
  return (rand() - 0.5) * 70;
}

function damagePlayer(amount, source) {
  if (player.invuln > 0) return;
  player.hp = clamp(player.hp - amount, 0, 100);
  player.invuln = 0.7;
  camera.shake = Math.max(camera.shake, 15);
  const a = Math.atan2(player.y - source.y, player.x - source.x);
  player.vx += Math.cos(a) * 190;
  player.vy += Math.sin(a) * 190;
  burst(player.x, player.y, "#ff7084", 14, 200);
  if (player.hp <= 0) {
    player.hp = 100;
    player.stamina = 100;
    player.x = 2480;
    player.y = 2230;
    showToast("你被送回起點。按 B 可重開 Boss 試煉。");
  }
}

function burst(x, y, color, count, power) {
  if (particles.length > 280) count = Math.min(count, 10);
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const s = power * (0.25 + rand() * 0.75);
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: 3 + rand() * 5, color, life: 0.35 + rand() * 0.6, maxLife: 1 });
  }
}

function updateUi() {
  ui.hp.style.width = `${player.hp}%`;
  ui.stamina.style.width = `${player.stamina}%`;
  ui.xp.style.width = `${Math.min(100, (player.level / player.maxLevel) * 100)}%`;
  ui.level.textContent = `Lv ${player.level}`;
  ui.coins.textContent = player.coins;
  ui.books.textContent = player.books;
  ui.breath.textContent = player.breath;
  const cost = levelCost();
  ui.levelReq.textContent = cost.breakthrough
    ? `突破：金幣 ${cost.coins} · 等級之書 ${cost.books} · 微風的氣息 ${cost.breath}`
    : `升等：金幣 ${cost.coins} · 等級之書 ${cost.books}`;
  const lit = towers.filter((t) => t.lit).length;
  if (boss.defeated) ui.quest.textContent = "風暴核心已擊敗";
  else if (lit < towers.length) ui.quest.textContent = `喚醒三座風塔 ${lit}/${towers.length}`;
  else ui.quest.textContent = `擊敗風暴核心 ${Math.ceil((boss.hp / boss.maxHp) * 100)}%`;
  const obj = objective();
  ui.prompt.textContent = guide
    ? `Q 指引中：${obj.name} ${Math.round(distance(obj, player))}m · H 遠攻 · L 瞬移 · U 升等`
    : "WASD 移動 · Shift 衝刺 · J 攻擊 · H 遠攻 · K 元素爆發 · L 瞬移 · E 互動 · Q 指引 · U 升等";
  ui.region.textContent = distance(player, boss) < 900 ? "星落湖環" : "晨曦海崖";
}

function render() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.setLineDash([]);
  ctx.fillStyle = boss.active && !boss.defeated ? "#647a5e" : "#8dbf72";
  ctx.fillRect(0, 0, innerWidth, innerHeight);

  ctx.save();
  ctx.translate(-Math.round(camera.x), -Math.round(camera.y));
  drawTerrain();
  drawGroundDetails();
  drawDrops();
  drawGuide();
  drawSceneEntities();
  drawEffects();
  ctx.restore();

  drawBossHud();
  drawFinalBossHud();
  drawMinimap();
}

function drawDrops() {
  for (const d of drops) {
    if (!visible(d, 80)) continue;
    const bob = Math.sin(world.time * 5 + d.x) * 5;
    ctx.save();
    ctx.translate(d.x, d.y + bob);
    ctx.globalCompositeOperation = "source-over";
    drawShadow(0, 12, 14, 5, 0.24);
    if (d.type === "coin" && imageReady(assets.money)) {
      ctx.rotate(Math.sin(world.time * 2 + d.x) * 0.14);
      drawAsset(assets.money, assetCrop.money.coin, -18, -26, 36, 36);
    } else if (spriteSheet.complete && d.type === "coin") {
      ctx.drawImage(spriteSheet, sprite.coinBag.x, sprite.coinBag.y, sprite.coinBag.w, sprite.coinBag.h, -22, -24, 44, 30);
    } else if (d.type === "book" && imageReady(assets.money)) {
      ctx.globalCompositeOperation = "lighter";
      drawAsset(assets.money, assetCrop.money.star, -20, -24, 40, 40);
      ctx.globalCompositeOperation = "source-over";
    } else if (spriteSheet.complete && d.type === "book") {
      ctx.drawImage(spriteSheet, sprite.chest.x, sprite.chest.y, sprite.chest.w, sprite.chest.h, -23, -23, 46, 29);
    } else if (spriteSheet.complete && d.type === "breath") {
      ctx.drawImage(spriteSheet, sprite.breathIcon.x, sprite.breathIcon.y, sprite.breathIcon.w, sprite.breathIcon.h, -20, -24, 40, 35);
    } else {
      ctx.fillStyle = d.color;
      ellipse(0, 0, 10, 10);
    }
    ctx.fillStyle = d.color;
    ellipse(16, -16, 5, 5);
    ctx.restore();
  }
}

function drawTerrain() {
  const tile = 140;
  const overlap = 10;
  const sx = Math.floor(camera.x / tile) * tile - tile;
  const sy = Math.floor(camera.y / tile) * tile - tile;
  const ex = camera.x + innerWidth + tile;
  const ey = camera.y + innerHeight + tile;
  const grassKeys = ["tile1"];
  for (let y = sy; y < ey; y += tile) {
    for (let x = sx; x < ex; x += tile) {
      const cx = x + tile / 2;
      const cy = y + tile / 2;
      const bossDist = distance({ x: cx, y: cy }, boss);
      ctx.fillStyle = groundColor(cx, cy);
      ctx.fillRect(x - overlap, y - overlap, tile + overlap * 2, tile + overlap * 2);
      if (bossDist < 540 && imageReady(assets.water)) {
        const waterCrop = ((x / tile + y / tile) & 1) ? assetCrop.water.ripple : assetCrop.water.tile;
        drawAsset(assets.water, waterCrop, x - overlap, y - overlap, tile + overlap * 2, tile + overlap * 2);
        ctx.fillStyle = "rgba(106,198,190,0.16)";
        ctx.fillRect(x - overlap, y - overlap, tile + overlap * 2, tile + overlap * 2);
      } else if (imageReady(assets.grass)) {
        const key = grassKeys[Math.abs(((x / tile) | 0) * 7 + ((y / tile) | 0) * 11) % grassKeys.length];
        drawAsset(assets.grass, assetCrop.grass[key], x - overlap, y - overlap, tile + overlap * 2, tile + overlap * 2);
        ctx.fillStyle = boss.active && bossDist < 760 ? "rgba(82,64,78,0.22)" : "rgba(122,170,91,0.12)";
        ctx.fillRect(x - overlap, y - overlap, tile + overlap * 2, tile + overlap * 2);
      }
    }
  }
  if (!boss.defeated) {
    ctx.save();
    ctx.strokeStyle = boss.active ? "rgba(255,105,210,0.32)" : "rgba(180,130,255,0.2)";
    ctx.lineWidth = 3;
    ctx.setLineDash([22, 22]);
    ctx.lineDashOffset = -world.time * 70;
    ctx.beginPath();
    ctx.ellipse(boss.x, boss.y, 420, 260, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function groundColor(x, y) {
  if (boss.active && distance({ x, y }, boss) < 760) return "#6e815f";
  if (distance({ x, y }, boss) < 520) return "#6fa68c";
  if (distance({ x, y }, { x: 4250, y: 980 }) < 800) return "#a86d4f";
  if (distance({ x, y }, { x: 920, y: 850 }) < 760) return "#69a866";
  return "#8fbd72";
}

function visible(o, pad = 120) {
  return o.x > camera.x - pad && o.x < camera.x + innerWidth + pad && o.y > camera.y - pad && o.y < camera.y + innerHeight + pad;
}

function drawGroundDetails() {
  for (const f of flowers) if (visible(f, 60)) drawFlower(f);
}

function drawSceneEntities() {
  const entities = [];
  for (const r of rocks) if (visible(r, 120)) entities.push({ y: r.y + r.r * 0.35, draw: () => drawRock(r) });
  for (const t of towers) if (visible(t, 260)) entities.push({ y: t.y + 44, draw: () => drawTower(t) });
  for (const npc of npcs) if (visible(npc, 150)) entities.push({ y: npc.y + 18, draw: () => drawNpc(npc) });
  for (const t of trees) if (visible(t, 170)) entities.push({ y: t.y + 18, draw: () => drawTree(t) });
  for (const e of enemies) if (e.hp > 0 && visible(e, 120)) entities.push({ y: e.y, draw: () => drawEnemy(e) });
  if (!boss.defeated && visible(boss, 300)) entities.push({ y: boss.y + 70, draw: drawBoss });
  if (finalBoss.active && visible(finalBoss, 300)) entities.push({ y: finalBoss.y + 70, draw: drawFinalBoss });
  entities.push({ y: player.y + 18, draw: drawPlayer });
  entities.sort((a, b) => a.y - b.y);
  for (const entity of entities) entity.draw();
  for (const b of bullets) if (visible(b, 80)) drawBullet(b);
}

function drawEffects() {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const ring of rings) {
    if (!visible(ring, ring.max + 40)) continue;
    const t = ring.t / ring.life;
    const r = lerp(ring.r, ring.max, 1 - Math.pow(1 - t, 2));
    ctx.globalAlpha = (1 - t) * 0.68;
    if (ring.sprite === "slash" && imageReady(assets.bossAttack)) {
      ctx.save();
      ctx.translate(ring.x, ring.y);
      ctx.rotate(ring.angle || 0);
      drawAsset(assets.bossAttack, ring.hit ? assetCrop.bossAttack.slash2 : assetCrop.bossAttack.slash1, -r * 0.86, -r * 0.34, r * 1.72, r * 0.68);
      ctx.restore();
      continue;
    }
    if (ring.sprite === "vortex" && imageReady(assets.bossAttack)) {
      ctx.save();
      ctx.translate(ring.x, ring.y);
      ctx.rotate(world.time * 1.8);
      drawAsset(assets.bossAttack, assetCrop.bossAttack.vortex, -r * 0.62, -r * 0.52, r * 1.24, r * 1.04);
      ctx.restore();
      ctx.globalAlpha = (1 - t) * 0.36;
    }
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = ring.max > 300 ? 3 : 5;
    ctx.beginPath();
    if (ring.arc !== undefined) ctx.arc(ring.x, ring.y, r, ring.arc - 0.9, ring.arc + 0.9);
    else ctx.ellipse(ring.x, ring.y, r, r * 0.46, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const p of particles) {
    if (!visible(p, 60)) continue;
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ellipse(p.x, p.y, p.r, p.r);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawGuide() {
  if (!guide) return;
  const obj = objective();
  const a = Math.atan2(obj.y - player.y, obj.x - player.x);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = "rgba(255,232,118,0.42)";
  ctx.lineWidth = 4;
  ctx.setLineDash([16, 24]);
  ctx.lineDashOffset = -world.time * 80;
  ctx.beginPath();
  ctx.moveTo(player.x, player.y);
  ctx.lineTo(obj.x, obj.y);
  ctx.stroke();
  ctx.setLineDash([]);
  for (let i = 1; i <= 10; i++) {
    const x = player.x + Math.cos(a) * (i * 90 + (world.time * 80) % 90);
    const y = player.y + Math.sin(a) * (i * 90 + (world.time * 80) % 90);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.fillStyle = "#ffe875";
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-11, -9);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-11, 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawPlayer() {
  drawShadow(player.x, player.y + 18, 36, 13, 0.32);
  ctx.save();
  ctx.translate(player.x, player.y + Math.sin(world.time * 8) * 2);
  const flip = Math.cos(player.facing) < 0 ? -1 : 1;
  ctx.scale(flip, 1);
  const frame = player.skillCd > 2.55 ? sprite.cast : player.attackCd > 0.12 ? sprite.slash : sprite.idle;
  const w = frame === sprite.idle ? 70 : frame === sprite.slash ? 95 : 96;
  const h = frame === sprite.idle ? 112 : frame === sprite.slash ? 82 : 86;
  if (player.invuln > 0 && Math.floor(world.time * 16) % 2 === 0) ctx.globalAlpha = 0.55;
  if (spriteSheet.complete) {
    ctx.drawImage(spriteSheet, frame.x, frame.y, frame.w, frame.h, -w / 2, -h + 24, w, h);
  } else {
    ctx.fillStyle = "#27354f";
    ellipse(0, 0, 18, 24);
    ctx.fillStyle = "#ffe2ad";
    ellipse(0, -22, 12, 12);
  }
  ctx.restore();
}

function drawBoss() {
  const color = boss.phase === 3 ? "#ff69d2" : boss.phase === 2 ? "#b482ff" : "#72ffe2";
  drawShadow(boss.x, boss.y + 72, 100, 28, 0.34);
  ctx.save();
  ctx.translate(boss.x, boss.y + Math.sin(world.time * 2) * 8);
  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.rotate(world.time * (i % 2 ? -1.2 : 1.4) + i);
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.ellipse(0, 0, 108 - i * 18, 38 + i * 8, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.globalCompositeOperation = "source-over";
  if (boss.hit > 0 && Math.floor(world.time * 18) % 2 === 0) ctx.globalAlpha = 0.72;
  const frame = boss.phase === 3 ? assetCrop.boss.pink : boss.phase === 2 ? assetCrop.boss.purple : assetCrop.boss.teal;
  if (!drawAsset(assets.boss, frame, -96, -126, 192, 206)) {
    const g = ctx.createRadialGradient(-18, -22, 2, 0, 0, 70);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.3, color);
    g.addColorStop(1, "#24142e");
    ctx.fillStyle = g;
    ellipse(0, 0, 64, 64);
    ctx.fillStyle = "#ffffff";
    ellipse(-18, -10, 9, 13);
    ellipse(18, -10, 9, 13);
  }
  ctx.restore();
}

function drawFinalBoss() {
  drawShadow(finalBoss.x, finalBoss.y + 82, 120, 36, 0.38);
  ctx.save();
  ctx.translate(finalBoss.x, finalBoss.y + Math.sin(world.time * 2) * 10);
  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = "#ff69d2";
  ctx.lineWidth = 5;
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.rotate(world.time * (i % 2 ? -1.4 : 1.6) + i * 0.9);
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.ellipse(0, 0, 128 - i * 20, 46 + i * 10, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.globalCompositeOperation = "source-over";
  if (finalBoss.hit > 0 && Math.floor(world.time * 18) % 2 === 0) ctx.globalAlpha = 0.72;
  const w = 200;
  const h = 200;
  const fbImage = (assets.finalBossProcessed && imageReady(assets.finalBossProcessed)) ? assets.finalBossProcessed : assets.finalBoss;
  if (finalBoss.state === "warning") {
    if (imageReady(assets.effect)) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.translate(finalBoss.x, finalBoss.y);
      ctx.rotate(finalBoss.targetAngle);
      if (finalBoss.warningType === "slash") {
        drawAsset(assets.effect, assetCrop.effect.blast2, 16, -112, 448, 224);
        drawAsset(assets.effect, assetCrop.effect.ring1, 64, -140, 520, 280);
      } else {
        drawAsset(assets.effect, assetCrop.effect.beam2, 0, -96, 880, 192);
        drawAsset(assets.effect, assetCrop.effect.beam1, 0, -96, 880, 192);
      }
      ctx.restore();
    } else {
      if (finalBoss.warningType === "slash") {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.translate(0, 0);
        ctx.rotate(finalBoss.targetAngle);
        ctx.globalAlpha = 0.72;
        ctx.fillStyle = "rgba(255, 40, 40, 0.72)";
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(260, -120);
        ctx.arc(0, 0, 260, -0.44, 0.44);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 155, 155, 0.8)";
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(260, -120);
        ctx.arc(0, 0, 260, -0.44, 0.44);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.translate(0, 0);
        ctx.rotate(finalBoss.targetAngle);
        const warningLength = 760;
        const warningWidth = 116;
        const gradient = ctx.createLinearGradient(0, -warningWidth / 2, warningLength, warningWidth / 2);
        gradient.addColorStop(0, "rgba(255, 110, 110, 0.95)");
        gradient.addColorStop(0.45, "rgba(255, 60, 60, 0.75)");
        gradient.addColorStop(1, "rgba(255, 30, 30, 0.18)");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, -warningWidth / 2, warningLength, warningWidth);
        ctx.strokeStyle = "rgba(255, 90, 90, 0.88)";
        ctx.lineWidth = 6;
        ctx.strokeRect(0, -warningWidth / 2, warningLength, warningWidth);
        ctx.restore();
      }
    }
  }
  if (finalBoss.state === "slash") {
    if (imageReady(assets.effect)) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.translate(finalBoss.x, finalBoss.y);
      ctx.rotate(finalBoss.targetAngle);
      drawAsset(assets.effect, assetCrop.effect.flare1, 8, -176, 512, 352);
      drawAsset(assets.effect, assetCrop.effect.blast3, 116, -122, 328, 244);
      ctx.restore();
    } else {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.rotate(finalBoss.targetAngle);
      ctx.globalAlpha = 0.74;
      ctx.fillStyle = "rgba(255, 90, 90, 0.78)";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(280, -135);
      ctx.arc(0, 0, 280, -0.48, 0.48);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 220, 220, 0.96)";
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(280, -135);
      ctx.arc(0, 0, 280, -0.48, 0.48);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
  }
  if (finalBoss.state === "beam") {
    if (imageReady(assets.effect)) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.translate(finalBoss.x, finalBoss.y);
      ctx.rotate(finalBoss.targetAngle);
      drawAsset(assets.effect, assetCrop.effect.beam1, 0, -104, 900, 208);
      drawAsset(assets.effect, assetCrop.effect.beam3, 0, -104, 900, 208);
      ctx.restore();
    } else {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.rotate(finalBoss.targetAngle);
      const beamLength = 860;
      const beamHalf = 62;
      const beamGrad = ctx.createLinearGradient(0, 0, beamLength, 0);
      beamGrad.addColorStop(0, "rgba(255, 190, 190, 0.9)");
      beamGrad.addColorStop(0.15, "rgba(255, 80, 80, 0.96)");
      beamGrad.addColorStop(0.35, "rgba(255, 40, 40, 0.88)");
      beamGrad.addColorStop(1, "rgba(255, 20, 20, 0.24)");
      ctx.fillStyle = beamGrad;
      ctx.fillRect(0, -beamHalf, beamLength, beamHalf * 2);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
      ctx.lineWidth = 6;
      ctx.strokeRect(0, -beamHalf, beamLength, beamHalf * 2);
      ctx.restore();
    }
  }
  if (fbImage && imageReady(fbImage)) {
    // 放大顯示 final boss 並加強特效光環
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = "rgba(255,154,255,0.35)";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.ellipse(0, -18, 128, 98, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.32;
    ctx.beginPath();
    ctx.ellipse(0, -18, 158, 118, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.drawImage(fbImage, -w / 2 * 1.7, -h * 1.25 + 18, w * 1.7, h * 1.7);
    ctx.save();
    ctx.rotate(world.time * 1.5);
    ctx.globalAlpha = 0.24;
    ctx.strokeStyle = "#ff9cff";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, -18, 100, 72, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else {
    const g = ctx.createRadialGradient(0, -24, 2, 0, 0, 100);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.3, "#ff69d2");
    g.addColorStop(1, "#2b0b2b");
    ctx.fillStyle = g;
    ellipse(0, 0, 80, 80);
  }
  ctx.restore();
}

function drawFinalBossHud() {
  if (!finalBoss.active) return;
  const w = Math.min(620, innerWidth - 48);
  const x = (innerWidth - w) / 2;
  const y = 52;
  ctx.fillStyle = "rgba(7,13,22,0.68)";
  rect(x, y, w, 44, 8);
  ctx.fillStyle = "#fff";
  ctx.font = "700 13px sans-serif";
  ctx.textAlign = "center";
  const sec = Math.max(0, Math.ceil(finalBoss.timer));
  ctx.fillText(`最終魔王  倒數 ${sec}s`, innerWidth / 2, y + 16);
  drawHealth(x + 18, y + 28, w - 36, 8, finalBoss.hp / Math.max(1, finalBoss.maxHp), "#ff69d2");
}



function drawEnemy(e) {
  drawShadow(e.x, e.y + 15, 25, 10, 0.3);
  const colors = [["#34465a", "#81f5d7"], ["#59355a", "#ef8cff"], ["#6f3d2f", "#ff9c66"]][e.type];
  ctx.save();
  ctx.translate(e.x, e.y);
  if (e.hit > 0 && Math.floor(world.time * 20) % 2 === 0) ctx.globalAlpha = 0.58;
  const frames = [assetCrop.slime.teal, assetCrop.slime.purple, assetCrop.slime.fire];
  const castFrames = [assetCrop.slime.tealSpin, assetCrop.slime.purpleCast, assetCrop.slime.fireCast];
  const frame = e.cd < 0.28 ? castFrames[e.type] : frames[e.type];
  if (!drawAsset(assets.slime, frame, -34, -50, 68, 63)) {
    ctx.fillStyle = e.hit > 0 ? "#ffffff" : colors[0];
    ellipse(0, 0, 22, 20);
    ctx.fillStyle = colors[1];
    ellipse(-8, -5, 5, 7);
    ellipse(8, -5, 5, 7);
  }
  drawHealth(-24, -34, 48, 5, e.hp / e.maxHp, "#ff687a");
  ctx.restore();
}

function drawTower(t) {
  if (!visible(t, 220)) return;
  drawShadow(t.x, t.y + 44, 70, 20, 0.3);
  ctx.save();
  ctx.translate(t.x, t.y);
  const towerStyle = Math.abs(Math.floor(t.x / 200) + Math.floor(t.y / 200)) % 3;
  const unlitFrames = [assetCrop.newTower.unlitFan, assetCrop.newTower.unlitOrb, assetCrop.newTower.unlitRoof];
  const litFrames = [assetCrop.newTower.litFan, assetCrop.newTower.litOrb, assetCrop.newTower.litRoof];
  const frame = t.lit ? litFrames[towerStyle] : unlitFrames[towerStyle];
  if (!drawAsset(assets.newTower, frame, -72, -194, 144, 238)) {
    ctx.fillStyle = "#566a73";
    rect(-24, -98, 48, 136, 7);
    ctx.fillStyle = "#dce9e5";
    rect(-16, -128, 32, 34, 5);
    ctx.fillStyle = t.lit ? "#72ffe2" : "#6f7f8a";
    ellipse(0, -138 + Math.sin(world.time * 3) * 4, 22, 22);
  }
  ctx.restore();
}

function drawNpc(npc) {
  if (!visible(npc, 120)) return;
  drawShadow(npc.x, npc.y + 18, 30, 10, 0.27);
  ctx.save();
  ctx.translate(npc.x, npc.y);
  const frame = npc.name.includes("鐵匠") ? assetCrop.npc.blacksmith : assetCrop.npc.girl;
  const w = npc.name.includes("鐵匠") ? 86 : 72;
  const h = npc.name.includes("鐵匠") ? 156 : 164;
  if (!drawAsset(assets.npc, frame, -w / 2, -h + 28, w, h)) {
    ctx.fillStyle = "#2e4268";
    ellipse(0, 0, 15, 22);
    ctx.fillStyle = "#ffe5b0";
    ellipse(0, -23, 11, 11);
    ctx.fillStyle = "#ffd372";
    ellipse(0, -48, 5, 5);
  }
  ctx.restore();
}

function drawTree(t) {
  drawShadow(t.x, t.y + 15, 23 * t.size, 8 * t.size, 0.22);
  ctx.save();
  ctx.translate(t.x, t.y);
  const sway = Math.sin(world.time * 1.5 + t.sway) * 3;
  const variants = [assetCrop.newTree.flowerBig, assetCrop.newTree.deepBig, assetCrop.newTree.blueBig, assetCrop.newTree.oldBig, assetCrop.newTree.roundBig, assetCrop.newTree.darkBig];
  const frame = t.size < 0.8
    ? (t.sway % 1 > 0.66 ? assetCrop.newTree.young : assetCrop.newTree.small)
    : variants[Math.abs(Math.floor(t.x / 130) + Math.floor(t.y / 170)) % variants.length];
  const w = (t.size < 0.8 ? 86 : 120) * t.size;
  const h = (t.size < 0.8 ? 102 : 134) * t.size;
  if (!drawAsset(assets.newTree, frame, -w / 2 + sway, -h + 26, w, h)) {
    ctx.fillStyle = "#795537";
    rect(-4 * t.size, -34 * t.size, 8 * t.size, 44 * t.size, 4);
    ctx.fillStyle = "#2f9f66";
    ellipse(sway, -58 * t.size, 28 * t.size, 32 * t.size);
    ctx.fillStyle = "#60bb79";
    ellipse(-16 * t.size, -45 * t.size, 16 * t.size, 18 * t.size);
    ellipse(16 * t.size, -46 * t.size, 17 * t.size, 18 * t.size);
    ctx.fillStyle = "rgba(255,255,255,0.17)";
    ellipse(-9 * t.size, -68 * t.size, 10 * t.size, 8 * t.size);
  }
  ctx.restore();
}

function drawRock(r) {
  ctx.save();
  ctx.translate(r.x, r.y);
  const selector = Math.abs(Math.floor(r.x / 90) + Math.floor(r.y / 110)) % 3;
  const frame = r.r > 22
    ? [assetCrop.rock.big, assetCrop.rock.flat, assetCrop.rock.tall][selector]
    : r.r > 14
      ? [assetCrop.rock.mid, assetCrop.rock.tall, assetCrop.rock.pebble][selector]
      : [assetCrop.rock.small, assetCrop.rock.pebble, assetCrop.rock.mid][selector];
  const w = r.r > 22 ? r.r * 5.4 : r.r > 14 ? r.r * 4.2 : r.r * 3.8;
  const h = w * (frame.h / frame.w);
  if (!drawAsset(assets.rock, frame, -w / 2, -h + 10, w, h)) {
    ctx.fillStyle = "rgba(70,82,78,0.62)";
    ellipse(0, 0, r.r, r.r * 0.55);
  }
  ctx.restore();
}

function drawFlower(f) {
  ctx.save();
  ctx.translate(f.x, f.y);
  const frame = f.c === "#ff69d2" ? assetCrop.flower.pink : f.c === "#72ffe2" ? assetCrop.flower.blue : assetCrop.flower.white;
  if (!drawAsset(assets.flower, frame, -10, -18, 20, 22)) {
    ctx.fillStyle = f.c;
    ellipse(0, 0, 5, 3);
  }
  ctx.restore();
}

function drawBullet(b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.a);
  ctx.globalCompositeOperation = "lighter";
  const frame = b.color === "#ff69d2" ? assetCrop.bossAttack.pinkOrb : b.color === "#b482ff" ? assetCrop.bossAttack.purpleOrb : assetCrop.bossAttack.tealOrb;
  if (!drawAsset(assets.bossAttack, frame, -b.r * 1.25, -b.r * 1.25, b.r * 2.5, b.r * 2.5)) {
    ctx.fillStyle = b.color;
    ellipse(0, 0, b.r, b.r);
  }
  ctx.globalAlpha = 0.34;
  drawAsset(assets.bossAttack, assetCrop.bossAttack.boltLong, -b.r * 4.2, -b.r * 0.58, b.r * 5.2, b.r * 1.16);
  ctx.restore();
}

function drawBossHud() {
  if (!boss.active || boss.defeated) return;
  const w = Math.min(620, innerWidth - 48);
  const x = (innerWidth - w) / 2;
  const y = 92;
  ctx.fillStyle = "rgba(7,13,22,0.68)";
  rect(x, y, w, 48, 8);
  ctx.fillStyle = "#f8fbff";
  ctx.font = "800 14px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`風暴核心  Phase ${boss.phase}`, innerWidth / 2, y + 17);
  drawHealth(x + 18, y + 27, w - 36, 9, boss.hp / boss.maxHp, "#ff69d2");
}

function drawMinimap() {
  const w = mapCanvas.width;
  const h = mapCanvas.height;
  mapCtx.clearRect(0, 0, w, h);
  mapCtx.fillStyle = "#294a40";
  mapCtx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 8) {
    for (let x = 0; x < w; x += 8) {
      mapCtx.fillStyle = groundColor((x / w) * world.w, (y / h) * world.h);
      mapCtx.fillRect(x, y, 8, 8);
    }
  }
  for (const t of towers) {
    mapCtx.fillStyle = t.lit ? "#72ffe2" : "#9fb5bf";
    ellipseMap((t.x / world.w) * w, (t.y / world.h) * h, 4, 4);
  }
  if (!boss.defeated) {
    mapCtx.fillStyle = boss.active ? "#ff69d2" : "#b482ff";
    ellipseMap((boss.x / world.w) * w, (boss.y / world.h) * h, 6, 6);
  }
  mapCtx.fillStyle = "#ffffff";
  ellipseMap((player.x / world.w) * w, (player.y / world.h) * h, 5, 5);
}

function drawShadow(x, y, w, h, a) {
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = "#092125";
  ellipse(x, y, w, h);
  ctx.restore();
}

function drawHealth(x, y, w, h, pct, color) {
  ctx.fillStyle = "rgba(0,0,0,0.42)";
  rect(x, y, w, h, h / 2);
  ctx.fillStyle = color;
  rect(x, y, Math.max(0, w * pct), h, h / 2);
}

function rect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
}

function ellipse(x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function ellipseMap(x, y, rx, ry) {
  mapCtx.beginPath();
  mapCtx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  mapCtx.fill();
}

function keydown(e) {
  const key = e.key.toLowerCase();
  const wasHeld = keys.has(key);
  keys.add(key);
  if ([" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) e.preventDefault();
  if (!world.started) return;
  if (key === "j") attack();
  if (key === "k") skill();
  if (key === "h" && !wasHeld && player.rangedCd <= 0) rangedAttack();
  if (key === "e") interact();
  if (key === "u") tryLevelUp();
  if (key === "q") {
    guide = !guide;
    showToast(guide ? `風向指引：${objective().name}` : "風向指引關閉。");
  }
  if (key === "l" && !wasHeld && player.teleportCd <= 0) {
    teleportPlayer();
  }
  if (key === "b") {
    towers.forEach((t) => (t.lit = true));
    player.x = boss.x - 280;
    player.y = boss.y + 260;
    player.hp = 100;
    player.stamina = 100;
    player.coins += 80;
    player.books += 4;
    guide = true;
    showToast("Boss 試煉開始。");
  }
}

function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.033);
  last = now;
  if (world.started) update(dt);
  render();
  requestAnimationFrame(loop);
}

window.addEventListener("resize", resize);
window.addEventListener("keydown", keydown);
window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener("mousedown", () => world.started && attack());
ui.startButton.addEventListener("click", startGame);
const skillActiveButton = document.querySelector(".skill.active");
if (skillActiveButton) skillActiveButton.addEventListener("click", attack);
const skillAnemoButton = document.querySelector(".skill.anemo");
if (skillAnemoButton) skillAnemoButton.addEventListener("click", skill);
const skillGuideButton = document.querySelector(".skill.guide");
if (skillGuideButton) skillGuideButton.addEventListener("click", () => {
  guide = !guide;
  showToast(guide ? `風向指引：${objective().name}` : "風向指引關閉。");
});

const mobileKeys = document.querySelectorAll(".mobile-key[data-key]");
const mobileActions = document.querySelectorAll(".mobile-action[data-action]");

if (ui.volume) {
  ui.volume.value = 16;
  ui.volume.addEventListener("input", (event) => {
    setBgmVolume(event.target.value);
  });
}

initBgm().catch(() => {});

function closeSettingsPanel() {
  ui.settingsPanel?.classList.remove("open");
}

function toggleSettingsPanel() {
  if (!ui.settingsPanel) return;
  ui.settingsPanel.classList.toggle("open");
}

if (ui.settingsGear) {
  ui.settingsGear.addEventListener("click", (event) => {
    event.stopPropagation();
    toggleSettingsPanel();
  });
}

if (ui.settingsClose) {
  ui.settingsClose.addEventListener("click", closeSettingsPanel);
}

document.addEventListener("click", (event) => {
  if (!ui.settingsPanel?.classList.contains("open")) return;
  const target = event.target;
  if (target instanceof Node && ui.settingsPanel.contains(target)) return;
  if (target === ui.settingsGear) return;
  closeSettingsPanel();
});

function setMobileKey(key, active, button) {
  if (active) {
    keys.add(key);
    button?.classList.add("active");
  } else {
    keys.delete(key);
    button?.classList.remove("active");
  }
}

function bindMobileDirection(button) {
  const key = button.dataset.key;
  if (!key) return;
  const activate = (event) => {
    event.preventDefault();
    setMobileKey(key, true, button);
  };
  const deactivate = (event) => {
    event.preventDefault();
    setMobileKey(key, false, button);
  };
  button.addEventListener("touchstart", activate, { passive: false });
  button.addEventListener("mousedown", activate);
  button.addEventListener("touchend", deactivate);
  button.addEventListener("touchcancel", deactivate);
  button.addEventListener("mouseup", deactivate);
  button.addEventListener("mouseleave", deactivate);
}

function bindMobileAction(button) {
  const action = button.dataset.action;
  if (!action) return;
  const trigger = (event) => {
    event.preventDefault();
    switch (action) {
      case "attack":
        attack();
        break;
      case "skill":
        skill();
        break;
      case "interact":
        interact();
        break;
      case "guide":
        guide = !guide;
        showToast(guide ? `風向指引：${objective().name}` : "風向指引關閉。");
        break;
      case "levelup":
        tryLevelUp();
        break;
    }
  };
  button.addEventListener("touchstart", trigger, { passive: false });
  button.addEventListener("mousedown", (event) => {
    event.preventDefault();
    trigger(event);
  });
}

mobileKeys.forEach(bindMobileDirection);
mobileActions.forEach(bindMobileAction);

resize();
spawnWorld();
updateCamera(1);
updateUi();
requestAnimationFrame(loop);
