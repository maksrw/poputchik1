// === ИНИЦИАЛИЗАЦИЯ ЯНДЕКС SDK ===
let ysdk = null;
if (typeof YaGames !== 'undefined') {
  YaGames.init().then(_sdk => {
    ysdk = _sdk;
    if (ysdk.features && ysdk.features.LoadingAPI) {
      ysdk.features.LoadingAPI.ready();
    }
  }).catch(() => {});
}

function showRewardedAd(onReward) {
  if (ysdk && ysdk.adv) {
    ysdk.adv.showRewardedVideo({
      callbacks: {
        onRewarded: () => { onReward(); },
        onError: () => { onReward(); }
      }
    });
  } else {
    onReward();
  }
}

function showInterstitialAd() {
  if (ysdk && ysdk.adv) {
    ysdk.adv.showFullscreenAdv();
  }
}

// === ФОРМАТИРОВАНИЕ БОЛЬШИХ ЧИСЕЛ ===
function formatNum(n) {
  n = Math.floor(n);
  if (n < 1000) return n.toString();
  const units = ['K', 'M', 'B', 'T', 'Qa'];
  let u = -1;
  while (n >= 1000 && u < units.length - 1) {
    n /= 1000;
    u++;
  }
  return (n >= 100 ? Math.floor(n) : n.toFixed(1).replace(/\.0$/, '')) + units[u];
}

// === ЗВУКОВОЙ СИНТЕЗАТОР ===
const AudioSys = {
  ctx: null,
  muted: false,
  init() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  },
  playTone(freq, type, dur, vol = 0.08, slide = 0) {
    if (this.muted || !this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    if (slide !== 0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), this.ctx.currentTime + dur);
    }
    gain.gain.setValueAtTime(vol, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + dur);
  },
  shoot() { this.playTone(520 + Math.random()*120, 'triangle', 0.06, 0.04, -300); },
  gateGood() { this.playTone(580, 'sine', 0.18, 0.12, 400); },
  gateBad() { this.playTone(220, 'sawtooth', 0.22, 0.12, -120); },
  hit() { this.playTone(180 + Math.random()*60, 'square', 0.05, 0.04, -80); },
  boom() { this.playTone(110, 'sawtooth', 0.35, 0.16, -80); },
  win() {
    this.playTone(523, 'triangle', 0.15, 0.12);
    setTimeout(() => this.playTone(659, 'triangle', 0.15, 0.12), 120);
    setTimeout(() => this.playTone(784, 'triangle', 0.3, 0.14), 240);
  }
};

// === СОХРАНЕНИЕ ПРОГРЕССА ===
const Save = {
  level: 1,
  coins: 100,
  squadLvl: 1,
  dmgLvl: 1,
  load() {
    try {
      const data = JSON.parse(localStorage.getItem('crowd_runner_save'));
      if (data) Object.assign(this, data);
    } catch(e) {}
  },
  write() {
    try {
      localStorage.setItem('crowd_runner_save', JSON.stringify({
        level: this.level,
        coins: this.coins,
        squadLvl: this.squadLvl,
        dmgLvl: this.dmgLvl
      }));
    } catch(e) {}
  }
};
Save.load();

// === НАСТРОЙКИ ТЕМ И БОССОВ ===
const BIOMES = [
  { name: 'Пустыня', ground: '#e1b12c', road: '#353b48', line: '#f5f6fa', side: '#cd6133' },
  { name: 'Кибер-мост', ground: '#192a56', road: '#2f3640', line: '#00a8ff', side: '#8c7ae6' },
  { name: 'Лавовый каньон', ground: '#3d0c02', road: '#2d3436', line: '#ff7675', side: '#d63031' },
  { name: 'Ледяная база', ground: '#74b9ff', road: '#2c3e50', line: '#81ecec', side: '#0984e3' }
];

const BOSS_TYPES = [
  { name: 'ЖЕЛЕЗНЫЙ ГРОМИЛА', color: '#ff4757', armor: '#2f3542', eye: '#ffd32a', scale: 1.0 },
  { name: 'БОЕВОЙ МЕХ-Х9', color: '#ffa502', armor: '#1e272e', eye: '#00d2d3', scale: 1.1 },
  { name: 'ОГНЕННЫЙ ТИТАН', color: '#ff6348', armor: '#57180c', eye: '#fff200', scale: 1.18 },
  { name: 'КИБЕР-ДРЕДНОУТ', color: '#a55eea', armor: '#2c2c54', eye: '#ff3838', scale: 1.25 },
  { name: 'МЕГА-ОВЕРЛОРД', color: '#ff3f34', armor: '#0fbcf9', eye: '#ffffff', scale: 1.32 }
];

// === ИГРОВЫЕ ПЕРЕМЕННЫЕ ===
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
let W = 0, H = 0;

function resize() {
  const rect = canvas.parentElement.getBoundingClientRect();
  W = canvas.width = rect.width;
  H = canvas.height = rect.height;
}
window.addEventListener('resize', resize);
resize();

let state = 'MENU';
let adBoostActive = false;
let shakeTime = 0;
let roadOffset = 0;
let levelsPlayedSinceAd = 0;

let playerX = 0;
let targetX = 0;
let squadCount = 1;
let unitDamage = 10;
let scaleFactor = 1;

let bullets = new Array();
let entities = new Array();
let particles = new Array();
let floatingTexts = new Array();
let boss = null;
let distanceTraveled = 0;
let trackLength = 3400;
let shootTimer = 0;

function getSquadCost() { return Math.floor(50 * Math.pow(1.45, Save.squadLvl - 1)); }
function getDmgCost() { return Math.floor(50 * Math.pow(1.45, Save.dmgLvl - 1)); }

function updateMenuUI() {
  document.getElementById('lvl-num').textContent = Save.level;
  document.getElementById('coins-num').textContent = formatNum(Save.coins);

  const startUnits = Save.squadLvl;
  document.getElementById('squad-lvl-val').textContent = startUnits + ' ' + (startUnits === 1 ? 'боец' : startUnits < 5 ? 'бойца' : 'бойцов');
  document.getElementById('dmg-lvl-val').textContent = 'Ур. ' + Save.dmgLvl;

  const sCost = getSquadCost();
  const dCost = getDmgCost();
  document.getElementById('squad-cost').textContent = '🪙 ' + formatNum(sCost);
  document.getElementById('dmg-cost').textContent = '🪙 ' + formatNum(dCost);

  document.getElementById('upg-squad').classList.toggle('can-buy', Save.coins >= sCost);
  document.getElementById('upg-dmg').classList.toggle('can-buy', Save.coins >= dCost);

  const adBtn = document.getElementById('ad-boost-btn');
  if (adBoostActive) {
    adBtn.textContent = '✅ БОНУС +50% АКТИВЕН!';
    adBtn.style.opacity = '0.8';
  } else {
    adBtn.textContent = '🎬 +50% К ОТРЯДУ (РЕКЛАМА)';
    adBtn.style.opacity = '1';
  }
}

function startLevel() {
  AudioSys.init();
  state = 'PLAYING';
  distanceTraveled = 0;
  playerX = 0;
  targetX = 0;
  bullets = new Array();
  entities = new Array();
  particles = new Array();
  floatingTexts = new Array();

  scaleFactor = Math.pow(1.32, Save.level - 1);

  let baseSquad = Save.squadLvl;
  if (adBoostActive) {
    baseSquad = Math.ceil(baseSquad * 1.5);
    adBoostActive = false;
  }
  squadCount = baseSquad;
  unitDamage = Math.floor((12 + (Save.dmgLvl - 1) * 6) * scaleFactor);

  const multTier = Math.min(5, 2 + Math.floor((Save.level - 1) / 3));
  const addBase = Math.max(4, Math.floor(5 * Math.pow(1.22, Save.level - 1)));

  const rows = 6;
  for (let i = 1; i <= rows; i++) {
    const z = i * 480 + 200;

    if (i % 2 === 1) {
      const leftGood = Math.random() > 0.45;
      const rightGood = !leftGood || Math.random() > 0.6;

      entities.push(createGate(-0.5, z, leftGood, multTier, addBase));
      entities.push(createGate(0.5, z, rightGood, multTier, addBase));
    } else {
      const side = Math.random() > 0.5 ? 0.5 : -0.5;
      const crateHp = Math.floor(unitDamage * (squadCount + addBase) * 1.4);
      const rewardUnits = Math.max(3, Math.floor(addBase * 1.3));
      entities.push({
        type: 'CRATE',
        x: -side,
        z: z,
        width: 0.75,
        hp: crateHp,
        maxHp: crateHp,
        reward: rewardUnits,
        passed: false
      });

      const startNeg = -Math.max(2, Math.floor(addBase * 0.6));
      entities.push({
        type: 'GATE',
        x: side,
        z: z,
        width: 0.85,
        op: '+',
        val: startNeg,
        step: Math.max(1, Math.floor(addBase * 0.25)),
        shootable: true,
        passed: false
      });
    }
  }

  const bossTemplate = BOSS_TYPES.slice((Save.level - 1) % BOSS_TYPES.length).shift();
  const expectedSquad = (Save.squadLvl + addBase * 3) * (multTier * 0.85);
  const bossMaxHp = Math.floor(unitDamage * expectedSquad * 2.8);

  boss = {
    name: bossTemplate.name + (Save.level > 5 ? ` (УР.${Save.level})` : ''),
    color: bossTemplate.color,
    armor: bossTemplate.armor,
    eye: bossTemplate.eye,
    scale: bossTemplate.scale,
    z: trackLength,
    x: 0,
    hp: bossMaxHp,
    maxHp: bossMaxHp,
    hitFlash: 0
  };

  document.getElementById('start-screen').classList.add('hidden');
  document.getElementById('end-screen').classList.add('hidden');
  document.getElementById('boss-hud').style.display = 'flex';
  updateBossHUD();
}

function createGate(x, z, isGood, multTier, addBase) {
  if (isGood) {
    const isMult = Math.random() > 0.55;
    if (isMult) {
      const m = Math.random() > 0.5 ? multTier : Math.max(2, multTier - 1);
      return { type: 'GATE', x, z, width: 0.88, op: '×', val: m, step: 0, shootable: false, passed: false };
    } else {
      const v = addBase * (Math.floor(Math.random() * 2) + 1);
      return { type: 'GATE', x, z, width: 0.88, op: '+', val: v, step: 1, shootable: true, passed: false };
    }
  } else {
    const v = -Math.max(2, Math.floor(addBase * 0.8));
    return { type: 'GATE', x, z, width: 0.88, op: '+', val: v, step: Math.max(1, Math.floor(addBase * 0.3)), shootable: true, passed: false };
  }
}
