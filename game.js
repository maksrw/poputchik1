window.onerror = function(msg, url, line) {
  alert("Ошибка: " + msg + "\nСтрока: " + line);
};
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
// === УПРАВЛЕНИЕ ===
let isDragging = false;
let dragStartX = 0;
let playerStartX = 0;

function onPointerDown(clientX) {
  if (state !== 'PLAYING' && state !== 'BOSS_FIGHT') return;
  isDragging = true;
  dragStartX = clientX;
  playerStartX = targetX;
}
function onPointerMove(clientX) {
  if (!isDragging) return;
  const delta = (clientX - dragStartX) / (W * 0.38);
  targetX = Math.max(-0.82, Math.min(0.82, playerStartX + delta));
}
function onPointerUp() { isDragging = false; }

canvas.addEventListener('touchstart', e => {
  const t = e.touches.item(0);
  if (t) onPointerDown(t.clientX);
});
canvas.addEventListener('touchmove', e => {
  const t = e.touches.item(0);
  if (t) onPointerMove(t.clientX);
});
canvas.addEventListener('touchend', onPointerUp);

canvas.addEventListener('mousedown', e => onPointerDown(e.clientX));
window.addEventListener('mousemove', e => onPointerMove(e.clientX));
window.addEventListener('mouseup', onPointerUp);

// Кнопки UI
document.getElementById('sound-btn').addEventListener('click', () => {
  AudioSys.muted = !AudioSys.muted;
  document.getElementById('sound-btn').textContent = AudioSys.muted ? '🔇' : '🔊';
});

document.getElementById('upg-squad').addEventListener('click', () => {
  AudioSys.init();
  const cost = getSquadCost();
  if (Save.coins >= cost) {
    Save.coins -= cost;
    Save.squadLvl++;
    Save.write();
    AudioSys.gateGood();
    updateMenuUI();
  }
});

document.getElementById('upg-dmg').addEventListener('click', () => {
  AudioSys.init();
  const cost = getDmgCost();
  if (Save.coins >= cost) {
    Save.coins -= cost;
    Save.dmgLvl++;
    Save.write();
    AudioSys.gateGood();
    updateMenuUI();
  }
});

document.getElementById('ad-boost-btn').addEventListener('click', () => {
  AudioSys.init();
  if (!adBoostActive) {
    showRewardedAd(() => {
      adBoostActive = true;
      AudioSys.win();
      updateMenuUI();
    });
  }
});

document.getElementById('start-btn').addEventListener('click', startLevel);
document.getElementById('next-btn').addEventListener('click', () => {
  levelsPlayedSinceAd++;
  if (levelsPlayedSinceAd >= 2) {
    levelsPlayedSinceAd = 0;
    showInterstitialAd();
  }
  document.getElementById('end-screen').classList.add('hidden');
  document.getElementById('start-screen').classList.remove('hidden');
  updateMenuUI();
});

// === ПЕРСПЕКТИВА 2.5D ===
function project(worldX, distZ) {
  const horizonY = H * 0.24;
  const playerY = H * 0.84;
  const clampedZ = Math.max(-150, distZ);
  const depth = 420 / (420 + clampedZ);
  const sy = horizonY + (playerY - horizonY) * depth;

  const roadHalfBottom = W * 0.44;
  const roadHalfTop = W * 0.14;
  const currentHalfRoad = roadHalfTop + (roadHalfBottom - roadHalfTop) * depth;
  const sx = W * 0.5 + worldX * currentHalfRoad;

  return { x: sx, y: sy, scale: depth, roadHalf: currentHalfRoad };
}

function spawnFloatingText(text, x, y, color = '#fff', size = 18) {
  floatingTexts.push({ text, x, y, color, size, life: 1.0 });
}

function spawnParticles(x, y, color, count = 8) {
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 2 + Math.random() * 5;
    particles.push({
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 2,
      color,
      life: 1.0,
      size: 3 + Math.random() * 4
    });
  }
}

function updateBossHUD() {
  if (!boss) return;
  document.getElementById('boss-name').textContent = boss.name;
  const pct = Math.max(0, (boss.hp / boss.maxHp) * 100);
  document.getElementById('boss-bar-fill').style.width = pct + '%';
  document.getElementById('boss-hp-text').textContent = `${formatNum(Math.max(0, boss.hp))} / ${formatNum(boss.maxHp)}`;
}

// === ГЛАВНЫЙ ЦИКЛ ОБНОВЛЕНИЯ ===
let lastTime = performance.now();

function update(dt) {
  if (shakeTime > 0) shakeTime -= dt;
  if (state !== 'PLAYING' && state !== 'BOSS_FIGHT') return;

  playerX += (targetX - playerX) * Math.min(1, dt * 14);

  const speed = state === 'PLAYING' ? 460 : 140;
  distanceTraveled += speed * dt;
  roadOffset = (roadOffset + speed * dt) % 120;

  if (distanceTraveled >= trackLength - 320 && state === 'PLAYING') {
    state = 'BOSS_FIGHT';
    targetX = 0;
  }

  shootTimer -= dt;
  if (shootTimer <= 0) {
    shootTimer = 0.14;
    AudioSys.shoot();
    const visualBullets = Math.min(10, Math.max(1, Math.ceil(squadCount / 3)));
    const totalVolleyDamage = squadCount * unitDamage;
    const dmgPerBullet = totalVolleyDamage / visualBullets;

    const spread = Math.min(0.32, 0.05 + squadCount * 0.004);
    for (let i = 0; i < visualBullets; i++) {
      const offset = visualBullets === 1 ? 0 : ((i / (visualBullets - 1)) - 0.5) * spread * 2;
      bullets.push({
        x: playerX + offset,
        z: 20,
        dmg: dmgPerBullet,
        color: Save.dmgLvl >= 6 ? '#a55eea' : Save.dmgLvl >= 3 ? '#00d2d3' : '#ffd32a'
      });
    }
  }

  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets.slice(i, i + 1).pop();
    b.z += 1550 * dt;
    let hit = false;

    for (const ent of entities) {
      if (ent.passed) continue;
      const distZ = ent.z - distanceTraveled;
      if (Math.abs(b.z - distZ) < 55 && Math.abs(b.x - ent.x) < ent.width * 0.55) {
        if (ent.type === 'GATE' && ent.shootable && ent.op === '+') {
          ent.val += ent.step;
          const p = project(ent.x, distZ);
          spawnParticles(p.x, p.y - 30 * p.scale, '#00a8ff', 2);
          AudioSys.hit();
          hit = true;
          break;
        } else if (ent.type === 'CRATE') {
          ent.hp -= b.dmg;
          const p = project(ent.x, distZ);
          spawnParticles(p.x, p.y - 20 * p.scale, '#ffa502', 3);
          spawnFloatingText('-' + formatNum(b.dmg), p.x, p.y - 40 * p.scale, '#ffd32a', 14);
          AudioSys.hit();
          if (ent.hp <= 0) {
            ent.passed = true;
            squadCount += ent.reward;
            AudioSys.gateGood();
            spawnParticles(p.x, p.y - 20 * p.scale, '#2ed573', 14);
            spawnFloatingText('+' + formatNum(ent.reward) + ' БОЙЦОВ!', p.x, p.y - 50 * p.scale, '#2ed573', 20);
          }
          hit = true;
          break;
        }
      }
    }

    if (!hit && boss) {
      const bossDistZ = boss.z - distanceTraveled;
      if (b.z >= bossDistZ - 40 && Math.abs(b.x - boss.x) < 0.45) {
        boss.hp -= b.dmg;
        boss.hitFlash = 0.08;
        const p = project(boss.x + (Math.random() - 0.5)*0.3, bossDistZ);
        spawnParticles(p.x, p.y - 50 * p.scale, boss.color, 3);
        if (Math.random() > 0.55) {
          spawnFloatingText('-' + formatNum(b.dmg), p.x, p.y - 70 * p.scale, '#ff6b81', 16);
        }
        AudioSys.hit();
        updateBossHUD();
        hit = true;

        if (boss.hp <= 0) {
          finishLevel(true);
          return;
        }
      }
    }

    if (hit || b.z > 2200) {
      bullets.splice(i, 1);
    }
  }

  for (const ent of entities) {
    if (ent.passed) continue;
    const distZ = ent.z - distanceTraveled;
    if (distZ <= 15) {
      ent.passed = true;
      if (Math.abs(playerX - ent.x) < ent.width * 0.58) {
        const p = project(playerX, 0);
        if (ent.type === 'GATE') {
          const oldSquad = squadCount;
          if (ent.op === '+') squadCount += ent.val;
          if (ent.op === '×') squadCount *= ent.val;
          squadCount = Math.floor(squadCount);

          if (squadCount >= oldSquad) {
            AudioSys.gateGood();
            spawnParticles(p.x, p.y - 20, '#00a8ff', 14);
            spawnFloatingText(`${ent.op}${formatNum(ent.val)}`, p.x, p.y - 60, '#00d2d3', 24);
          } else {
            AudioSys.gateBad();
            shakeTime = 0.2;
            spawnParticles(p.x, p.y - 20, '#ff4757', 14);
            spawnFloatingText(`${ent.val}`, p.x, p.y - 60, '#ff4757', 24);
          }

          if (squadCount <= 0) {
            squadCount = 0;
            finishLevel(false);
            return;
          }
        } else if (ent.type === 'CRATE') {
          squadCount = Math.floor(squadCount * 0.6);
          AudioSys.gateBad();
          shakeTime = 0.25;
          spawnFloatingText('УДАР! -40%', p.x, p.y - 60, '#ff4757', 22);
          if (squadCount <= 0) {
            finishLevel(false);
            return;
          }
        }
      }
    }
  }

  if (boss) {
    if (boss.hitFlash > 0) boss.hitFlash -= dt;
    const bossDistZ = boss.z - distanceTraveled;
    if (bossDistZ <= 40) {
      finishLevel(false);
      return;
    }
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles.slice(i, i + 1).pop();
    pt.x += pt.vx;
    pt.y += pt.vy;
    pt.vy += 0.25;
    pt.life -= dt * 2.2;
    if (pt.life <= 0) particles.splice(i, 1);
  }
  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    const ft = floatingTexts.slice(i, i + 1).pop();
    ft.y -= 45 * dt;
    ft.life -= dt * 1.4;
    if (ft.life <= 0) floatingTexts.splice(i, 1);
  }
}

function finishLevel(isWin) {
  state = 'END';
  document.getElementById('boss-hud').style.display = 'none';
  const endTitle = document.getElementById('end-title');
  const endReward = document.getElementById('end-reward');

  if (isWin) {
    AudioSys.win();
    shakeTime = 0.35;
    const reward = Math.floor(85 * Math.pow(1.38, Save.level - 1));
    Save.coins += reward;
    Save.level++;
    Save.write();

    endTitle.textContent = 'БОСС ПОВЕРЖЕН!';
    endTitle.className = 'result-title win-text';
    endReward.textContent = `Награда: +${formatNum(reward)} 🪙`;
  } else {
    AudioSys.boom();
    shakeTime = 0.35;
    const consolation = Math.floor(20 * Math.pow(1.3, Save.level - 1));
    Save.coins += consolation;
    Save.write();

    endTitle.textContent = 'ОТРЯД РАЗБИТ!';
    endTitle.className = 'result-title lose-text';
    endReward.textContent = `Утешительный бонус: +${formatNum(consolation)} 🪙`;
  }

  document.getElementById('coins-num').textContent = formatNum(Save.coins);
  document.getElementById('end-screen').classList.remove('hidden');
}
  document.getElementById('end-screen').classList.remove('hidden');
}

// === ЗАПУСК И ОБРАБОТЧИКИ КНОПОК ===
window.addEventListener('DOMContentLoaded', () => {
  if (typeof updateMenuUI === 'function') updateMenuUI();

  // Кнопки "В БОЙ!" (в стартовом меню и на экране конца уровня)
  document.querySelectorAll('.btn-play').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.overlay').forEach(el => el.classList.add('hidden'));
      startLevel();
    });
  });

  // Кнопка "+50% К ОТРЯДУ (РЕКЛАМА)"
  const adBtn = document.querySelector('.btn-ad');
  if (adBtn) {
    adBtn.addEventListener('click', () => {
      if (adBoostActive) return;
      showRewardedAd(() => {
        adBoostActive = true;
        if (typeof updateMenuUI === 'function') updateMenuUI();
      });
    });
  }

  // Карточка улучшения "СТАРТ ОТРЯДА"
  const upgSquad = document.getElementById('upg-squad');
  if (upgSquad) {
    upgSquad.addEventListener('click', () => {
      const cost = Math.floor(50 * Math.pow(1.45, Save.squadLvl - 1));
      if (Save.coins >= cost) {
        Save.coins -= cost;
        Save.squadLvl++;
        Save.write();
        AudioSys.win();
        if (typeof updateMenuUI === 'function') updateMenuUI();
      }
    });
  }

  // Карточка улучшения "УРОН ПУШЕК"
  const upgDmg = document.getElementById('upg-dmg');
  if (upgDmg) {
    upgDmg.addEventListener('click', () => {
      const cost = Math.floor(50 * Math.pow(1.45, Save.dmgLvl - 1));
      if (Save.coins >= cost) {
        Save.coins -= cost;
        Save.dmgLvl++;
        Save.write();
        AudioSys.win();
        if (typeof updateMenuUI === 'function') updateMenuUI();
      }
    });
  }
});

// === ПРИВЯЗКА КНОПОК И ЗАПУСК ===
window.addEventListener('DOMContentLoaded', () => {
  // Кнопка "В БОЙ!" в главном меню
  const btnPlay = document.querySelector('#start-screen .btn-play') || document.querySelector('.btn-play');
  if (btnPlay) {
    btnPlay.addEventListener('click', () => {
      if (typeof startLevel === 'function') startLevel();
      else if (typeof initLevel === 'function') initLevel();
      else if (typeof startGame === 'function') startGame();
    });
  }

  // Кнопка продолжения на экране победы/поражения
  const btnNext = document.querySelector('#end-screen .btn-play');
  if (btnNext) {
    btnNext.addEventListener('click', () => {
      document.getElementById('end-screen').classList.add('hidden');
      if (typeof startLevel === 'function') startLevel();
      else if (typeof initLevel === 'function') initLevel();
      else if (typeof startGame === 'function') startGame();
    });
  }

  // Запуск главного игрового цикла
  if (typeof loop === 'function') requestAnimationFrame(loop);
  else if (typeof gameLoop === 'function') requestAnimationFrame(gameLoop);
  else if (typeof update === 'function') requestAnimationFrame(update);
});
