<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <title>ОТРЯД: ШТУРМ</title>
  <script src="/sdk.js"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; -webkit-user-select: none; }
    body { background: #11131a; color: #fff; font-family: system-ui, -apple-system, sans-serif; overflow: hidden; touch-action: none; }
    canvas { display: block; width: 100vw; height: 100vh; }
    .hud { position: fixed; top: 14px; left: 16px; right: 16px; display: flex; justify-content: space-between; font-weight: 800; font-size: 18px; z-index: 5; pointer-events: none; }
    .badge { background: rgba(20, 24, 36, 0.85); padding: 8px 14px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.1); }
    .overlay { position: fixed; inset: 0; background: rgba(13, 15, 22, 0.92); display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 20px; z-index: 10; text-align: center; }
    .hidden { display: none !important; }
    h1 { font-size: 34px; font-weight: 900; letter-spacing: 1px; margin-bottom: 8px; }
    .sub { color: #9aa4b8; font-size: 15px; margin-bottom: 24px; }
    .upgrades { display: flex; gap: 12px; width: 100%; max-width: 380px; margin-bottom: 18px; }
    .card { flex: 1; background: #1c2230; border: 1px solid #2e374d; border-radius: 14px; padding: 14px 10px; cursor: pointer; }
    .card:active { transform: scale(0.97); }
    .card-title { font-size: 12px; color: #9aa4b8; font-weight: 700; margin-bottom: 6px; }
    .card-val { font-size: 20px; font-weight: 800; color: #4da6ff; margin-bottom: 10px; }
    .card-cost { display: inline-block; background: #f59e0b; color: #111; font-weight: 800; font-size: 14px; padding: 4px 12px; border-radius: 20px; }
    .btn { width: 100%; max-width: 380px; border: none; border-radius: 14px; padding: 16px; font-size: 18px; font-weight: 900; color: #fff; cursor: pointer; margin-bottom: 12px; }
    .btn:active { transform: scale(0.98); }
    .btn-ad { background: linear-gradient(180deg, #f59e0b, #d97706); }
    .btn-play { background: linear-gradient(180deg, #10b981, #059669); font-size: 20px; }
    .boss-bar { position: fixed; top: 58px; left: 50%; transform: translateX(-50%); width: 240px; background: #1e2433; border-radius: 10px; padding: 4px; border: 1px solid #ef4444; z-index: 5; }
    .boss-fill { height: 14px; background: #ef4444; border-radius: 6px; width: 100%; transition: width 0.1s; }
    .boss-txt { text-align: center; font-size: 12px; font-weight: 800; margin-top: 2px; }
  </style>
</head>
<body>
  <div class="hud">
    <div class="badge">УРОВЕНЬ <span id="ui-lvl">1</span></div>
    <div class="badge">🪙 <span id="ui-coins">0</span></div>
  </div>

  <div id="boss-hud" class="boss-bar hidden">
    <div id="boss-fill" class="boss-fill"></div>
    <div id="boss-txt" class="boss-txt">БОСС</div>
  </div>

  <canvas id="game"></canvas>

  <div id="start-screen" class="overlay">
    <h1>ОТРЯД: ШТУРМ</h1>
    <div class="sub">Стреляй, умножай отряд, круши боссов!</div>
    <div class="upgrades">
      <div class="card" id="upg-squad">
        <div class="card-title">👥 СТАРТ ОТРЯДА</div>
        <div class="card-val" id="val-squad">1 боец</div>
        <div class="card-cost" id="cost-squad">🪙 50</div>
      </div>
      <div class="card" id="upg-dmg">
        <div class="card-title">🔥 УРОН ПУШЕК</div>
        <div class="card-val" id="val-dmg">Ур. 1</div>
        <div class="card-cost" id="cost-dmg">🪙 50</div>
      </div>
    </div>
    <button class="btn btn-ad" id="btn-ad">🎬 +50% К ОТРЯДУ (РЕКЛАМА)</button>
    <button class="btn btn-play" id="btn-play">В БОЙ!</button>
  </div>

  <div id="end-screen" class="overlay hidden">
    <h1 id="end-title">ПОБЕДА!</h1>
    <div class="sub" id="end-reward">Награда: +85 🪙</div>
    <button class="btn btn-play" id="btn-next">ДАЛЬШЕ</button>
  </div>

  <script>
    // === YANDEX SDK ===
    let ysdk = null;
    if (typeof YaGames !== 'undefined') {
      YaGames.init().then(_sdk => {
        ysdk = _sdk;
        if (ysdk.features && ysdk.features.LoadingAPI) ysdk.features.LoadingAPI.ready();
      }).catch(() => {});
    }

    function showAd(cb) {
      if (ysdk && ysdk.adv) {
        ysdk.adv.showRewardedVideo({
          callbacks: { onRewarded: () => cb(), onError: () => cb() }
        });
      } else {
        cb();
      }
    }

    // === СОХРАНЕНИЯ ===
    const Save = {
      coins: Number(localStorage.getItem('st_coins')) || 0,
      level: Number(localStorage.getItem('st_level')) || 1,
      squadLvl: Number(localStorage.getItem('st_squad')) || 1,
      dmgLvl: Number(localStorage.getItem('st_dmg')) || 1,
      write() {
        localStorage.setItem('st_coins', this.coins);
        localStorage.setItem('st_level', this.level);
        localStorage.setItem('st_squad', this.squadLvl);
        localStorage.setItem('st_dmg', this.dmgLvl);
      }
    };

    // === ПЕРЕМЕННЫЕ ИГРЫ ===
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    let W, H;
    function resize() { W = canvas.width = window.innerWidth; H = canvas.height = window.innerHeight; }
    window.addEventListener('resize', resize);
    resize();

    let state = 'MENU';
    let adBoost = false;
    let squad = 1;
    let dmg = 10;
    let playerX = 0;
    let targetX = 0;
    let dist = 0;
    let levelLen = 1800;
    let bullets = [];
    let entities = [];
    let boss = null;
    let shootTimer = 0;

    function squadCost() { return Math.floor(50 * Math.pow(1.45, Save.squadLvl - 1)); }
    function dmgCost() { return Math.floor(50 * Math.pow(1.45, Save.dmgLvl - 1)); }

    function updateUI() {
      document.getElementById('ui-lvl').textContent = Save.level;
      document.getElementById('ui-coins').textContent = Save.coins;
      document.getElementById('val-squad').textContent = Save.squadLvl + ' боец';
      document.getElementById('cost-squad').textContent = '🪙 ' + squadCost();
      document.getElementById('val-dmg').textContent = 'Ур. ' + Save.dmgLvl;
      document.getElementById('cost-dmg').textContent = '🪙 ' + dmgCost();
      const adBtn = document.getElementById('btn-ad');
      adBtn.textContent = adBoost ? '✅ БОНУС +50% АКТИВЕН' : '🎬 +50% К ОТРЯДУ (РЕКЛАМА)';
    }

    // === УПРАВЛЕНИЕ ===
    let dragging = false;
    let lastTouchX = 0;
    window.addEventListener('pointerdown', e => { dragging = true; lastTouchX = e.clientX; });
    window.addEventListener('pointermove', e => {
      if (!dragging || state !== 'PLAY') return;
      const dx = (e.clientX - lastTouchX) / (W * 0.35);
      targetX = Math.max(-0.85, Math.min(0.85, targetX + dx));
      lastTouchX = e.clientX;
    });
    window.addEventListener('pointerup', () => dragging = false);

    // === СТАРТ УРОВНЯ ===
    function startLevel() {
      state = 'PLAY';
      dist = 0;
      playerX = 0;
      targetX = 0;
      bullets = [];
      entities = [];
      squad = adBoost ? Math.ceil(Save.squadLvl * 1.5) : Save.squadLvl;
      adBoost = false;
      dmg = 10 + (Save.dmgLvl - 1) * 6;
      const scale = Math.pow(1.3, Save.level - 1);

      for (let r = 1; r <= 6; r++) {
        const z = r * 260;
        const leftGood = Math.random() > 0.4;
        entities.push({
          type: 'GATE', z, x: -0.45, w: 0.42,
          op: leftGood ? (Math.random() > 0.6 ? 'x' : '+') : '-',
          val: leftGood ? (Math.random() > 0.6 ? 2 : Math.floor(3 + Save.level)) : Math.floor(2 + Save.level * 0.8),
          passed: false
        });
        entities.push({
          type: 'GATE', z, x: 0.45, w: 0.42,
          op: !leftGood ? '+' : '-',
          val: !leftGood ? Math.floor(3 + Save.level) : Math.floor(2 + Save.level * 0.8),
          passed: false
        });
        if (r % 2 === 0) {
          entities.push({
            type: 'ENEMY', z: z + 130, x: (Math.random() - 0.5) * 1.2,
            hp: Math.floor(40 * scale), maxHp: Math.floor(40 * scale), passed: false
          });
        }
      }

      const bossHp = Math.floor(220 * scale);
      boss = { z: levelLen, hp: bossHp, maxHp: bossHp };
      document.getElementById('boss-hud').classList.remove('hidden');
      updateBossHUD();
      updateUI();
    }

    function updateBossHUD() {
      if (!boss) return;
      const pct = Math.max(0, (boss.hp / boss.maxHp) * 100);
      document.getElementById('boss-fill').style.width = pct + '%';
      document.getElementById('boss-txt').textContent = 'БОСС: ' + Math.max(0, Math.ceil(boss.hp));
    }

    function finishLevel(win) {
      state = 'END';
      document.getElementById('boss-hud').classList.add('hidden');
      if (win) {
        const rew = Math.floor(85 * Math.pow(1.25, Save.level - 1));
        Save.coins += rew;
        Save.level++;
        Save.write();
        document.getElementById('end-title').textContent = 'БОСС ПОВЕРЖЕН!';
        document.getElementById('end-title').style.color = '#10b981';
        document.getElementById('end-reward').textContent = 'Награда: +' + rew + ' 🪙';
      } else {
        const cons = 20;
        Save.coins += cons;
        Save.write();
        document.getElementById('end-title').textContent = 'ОТРЯД РАЗБИТ';
        document.getElementById('end-title').style.color = '#ef4444';
        document.getElementById('end-reward').textContent = 'Утешительный приз: +' + cons + ' 🪙';
      }
      updateUI();
      document.getElementById('end-screen').classList.remove('hidden');
      if (ysdk && ysdk.adv) ysdk.adv.showFullscreenAdv();
    }

    // === ПРОЕКЦИЯ 3D -> 2D ===
    function proj(x, zRel) {
      const p = 320 / (zRel + 320);
      const screenX = W / 2 + x * (W * 0.42) * p;
      const screenY = H * 0.25 + (H * 0.62) * p;
      return { x: screenX, y: screenY, s: p };
    }

    // === ИГРОВОЙ ЦИКЛ ===
    let lastTime = performance.now();
    function loop(now) {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      ctx.fillStyle = '#131722';
      ctx.fillRect(0, 0, W, H);

      // Дорога
      ctx.fillStyle = '#1e2536';
      ctx.beginPath();
      ctx.moveTo(W * 0.35, H * 0.25);
      ctx.lineTo(W * 0.65, H * 0.25);
      ctx.lineTo(W * 0.96, H * 0.88);
      ctx.lineTo(W * 0.04, H * 0.88);
      ctx.fill();

      if (state === 'PLAY') {
        dist += 210 * dt;
        playerX += (targetX - playerX) * 12 * dt;

        // Стрельба
        shootTimer -= dt;
        if (shootTimer <= 0) {
          shootTimer = 0.22;
          const streams = Math.min(5, Math.ceil(squad / 4));
          for (let s = 0; s < streams; s++) {
            const off = (s - (streams - 1) / 2) * 0.08;
            bullets.push({ x: playerX + off, z: 0, dmg: dmg * (squad / streams) });
          }
        }

        // Обновление пуль
        for (let i = bullets.length - 1; i >= 0; i--) {
          const b = bullets[i];
          b.z += 950 * dt;
          let hit = false;

          for (const ent of entities) {
            if (!ent.passed && ent.type === 'ENEMY') {
              const dz = ent.z - dist;
              if (Math.abs(b.z - dz) < 35 && Math.abs(b.x - ent.x) < 0.25) {
                ent.hp -= b.dmg;
                hit = true;
                if (ent.hp <= 0) ent.passed = true;
                break;
              }
            }
          }

          if (!hit && boss) {
            const bdz = boss.z - dist;
            if (b.z >= bdz - 30) {
              boss.hp -= b.dmg;
              hit = true;
              updateBossHUD();
              if (boss.hp <= 0) { finishLevel(true); break; }
            }
          }

          if (hit || b.z > 1600) bullets.splice(i, 1);
        }

        // Объекты на дороге
        for (const ent of entities) {
          if (ent.passed) continue;
          const dz = ent.z - dist;
          if (dz <= 10) {
            ent.passed = true;
            if (ent.type === 'GATE' && Math.abs(playerX - ent.x) < ent.w) {
              if (ent.op === '+') squad += ent.val;
              if (ent.op === 'x') squad *= ent.val;
              if (ent.op === '-') squad -= ent.val;
              squad = Math.floor(squad);
              if (squad <= 0) { finishLevel(false); return; }
            } else if (ent.type === 'ENEMY' && Math.abs(playerX - ent.x) < 0.28) {
              squad -= Math.ceil(ent.hp / 15);
              if (squad <= 0) { finishLevel(false); return; }
            }
          }
        }

        if (boss && boss.z - dist <= 30) {
          finishLevel(false);
        }
      }

      // Отрисовка ворот и врагов
      for (const ent of entities) {
        if (ent.passed) continue;
        const dz = ent.z - dist;
        if (dz < 0 || dz > 1600) continue;
        const p = proj(ent.x, dz);
        if (ent.type === 'GATE') {
          const gw = W * 0.36 * p.s;
          const gh = 56 * p.s;
          ctx.fillStyle = ent.op === '-' ? 'rgba(239,68,68,0.75)' : 'rgba(59,130,246,0.75)';
          ctx.fillRect(p.x - gw / 2, p.y - gh, gw, gh);
          ctx.fillStyle = '#fff';
          ctx.font = `bold ${Math.max(12, Math.floor(20 * p.s))}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(ent.op + ent.val, p.x, p.y - gh * 0.35);
        } else if (ent.type === 'ENEMY') {
          const r = 24 * p.s;
          ctx.fillStyle = '#ef4444';
          ctx.beginPath(); ctx.arc(p.x, p.y - r, r, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fff';
          ctx.font = `bold ${Math.max(10, Math.floor(13 * p.s))}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(Math.ceil(ent.hp), p.x, p.y - r * 2.2);
        }
      }

      // Отрисовка босса
      if (boss && state === 'PLAY') {
        const bdz = boss.z - dist;
        if (bdz > 0 && bdz < 1700) {
          const bp = proj(0, bdz);
          const br = 54 * bp.s;
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(bp.x - br, bp.y - br * 2, br * 2, br * 2);
        }
      }

      // Отрисовка пуль
      ctx.fillStyle = '#facc15';
      for (const b of bullets) {
        const bp = proj(b.x, b.z);
        ctx.beginPath(); ctx.arc(bp.x, bp.y - 12 * bp.s, 4 * bp.s, 0, Math.PI * 2); ctx.fill();
      }

      // Отрисовка отряда игрока
      const pp = proj(playerX, 0);
      const showUnits = Math.min(25, Math.max(1, squad));
      for (let i = 0; i < showUnits; i++) {
        const ang = i * 2.4;
        const rad = Math.sqrt(i) * 7;
        const ux = pp.x + Math.cos(ang) * rad;
        const uy = pp.y - 12 + Math.sin(ang) * (rad * 0.5);
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath(); ctx.arc(ux, uy, 7, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(squad, pp.x, pp.y - 36);

      requestAnimationFrame(loop);
    }

    // === КНОПКИ ===
    document.getElementById('btn-play').onclick = () => {
      document.getElementById('start-screen').classList.add('hidden');
      startLevel();
    };
    document.getElementById('btn-next').onclick = () => {
      document.getElementById('end-screen').classList.add('hidden');
      document.getElementById('start-screen').classList.remove('hidden');
      updateUI();
    };
    document.getElementById('btn-ad').onclick = () => {
      if (adBoost) return;
      showAd(() => { adBoost = true; updateUI(); });
    };
    document.getElementById('upg-squad').onclick = () => {
      const c = squadCost();
      if (Save.coins >= c) { Save.coins -= c; Save.squadLvl++; Save.write(); updateUI(); }
    };
    document.getElementById('upg-dmg').onclick = () => {
      const c = dmgCost();
      if (Save.coins >= c) { Save.coins -= c; Save.dmgLvl++; Save.write(); updateUI(); }
    };

    updateUI();
    requestAnimationFrame(loop);
  </script>
</body>
</html>
