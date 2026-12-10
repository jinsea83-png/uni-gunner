/* =========================================================
   part 2 : 전투 캔버스 엔진
   ========================================================= */
const Battle = {
  cv: null, ctx: null, W: 390, H: 320, dpr: 1,
  t: 0, last: 0, raf: 0,
  mode: 'stage',           // stage | boss | challenge
  timer: 0, timerMax: 60,
  enemies: [], bullets: [], parts: [], nums: [], notes: [], casings: [],
  boss: null,
  bgScroll: 0, groundScroll: 0,
  shakeT: 0, shakeMag: 0,
  flashT: 0, flashColor: '#fff',
  sizeK: 1,
  spawned: 0, kills: 0, killsNeed: 6,
  bossDamage: 0, challengeKills: 0,
  cats: [],
  paused: false,
  onTimedEnd: null,
  hitStop: 0,
  _outCache: {},

  outlined(key, spr, col, th = 2.4) {
    if (!spr || !spr.width) return spr;
    const ck = key + '|' + col;
    if (this._outCache[ck]) return this._outCache[ck];
    const pad = Math.ceil(th * 2) + 2;
    const oc = document.createElement('canvas');
    oc.width = spr.width + pad * 2;
    oc.height = spr.height + pad * 2;
    const ox = oc.getContext('2d');
    // 실루엣 마스크 생성
    const sc = document.createElement('canvas');
    sc.width = spr.width; sc.height = spr.height;
    const sx = sc.getContext('2d');
    sx.drawImage(spr, 0, 0);
    sx.globalCompositeOperation = 'source-in';
    sx.fillStyle = col;
    sx.fillRect(0, 0, sc.width, sc.height);
    // 8방향 외곽선
    const dirs = [[-1,0],[1,0],[0,-1],[0,1],[-0.7,-0.7],[0.7,-0.7],[-0.7,0.7],[0.7,0.7]];
    for (const [dx, dy] of dirs) ox.drawImage(sc, pad + dx * th, pad + dy * th);
    // 원본 스프라이트 위에 합성
    ox.drawImage(spr, pad, pad);
    this._outCache[ck] = oc;
    return oc;
  },

  init(cv) {
    this.cv = cv;
    this.amb = Array.from({ length: 26 }, () => ({ x: Math.random(), y: Math.random(), r: rnd(0.6, 1.8), sp: rnd(0.01, 0.045), ph: rnd(0, 6.28) }));
    this.ctx = cv.getContext('2d', { alpha: false });
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.last = performance.now();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  },
  resize() {
    const r = this.cv.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.W = Math.max(240, r.width); this.H = Math.max(120, r.height);
    this.cv.width = Math.round(this.W * this.dpr);
    this.cv.height = Math.round(this.H * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.sizeK = clamp(this.H / 330, 0.62, 1.08);
    this.layoutCats();
  },
  layoutCats() {
    const H = this.H;
    this.catH = clamp(H * 0.32, 56, 104);
    this.catW = this.catH * 0.66;
    this.groundY = H - clamp(H * 0.10, 18, 34);
    this.catX0 = clamp(this.W * 0.09, 26, 44);
    this.lineX = this.catX0 + 26;
    this.cats = [0, 1, 2].map(i => ({
      i, x: this.catX0 + i * this.catW * 0.82, y: this.groundY + (i === 0 ? 2 : i === 1 ? -8 : -15),
      recoil: 0, flash: 0, bob: Math.random() * 6.28, burst: 0, cool: 0
    }));
  },

  /* ---------- 모드 제어 ---------- */
  start() { this.paused = false; },
  resetStage() {
    this.enemies.length = 0; this.bullets.length = 0; this.nums.length = 0;
    this.spawned = 0; this.kills = 0; this.killsNeed = 6 + Math.min(4, Math.floor(S.stage / 5));
    this.boss = null;
    if (S.stage % 5 === 0) { this.killsNeed = 1; }
    // HUD(진행 바·%)가 읽는 세이브 값과 동기화
    S.kills = 0; S.killsNeed = this.killsNeed;
    UI.bossHud(false);
    if (S.stage % 5 !== 0 && this.cats.length) { this.spawnTree(); this.spawnTree(); }
  },
  startTimed(mode, seconds, cb) {
    this.mode = mode; this.timer = seconds; this.timerMax = seconds;
    this.enemies.length = 0; this.bullets.length = 0; this.bossDamage = 0; this.challengeKills = 0; this.spawned = 0;
    this.challengeSpawnT = 0;
    this.boss = null; this.onTimedEnd = cb;
    if (mode === 'boss') {
      this.spawnBoss(true);
      UI.bossHud(true);
    } else {
      UI.bossHud(false);
    }
    $('#timerHud').classList.add('on');
    UI.syncTimer(seconds);
  },
  endTimed() {
    if (this.mode === 'stage') return;
    const m = this.mode, res = { mode: m, bossDamage: this.bossDamage, kills: this.challengeKills, bossMax: this.bossMaxHp || 1 };
    this.mode = 'stage'; this.timer = 0; this.boss = null;
    this.enemies.length = 0;
    $('#timerHud').classList.remove('on');
    UI.bossHud(false);
    this.resetStage();
    const cb = this.onTimedEnd; this.onTimedEnd = null;
    if (cb) cb(res);
  },

  /* ---------- 스폰 ---------- */
  /* 적 체력에 처치 시간 하한(1.9초)·상한(3.6초)을 둔다 — 무과금이 스탯 강화를 놓쳐도
     스테이지가 막히지 않고, 반대로 성장이 빨라도 템포가 무너지지 않는다. (game1.js 정책 상수) */
  stageHp() {
    const base = STAGE_HP_BASE * Math.pow(STAGE_HP_GROW, S.stage - 1);
    const dps = Math.max(1, squadDps());
    return safeNum(Math.min(Math.max(base, dps * HP_MIN_S), dps * HP_MAX_S));
  },
  stageGold() { return safeNum(STAGE_GOLD_BASE * Math.pow(STAGE_GOLD_GROW, S.stage - 1)); },

  spawnTree() {
    const boss = S.stage % 5 === 0 && this.spawned === 0;
    if (boss) return this.spawnBoss(false);
    const hp = this.stageHp() * rnd(0.85, 1.25);
    const type = Math.random() < 0.72 ? 'tree' : 'raider';
    const art = type === 'tree' ? 'barricade' : (Math.random() < 0.62 ? 'beast' : 'drone');
    const sc = art === 'barricade' ? rnd(1.02, 1.32) : rnd(0.9, 1.12);
    this.enemies.push(this.makeEnemy({
      type, art, x: this.W * 0.70 + rnd(0, this.W * 0.14), y: this.groundY + rnd(-3, 3),
      hp, speed: art === 'barricade' ? rnd(20, 32) : (art === 'drone' ? rnd(38, 54) : rnd(46, 64)),
      scale: sc, gold: this.stageGold(),
    }));
    this.spawned++;
  },
  makeEnemy(o) {
    const ea = ENEMY_ART[o.art] || ENEMY_ART.beast;
    const ew = ea.h * ea.wf * (o.scale || 1) * this.sizeK;
    return Object.assign({
      type: 'raider', hp: 100, maxHp: o.hp, wob: Math.random() * 6.28, hit: 0, dead: false,
      scale: 1, blocked: false, ph: Math.random() * 6.28,
      stopX: (this.cats[2] ? this.cats[2].x + 34 : this.W * 0.5) + ew * 0.5 - 6 + rnd(-16, 26),
    }, o, { maxHp: o.hp });
  },
  artOf(e) { return ENEMY_ART[e && e.art] || ENEMY_ART.beast; },
  artScale(e) { return this.sizeK * (e && e.scale ? e.scale : 1); },
  spawnBoss(fromTimed) {
    const lvl = Math.max(1, Math.floor(S.stage / 5));
    const dps = Math.max(1, squadDps());
    /* 스테이지 보스 : 일반 적의 14배(예전 26배) + DPS 44초 상한 → 5스테이지마다 오는 벽을 낮춘다
       1분 보스전   : 60초 안에 잡을 수 있도록 DPS 42초분(예전 55초분) */
    const maxHp = safeNum(fromTimed
      ? Math.max(2000 * Math.pow(1.6, S.stage - 1), dps * 42)
      : Math.min(this.stageHp() * BOSS_HP_MUL, dps * BOSS_HP_MAX_S));
    this.bossMaxHp = maxHp;
    this.spawned++;
    this.boss = {
      x: this.W - 108, y: this.groundY + 6, hp: maxHp, maxHp,
      gold: this.stageGold() * 30,
      hit: 0, dead: false, wob: 0, s: 1, fromTimed: !!fromTimed, lvl,
      attackT: 3.5
    };
    if (fromTimed) this.spawned = 1;
    this.shake(4, 0.3);   // 보스 등장만 짧게
    UI.syncBoss(this.boss);
  },

  /* ---------- 전투 ---------- */
  get stopX() { return (this.cats[2] ? this.cats[2].x : this.W * 0.5) + 52; },
  aimY(e) {
    if (!e) return this.groundY - 40;
    if (e === this.boss) return e.y - (e.hit ? 60 : 70);
    const a = this.artOf(e), k = this.artScale(e);
    return e.y + a.oy * k - a.cy * k;
  },
  nearestTarget(fromX) {
    let best = null, bd = 1e9;
    for (const e of this.enemies) {
      if (e.dead || e.x < fromX - 10) continue;
      const d = e.x - fromX;
      if (d < bd) { bd = d; best = e; }
    }
    if (this.boss && !this.boss.dead && this.boss.x > fromX - 10) {
      const d = this.boss.x - fromX;
      if (d < bd) { best = this.boss; bd = d; }
    }
    return best;
  },

  fireCat(cat, gun, dt) {
    const f = FAMS[gun.fam], gr = GRADES[gun.grade];
    /* 연사 상한(초당 120발) — 프레임당 1발만 쏘면 60발/초가 실제 상한이 되어
       명목 DPS로 잡은 적 체력(1.9초분)을 실제로 깎지 못해 스테이지가 영구히 막혔다.
       상한을 넘는 연사는 1발 피해 배율로 전환해 성장이 버려지지 않게 한다. */
    const fr = gunFireRate(gun);
    const interval = 1 / fr.rate;
    cat.cool -= dt;
    if (cat.cool > 0) return;
    cat.recoil = 1; cat.flash = 0.09;
    // 이번 프레임 첫 발 + 밀린 만큼 최대 SHOT_MAX_PER_FRAME발까지
    this.shootOnce(cat, gun, f, gr, fr.overMul);
    cat.cool += interval;
    let fired = 1;
    while (cat.cool < 0 && fired < SHOT_MAX_PER_FRAME) {
      this.shootOnce(cat, gun, f, gr, fr.overMul);
      cat.cool += interval;
      fired++;
    }
    if (cat.cool < -interval * SHOT_MAX_PER_FRAME) cat.cool = 0;
  },

  /* 탄환 1회 발사 — 연사 상한 초과분(overMul)을 1발 피해에 곱해 넣는다 */
  shootOnce(cat, gun, f, gr, overMul) {
    const target = this.nearestTarget(cat.x);
    const mx = cat.x + this.catW * 0.44, my = cat.y - this.catH * 0.60 + Math.sin(this.t * 2 + cat.bob) * 2;
    SFX.shot(gr.fx, gun.fam);
    const baseDmg = catDamage(gun) * (overMul || 1);
    const critInfo = treatStats();
    const n = f.hitscan ? 1 : f.pellets;
    for (let p = 0; p < n; p++) {
      const isCrit = Math.random() < critInfo.crit;
      let dmg = baseDmg * (isCrit ? 2 * critInfo.critDmg : 1);
      if (this.mode === 'boss') dmg *= 1 + petBonusSum('boss');
      let tx = target ? target.x : mx + 200;
      let ty = target ? this.aimY(target) : my;
      let ang = Math.atan2(ty - my, tx - mx) + rnd(-f.spread, f.spread);
      const sp = f.speed || 1400;
      this.bullets.push({
        x: mx, y: my, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        dmg, crit: isCrit, fam: gun.fam, grade: gun.grade, color: f.color,
        pierce: f.pierce || 0, aoe: f.aoe || 0, life: 1.25, hits: [],
        size: 1.6 + Math.min(gr.fx, 8) * 0.75, startX: mx
      });
      if (f.hitscan) {
        this.bullets[this.bullets.length - 1].hitscan = true;
        this.bullets[this.bullets.length - 1].life = 0.34;
      }
    }
    // 탄피
    if (gr.fx >= 1) this.casings.push({ x: mx - 6, y: my + 2, vx: -rnd(30, 70), vy: -rnd(40, 90), life: 0.7 });
    /* 사격 1발마다 화면을 흔들면 고등급·고연사에서 눈이 아프다.
       사격은 흔들림 없이 총구 화염·충격 링·플래시로만 타격감을 낸다. */
    if (gr.fx >= 4) { this.parts.push({ type: 'ring', x: mx, y: my, r: 4, max: 34, life: 0.28, color: f.color }); }
    // X 이후 등급은 한 단계씩 더 화려하게
    if (gr.fx >= 10) { this.parts.push({ type: 'ring', x: mx, y: my, r: 5, max: 54, life: 0.34, color: gr.color }); }
    if (gr.fx >= 16) { this.parts.push({ type: 'ring', x: mx, y: my, r: 7, max: Math.min(64 + gr.fx, 92), life: 0.4, color: '#ffffff' }); }
    if (gr.fx >= 21) { this.flash(gr.color, 0.06); }
  },

  addDmg(e, dmg, crit, color) {
    e._acc = (e._acc || 0) + dmg;
    if (crit) e._accCrit = true;
    if (!e._accColor) e._accColor = color;
    if (e._accT === undefined) e._accT = this.t - 0.2;
  },
  flushAcc(e) {
    if (!e._acc) return;
    const x = e.x + rnd(-9, 9);
    const y = e.y - (e === this.boss ? 100 : (this.artOf(e).hp - 26) * this.artScale(e)) + rnd(-7, 7);
    this.spawnNum(x, y, e._acc, e._accCrit, e._accColor);
    e._acc = 0; e._accCrit = false; e._accT = this.t; e._accColor = null;
  },
  hitEnemy(e, b, dmgOverride) {
    const dmg = dmgOverride != null ? dmgOverride : b.dmg;
    e.hp -= dmg; e.hit = 0.12;
    if (e === this.boss) this.bossDamage += dmg;
    this.addDmg(e, dmg, b.crit, b.color);
    // 파편
    const gc = Math.min(b.grade, 12);
    const cnt = 1 + (b.grade >= 3 ? 3 : 0) + (b.grade >= 5 ? 3 : 0)
      + (b.grade >= 10 ? 2 : 0) + (b.grade >= 16 ? 2 : 0) + (b.grade >= 22 ? 2 : 0);
    for (let i = 0; i < cnt; i++) {
      this.parts.push({
        type: 'spark', x: e.x + rnd(-6, 6), y: e.y + rnd(-14, 6),
        vx: rnd(-90, 40), vy: rnd(-120, 20), life: rnd(0.2, 0.45), max: 0.45,
        color: b.crit ? '#ffd166' : b.color, size: rnd(1, 2.4 + gc * 0.3)
      });
    }
    if (b.grade >= 2) SFX.hit();
    if (e.hp <= 0) this.killEnemy(e, b);
    else if (e === this.boss) UI.syncBoss(e);
  },

  killEnemy(e, b) {
    if (e.dead) return;
    this.flushAcc(e);
    e.dead = true;
    const goldN = (e === this.boss) ? e.gold : (e.gold || this.stageGold());
    const add = safeNum(goldN * (goldValue() / 100));
    S.gold = clampGold(S.gold + add);
    S.stats_total.goldEarned = clampGold(S.stats_total.goldEarned + add);
    this.notes.push({ x: e.x, y: e.y - 20, t: 0, dur: 0.65, text: '+' + fmt(add) });
    if (Math.random() < 0.4) SFX.coin();
    // 폭발
    const big = e === this.boss;
    for (let i = 0; i < (big ? 40 : 10 + (b ? Math.min(b.grade, 10) * 3 : 0)); i++) {
      this.parts.push({
        type: 'spark', x: e.x + rnd(-12, 12), y: e.y - rnd(0, 40),
        vx: rnd(-160, 80), vy: rnd(-220, -20), life: rnd(0.3, 0.8), max: 0.8,
        color: pick(['#ffb02e', '#ff8a3d', '#ffd166', '#fff']), size: rnd(1.4, 3.6)
      });
    }
    this.parts.push({ type: 'ring', x: e.x, y: e.y - 20, r: 6, max: big ? 150 : 56, life: big ? 0.55 : 0.32, color: big ? '#ff6b4a' : '#ffd166' });
    /* 일반 적 처치는 흔들림 없음 · 보스 처치만 짧고 절제된 흔들림 */
    if (big) this.shake(5, 0.26);
    if (e === this.boss) {
      this.boss = null; UI.bossHud(false);
      S.stats_total.bosses++; Missions.add('boss', 1);
      toast(t('보스 처치! ') + (this.mode === 'boss' ? t('화력 집계 중...') : t('다음 구역 개방')));
    }
    if (this.mode === 'challenge') { this.challengeKills++; Missions.add('kill', 1); S.stats_total.kills++; return; }
    S.stats_total.kills++; Missions.add('kill', 1);
    if (this.mode === 'stage') {
      this.kills++;
      S.kills = this.kills; S.killsNeed = this.killsNeed;
      this.updateStageProgress();
    }
  },

  updateStageProgress() {
    if (this.kills >= this.killsNeed) {
      this.stageClear();
    } else {
      UI.syncStage();
    }
  },
  stageClear() {
    S.stage++; S.bestStage = Math.max(S.bestStage, S.stage);
    S.kills = 0;
    Missions.add('stage', 1);
    this.flash('#ffd166', 0.22);
    this.parts.push({ type: 'ring', x: this.W * 0.5, y: this.H * 0.5, r: 10, max: Math.max(this.W, this.H), life: 0.6, color: '#ffd166' });
    toast('SECTOR CLEAR · STAGE ' + S.stage + '-' + (1 + (S.stage % 4)));
    this.resetStage();
    UI.syncStage();
    UI.syncStats();
    UI.syncCats();
    if (S.stage % 5 === 0) setTimeout(() => toast(t('⚠ 보스 구역 진입')), 900);
  },

  /* ---------- 루프 ---------- */
  loop(now) {
    const dtRaw = (now - this.last) / 1000;
    this.last = now;
    const dt = clamp(dtRaw, 0, 0.05);
    try { this.update(dt); this.draw(); } catch (err) { console.error(err); }
    this.raf = requestAnimationFrame(this.loop);
  },

  update(dt) {
    this.t += dt;
    if (this.paused) return;
    this.bgScroll += dt * (this.mode === 'stage' ? 16 : 22);
    this.groundScroll += dt * 60;

    // 타이머 모드
    if (this.mode !== 'stage') {
      this.timer -= dt;
      UI.syncTimer(Math.max(0, this.timer));
      if (this.timer <= 0) { this.endTimed(); return; }
      if (this.mode === 'challenge') {
        this.challengeSpawnT = (this.challengeSpawnT || 0) - dt;
        if (this.challengeSpawnT <= 0 && this.enemies.length < 4) {
          this.challengeSpawnT = 0.42;
          const hp = this.stageHp() * 0.65;
          const art = Math.random() < 0.5 ? 'barricade' : (Math.random() < 0.6 ? 'beast' : 'drone');
          this.enemies.push(this.makeEnemy({ type: art === 'barricade' ? 'tree' : 'raider', art, x: this.W * 0.92, y: this.groundY + rnd(-3, 3), hp, speed: rnd(26, 44), scale: rnd(0.78, 0.95), gold: this.stageGold() * 0.7 }));
        }
      }
    } else {
      // 일반 스테이지 스폰
      this.spawnT = (this.spawnT || 0.25) - dt;
      const alive = this.enemies.filter(e => !e.dead).length + (this.boss ? 1 : 0);
      const remain = this.killsNeed - this.spawned;
      if (this.spawnT <= 0 && alive < 4 && remain > 0) {
        this.spawnT = Math.max(0.4, 0.85 - S.stage * 0.008);
        this.spawnTree();
      }
    }

    // 아군 사격
    for (let i = 0; i < S.slotsUnlocked; i++) {
      const g = findGun(S.squad[i]);
      if (!g) continue;
      this.fireCat(this.cats[i], g, dt);
    }
    this.cats.forEach(c => { c.recoil = Math.max(0, c.recoil - dt * 6); c.flash = Math.max(0, c.flash - dt * 6); });

    // 적 이동
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.hit = Math.max(0, e.hit - dt);
      e.wob += dt * 2;
      if (e.x > (e.stopX || this.stopX)) e.x -= e.speed * dt;
      else e.blocked = true;
      if (e._acc && this.t - (e._accT || 0) > 0.16) this.flushAcc(e);
    }
    this.enemies = this.enemies.filter(e => !e.dead);
    // 보스
    if (this.boss && !this.boss.dead) {
      this.boss.hit = Math.max(0, this.boss.hit - dt);
      this.boss.wob += dt;
      this.boss.attackT -= dt;
      if (this.boss.attackT <= 0) {
        this.boss.attackT = rnd(3, 4.6);
        this.shake(3, 0.16);
        this.parts.push({ type: 'ring', x: this.boss.x - 40, y: this.groundY, r: 8, max: 90, life: 0.4, color: '#ff6b4a' });
        if (this.mode === 'boss') { // 미니언 소환
          const hp = this.stageHp() * 0.5;
          const art = Math.random() < 0.5 ? 'beast' : 'drone';
          this.enemies.push(this.makeEnemy({ type: 'raider', art, x: this.W - 20, y: this.groundY + rnd(-2, 4), hp, speed: 40, scale: 0.7, gold: this.stageGold() * 0.4 }));
        }
      }
      if (this.boss._acc && this.t - (this.boss._accT || 0) > 0.16) this.flushAcc(this.boss);
      UI.syncBoss(this.boss);
    }

    // 탄환
    for (const b of this.bullets) {
      if (b.hitscan) { b.life -= dt; continue; }
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.fam === 'launcher') { b.vy += 60 * dt; }
      // 충돌
      const targets = this.enemies.concat(this.boss ? [this.boss] : []);
      for (const e of targets) {
        if (e.dead || b.hits.includes(e)) continue;
        const a = e === this.boss ? null : this.artOf(e);
        const k = e === this.boss ? 1 : this.artScale(e);
        const ey = e === this.boss ? e.y - 60 : e.y + a.oy * k - a.cy * k;
        const rr = (e === this.boss ? 62 : a.r) * k;
        const dx = b.x - e.x, dy = b.y - ey;
        if (dx * dx + dy * dy < rr * rr) {
          b.hits.push(e);
          this.hitEnemy(e, b);
          if (b.aoe) {
            this.parts.push({ type: 'ring', x: b.x, y: b.y, r: 6, max: b.aoe, life: 0.3, color: '#ffb02e' });
            for (const o of targets) {
              if (o === e || o.dead) continue;
              const d2 = (o.x - b.x) ** 2 + (o.y - b.y) ** 2;
              if (d2 < b.aoe * b.aoe * 1.6) this.hitEnemy(o, b, b.dmg * 0.55);
            }
            b.life = 0; break;
          }
          if (b.pierce > 0) { b.pierce--; } else { b.life = 0; break; }
        }
      }
      if (b.x > this.W + 30 || b.x < -20 || b.y > this.groundY + 6) b.life = 0;
    }
    this.bullets = this.bullets.filter(b => b.life > 0);

    // 파티클
    for (const p of this.parts) {
      p.life -= dt;
      if (p.type === 'spark') { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; }
      else if (p.type === 'ring') { p.r += (p.max - p.r) * dt * 7; }
    }
    this.parts = this.parts.filter(p => p.life > 0);
    if (this.parts.length > 300) this.parts.splice(0, this.parts.length - 300);

    for (const n of this.nums) { n.life -= dt; n.y -= 46 * dt; }
    this.nums = this.nums.filter(n => n.life > 0);
    for (const n of this.notes) { n.t += dt; }
    this.notes = this.notes.filter(n => n.t < n.dur);
    for (const c of this.casings) { c.life -= dt; c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 620 * dt; }
    this.casings = this.casings.filter(c => c.life > 0);

    this.shakeT = Math.max(0, this.shakeT - dt);
    this.flashT = Math.max(0, this.flashT - dt);
  },

  shake(mag, dur) {
    if (!shakeOn()) return;              // 설정에서 화면 흔들림 OFF
    if (dur > this.shakeT) { this.shakeMag = mag; this.shakeT = dur; } else this.shakeMag = Math.max(this.shakeMag, mag);
  },
  flash(color, dur) { this.flashColor = color; this.flashT = dur; },

  spawnNum(x, y, dmg, crit, color) {
    if (this.nums.length > 20) this.nums.splice(0, this.nums.length - 20);
    this.nums.push({ x: x + rnd(-14, 14), y: y + rnd(-6, 6), life: crit ? 0.85 : 0.62, text: (crit ? '' : '') + fmt(dmg), crit: !!crit, color: color || '#fff', size: crit ? 17 : 12.5 });
  },

  /* ---------- 그리기 ---------- */
  draw() {
    const c = this.ctx, W = this.W, H = this.H;
    c.save();
    if (this.shakeT > 0) {
      const m = this.shakeMag * (this.shakeT > 0 ? 1 : 0) * (0.5 + Math.random() * 0.5);
      c.translate(rnd(-m, m), rnd(-m, m));
    }
    // 배경
    this.drawBg(c, W, H);
    // 지면
    this.drawGround(c, W, H);
    // 적(뒤) — 먼 것부터 그려 앞쪽 적이 위에 오도록
    const sorted = this.enemies.slice().sort((a, b) => b.x - a.x);
    for (const e of sorted) if (!e.dead) this.drawEnemy(c, e);
    if (this.boss && !this.boss.dead) this.drawBoss(c, this.boss);
    // 아군
    for (let i = S.slotsUnlocked - 1; i >= 0; i--) this.drawCat(c, i);
    // 장착 펫 (최대 3마리) — 용병 위를 겹치지 않고 떠다님
    this.drawPets(c);
    // 탄환
    for (const b of this.bullets) this.drawBullet(c, b);
    // 탄피
    c.fillStyle = '#c9a24a';
    for (const k of this.casings) { c.globalAlpha = clamp(k.life / 0.7, 0, 1); c.fillRect(k.x, k.y, 2.2, 1.2); }
    c.globalAlpha = 1;
    // 파티클
    for (const p of this.parts) {
      const a = clamp(p.life / (p.max || 0.4), 0, 1);
      if (p.type === 'spark') {
        c.globalAlpha = a; c.fillStyle = p.color;
        c.fillRect(p.x, p.y, p.size, p.size);
      } else if (p.type === 'ring') {
        c.globalAlpha = a * 0.75; c.strokeStyle = p.color; c.lineWidth = 2 + a * 2.5;
        c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.2832); c.stroke();
      }
    }
    c.globalAlpha = 1;
    // 데미지 숫자
    c.textAlign = 'center';
    for (const n of this.nums) {
      const a = clamp(n.life / 0.55, 0, 1);
      c.globalAlpha = a;
      c.font = '900 ' + n.size + 'px "Malgun Gothic", system-ui, sans-serif';
      c.lineWidth = 2.2; c.strokeStyle = 'rgba(0,0,0,.55)';
      c.strokeText(n.text, n.x, n.y);
      c.fillStyle = n.crit ? '#ffd166' : '#ffffff';
      c.fillText(n.text, n.x, n.y);
      if (n.crit) { c.font = '900 9.5px system-ui'; c.fillStyle = '#ffc44d'; c.fillText('CRIT', n.x, n.y - 15); }
    }
    // 골드 노트
    for (const g of this.notes) {
      const a = clamp(1 - g.t / g.dur, 0, 1);
      c.globalAlpha = a; c.font = '900 12.5px "Malgun Gothic", system-ui'; c.fillStyle = '#fde047';
      c.strokeStyle = 'rgba(0,0,0,.8)'; c.lineWidth = 3;
      const y = g.y - g.t * 34;
      c.strokeText(g.text, g.x, y); c.fillText(g.text, g.x, y);
    }
    c.globalAlpha = 1;
    // 플래시
    if (this.flashT > 0) {
      c.globalAlpha = clamp(this.flashT * 2.4, 0, 0.5);
      c.fillStyle = this.flashColor; c.fillRect(0, 0, W, H);
      c.globalAlpha = 1;
    }
    c.restore();
  },

  drawBg(c, W, H) {
    const img = IMG.bg;
    // 밝은 대낮 하늘 (이미지 로딩 전 폴백)
    const sky = c.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#8ed7f0'); sky.addColorStop(0.5, '#cfeaa6'); sky.addColorStop(1, '#7c9c46');
    c.fillStyle = sky; c.fillRect(0, 0, W, H);
    if (img) {
      // 가로로 살짝 흐르는 파라랙스 (이미지 폭이 화면보다 넓어 이음새 없음)
      const ih = Math.max(H * 1.34, W * (img.height / img.width) * 1.03), iw = ih * (img.width / img.height);
      const extra = Math.max(0, iw - W);
      const pan = (Math.sin(this.t * 0.05) * 0.5 + 0.5) * extra;
      const oy = this.groundY + H * 0.05 - ih * 0.95 + Math.sin(this.t * 0.11) * 1.5;
      c.drawImage(img, -pan, oy, iw, ih);
    }
    // 햇살 블룸 (화면 상단 왼쪽)
    const bloom = c.createRadialGradient(W * 0.22, -H * 0.12, 8, W * 0.22, -H * 0.12, H * 1.05);
    bloom.addColorStop(0, 'rgba(255,252,214,.55)'); bloom.addColorStop(0.42, 'rgba(255,240,170,.16)'); bloom.addColorStop(1, 'rgba(255,230,140,0)');
    c.fillStyle = bloom; c.fillRect(0, 0, W, H);
    // 빛줄기
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const t = this.t * 0.18 + i * 2.1;
      const x0 = W * (0.12 + i * 0.34) + Math.sin(t * 0.5) * 14;
      const g2 = c.createLinearGradient(x0, 0, x0 + W * 0.22, H);
      g2.addColorStop(0, 'rgba(255,246,200,.16)'); g2.addColorStop(1, 'rgba(255,246,200,0)');
      c.fillStyle = g2;
      c.beginPath();
      c.moveTo(x0, -4); c.lineTo(x0 + W * 0.1, -4); c.lineTo(x0 + W * 0.34, H); c.lineTo(x0 + W * 0.13, H);
      c.closePath(); c.fill();
    }
    c.restore();
    // 반짝이는 꽃가루
    for (const a of this.amb) {
      a.y -= a.sp * 0.42; a.x += Math.sin(this.t * 0.6 + a.ph) * 0.0004;
      if (a.y < -0.05) { a.y = 1.05; a.x = Math.random(); }
      const px = a.x * W, py = a.y * H;
      c.globalAlpha = 0.35 + 0.3 * Math.sin(this.t * 2 + a.ph);
      c.fillStyle = '#fffbe0';
      c.beginPath(); c.arc(px, py, a.r * 1.1, 0, 6.2832); c.fill();
    }
    c.globalAlpha = 1;
    // HUD 가독성용 (아주 옅은 상단 스크림만)
    const scrim = c.createLinearGradient(0, 0, 0, 46);
    scrim.addColorStop(0, 'rgba(22,32,16,.34)'); scrim.addColorStop(1, 'rgba(22,32,16,0)');
    c.fillStyle = scrim; c.fillRect(0, 0, W, 46);
  },

  drawGround(c, W, H) {
    const gy = this.groundY;
    // 지면 — 위쪽은 배경 잔디가 비치도록 투명하게, 아래로 갈수록 진한 흙
    const g = c.createLinearGradient(0, gy - 10, 0, H);
    g.addColorStop(0, 'rgba(96,124,50,0)');
    g.addColorStop(0.30, 'rgba(78,102,40,.55)');
    g.addColorStop(0.62, 'rgba(64,84,34,.88)');
    g.addColorStop(1, 'rgba(44,58,24,.98)');
    c.fillStyle = g; c.fillRect(0, gy - 10, W, H - gy + 10);
    // 전진하는 잔디 결
    c.save();
    c.beginPath(); c.rect(0, gy - 10, W, H - gy + 10); c.clip();
    const off = this.groundScroll % 64;
    c.strokeStyle = 'rgba(196,224,132,.30)'; c.lineWidth = 1.4; c.lineCap = 'round';
    for (let x = -off; x < W + 70; x += 16) {
      const h1 = 4 + ((x * 7) % 6);
      const yy = gy + 7 + ((x * 13) % 11);
      c.beginPath(); c.moveTo(x, yy + h1); c.quadraticCurveTo(x + 2, yy + 2, x + 3.2, yy - h1 * 0.5); c.stroke();
    }
    c.strokeStyle = 'rgba(60,80,30,.35)'; c.lineWidth = 2;
    for (let x = -off * 1.8; x < W + 90; x += 58) {
      c.beginPath(); c.moveTo(x, gy + 20); c.lineTo(x + 26, gy + 19); c.stroke();
    }
    c.restore();
    // 햇빛 받는 지면 경계
    c.strokeStyle = 'rgba(255,246,190,.42)'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(0, gy - 5); c.lineTo(W, gy - 5); c.stroke();
  },

  drawCat(c, i) {
    const cat = this.cats[i];
    if (!cat) return;
    const gun = findGun(S.squad[i]);
    /* 용병 1·2·3 각자의 스킨 슬롯 — 슬롯마다 다른 스킨의 색조(hue)가 적용되어
       3마리가 서로 다른 외형으로 보인다. */
    const equipped = skinSlotList()[i];
    const skin = equipped ? skinDef(equipped) : null;
    const SLOT_ART = ['assault', 'sniper', 'heavy'];
    const artKey = SLOT_ART[i] || 'assault';
    const rawSpr = IMG[artKey] || IMG.assault;
    const spr = rawSpr ? this.outlined('unit_' + artKey, rawSpr, 'rgba(8,18,28,0.92)', Math.max(2.5, (rawSpr.height || 300) * 0.008)) : null;
    const sc = i === 0 ? 1 : (i === 1 ? 0.95 : 0.9);
    const h = this.catH * sc, w = this.catW * sc;
    const bob = Math.sin(this.t * 3 + cat.bob) * 1.2;
    const rc = cat.recoil * 3;
    c.save();
    // 접지 그림자 (밝은 배경에서도 발이 붙어 보이도록 진하게)
    c.globalAlpha = 0.40; c.fillStyle = '#1c2a12';
    c.beginPath(); c.ellipse(cat.x, cat.y + 3, w * 0.40, 6, 0, 0, 6.2832); c.fill();
    c.globalAlpha = 0.22; c.fillStyle = '#0d1608';
    c.beginPath(); c.ellipse(cat.x, cat.y + 3, w * 0.22, 3.4, 0, 0, 6.2832); c.fill();
    c.globalAlpha = 1;
    // 뒤쪽 밝은 후광 — 복잡한 정글 배경에서 실루엣 분리
    const bl = c.createRadialGradient(cat.x + w * 0.05, cat.y - h * 0.48, 2, cat.x + w * 0.05, cat.y - h * 0.48, w * 0.95);
    bl.addColorStop(0, 'rgba(255,255,255,.17)'); bl.addColorStop(0.55, 'rgba(255,246,190,.07)'); bl.addColorStop(1, 'rgba(255,246,190,0)');
    c.fillStyle = bl;
    c.beginPath(); c.ellipse(cat.x + w * 0.02, cat.y - h * 0.46, w * 0.80, h * 0.50, 0, 0, 6.2832); c.fill();
    if (spr) {
      c.save();
      if (skin && skin.hue) c.filter = 'hue-rotate(' + skin.hue + 'deg) saturate(1.15)';
      c.drawImage(spr, cat.x - w * 0.42 - rc, cat.y - h + bob + 4, w, h);
      c.restore();
      // 따뜻한 림 라이트 스윕
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.16 + cat.flash * 2.2;
      const rl = c.createLinearGradient(cat.x - w * 0.5, cat.y - h, cat.x + w * 0.5, cat.y);
      rl.addColorStop(0, 'rgba(255,240,180,0)'); rl.addColorStop(0.72, 'rgba(255,236,160,.55)'); rl.addColorStop(1, 'rgba(255,220,130,0)');
      c.fillStyle = rl;
      c.beginPath(); c.ellipse(cat.x + w * 0.04, cat.y - h * 0.55, w * 0.44, h * 0.46, 0, 0, 6.2832); c.fill();
      c.restore();
    } else {
      // 폴백 벡터 고양이
      c.fillStyle = '#2a3a42';
      c.beginPath(); c.ellipse(cat.x, cat.y - h * 0.35, w * 0.3, h * 0.32, 0, 0, 6.2832); c.fill();
      c.beginPath(); c.arc(cat.x, cat.y - h * 0.75, w * 0.2, 0, 6.2832); c.fill();
      c.fillStyle = '#ffb02e'; c.fillRect(cat.x, cat.y - h * 0.55, w * 0.5, 4);
    }
    // 총구 화염
    if (cat.flash > 0) {
      const mx = cat.x + w * 0.34, my = cat.y - h * 0.58 + bob;
      const g2 = GRADES[gun ? gun.grade : 0];
      const gfx = Math.min(g2.fx, 8);
      c.globalAlpha = clamp(cat.flash * 8, 0, 1);
      const rg = c.createRadialGradient(mx, my, 1, mx, my, 13 + gfx * 3);
      rg.addColorStop(0, '#fffbe8'); rg.addColorStop(0.35, g2.color); rg.addColorStop(1, 'rgba(255,140,40,0)');
      c.fillStyle = rg;
      c.beginPath(); c.arc(mx, my, 13 + gfx * 3, 0, 6.2832); c.fill();
      c.globalAlpha = 1;
    }
    c.restore();
  },

  /* 펫 배치 — 개수별로 겹치지 않게 가로로 나란히 (간격 1.5×크기) */
  petLayout(n) {
    const size = clamp(this.catH * 0.30, 17, 30);
    const step = size * 1.5;
    const cx = this.catX0 + this.catW * 0.82;
    const cy = this.groundY - this.catH * 1.42;
    const out = [];
    for (let i = 0; i < n; i++) {
      const ph = i * 2.2;
      out.push({
        x: cx + (i - (n - 1) / 2) * step + Math.sin(this.t * 0.9 + ph) * 2.2,
        y: cy + Math.sin(this.t * 1.7 + ph) * 5 - (i % 2) * 3,
        size
      });
    }
    return out;
  },

  /* 장착된 펫 최대 3마리를 용병 머리 위에 나란히 띄운다 */
  drawPets(c) {
    const pets = equippedPets();
    if (!pets.length) return;
    const k = this.sizeK;
    const pos = this.petLayout(pets.length);
    for (let i = 0; i < pets.length; i++) {
      const def = petDef(pets[i]);
      const { x, y, size } = pos[i];
      const r = size * 0.56;
      c.save();
      // 후광 — 펫 고유 색(없으면 금색). 밝은 정글 배경에서도 실루엣이 분리되게
      const g = c.createRadialGradient(x, y, 1, x, y, r * 1.9);
      g.addColorStop(0, petRgba(def, .62));
      g.addColorStop(0.55, petRgba(def, .24));
      g.addColorStop(1, petRgba(def, 0));
      c.fillStyle = g;
      c.beginPath(); c.arc(x, y, r * 1.9, 0, 6.2832); c.fill();
      // 어두운 원판 배지 + 고유 색 테두리
      c.globalAlpha = 0.74;
      c.fillStyle = 'rgba(10,20,28,.88)';
      c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill();
      c.globalAlpha = 1;
      c.strokeStyle = petRgba(def, .95); c.lineWidth = Math.max(1.2, 1.6 * k);
      c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.stroke();
      // 펫 글리프
      c.font = Math.round(size * 0.9) + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",system-ui,sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(def.ic && def.ic !== '—' ? def.ic : '🐾', x, y + size * 0.05);
      c.restore();
    }
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  },

  drawEnemy(c, e) {
    const k = this.artScale(e);
    const a = this.artOf(e);
    const rawSpr = IMG[a.img];
    const spr = rawSpr ? this.outlined('en_' + a.img, rawSpr, 'rgba(22,8,6,0.92)', Math.max(2.5, (rawSpr.height || 300) * 0.009)) : null;
    const h = a.h * k, w = h * a.wf;
    const bob = a.img === 'drone' ? Math.sin(this.t * 2.6 + (e.ph || 0)) * 4 * k
      : Math.sin(e.wob * 1.6 + (e.ph || 0)) * 1.4 * k;
    const bottom = e.y + a.oy * k;
    c.save();
    // 접지 그림자
    c.globalAlpha = a.img === 'drone' ? 0.26 : 0.34;
    c.fillStyle = '#12200c';
    c.beginPath(); c.ellipse(e.x, bottom + 2, w * 0.34, 5.4 * k, 0, 0, 6.2832); c.fill();
    c.globalAlpha = 1;
    if (e.hit > 0) {
      // 피격 발광
      const hg = c.createRadialGradient(e.x, bottom - a.cy * k, 4, e.x, bottom - a.cy * k, w * 0.7);
      hg.addColorStop(0, 'rgba(255,255,255,.55)'); hg.addColorStop(1, 'rgba(255,240,180,0)');
      c.fillStyle = hg;
      c.beginPath(); c.arc(e.x, bottom - a.cy * k, w * 0.7, 0, 6.2832); c.fill();
    }
    if (spr) {
      c.save();
      // 살짝 흔들리는 위화감
      c.translate(e.x, bottom + bob);
      c.rotate(Math.sin(e.wob * 1.1 + (e.ph || 0)) * 0.018);
      if (e.hit > 0) c.filter = 'brightness(1.35) saturate(1.15)';
      c.drawImage(spr, -w / 2, -h, w, h);
      c.restore();
    } else {
      const bg2 = c.createLinearGradient(e.x, bottom - h, e.x, bottom);
      bg2.addColorStop(0, '#4a5c3a'); bg2.addColorStop(1, '#222d1c');
      c.fillStyle = bg2;
      c.beginPath(); c.ellipse(e.x, bottom - h * 0.45, w * 0.42, h * 0.45, 0, 0, 6.2832); c.fill();
    }
    // 피해 피드백 색 틴트 (살짝)
    if (e.hit > 0) {
      c.globalAlpha = Math.min(0.5, e.hit * 4);
      c.fillStyle = '#fff3c0';
      c.beginPath(); c.arc(e.x, bottom - a.cy * k, a.r * k, 0, 6.2832); c.fill();
      c.globalAlpha = 1;
    }
    this.enemyHpBar(c, e, bottom - a.hp * k, Math.max(34, w * 0.55));
    c.restore();
  },
  enemyHpBar(c, e, y, w) {
    if (e.hp >= e.maxHp) return;
    const p = clamp(e.hp / e.maxHp, 0, 1);
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(e.x - w / 2, y, w, 3.4);
    c.fillStyle = p > 0.5 ? '#7bd66a' : p > 0.22 ? '#ffb02e' : '#ff4d4d';
    c.fillRect(e.x - w / 2, y, w * p, 3.4);
  },

  drawBoss(c, b) {
    const rawImg = IMG.boss;
    const img = rawImg ? this.outlined('boss', rawImg, 'rgba(32,6,6,0.94)', Math.max(3, (rawImg.height || 400) * 0.009)) : null;
    const h = clamp(this.H * 0.47, 110, 195), w = h * (img ? img.width / img.height : 0.92);
    c.save();
    // 뒤쪽 열기 글로우 — 밝은 배경에서도 보스가 돋보이게
    const halo = c.createRadialGradient(b.x + w * 0.05, b.y - h * 0.5, 8, b.x + w * 0.05, b.y - h * 0.5, w * 0.78);
    halo.addColorStop(0, 'rgba(255,138,58,.30)'); halo.addColorStop(0.55, 'rgba(255,170,70,.12)'); halo.addColorStop(1, 'rgba(255,180,80,0)');
    c.fillStyle = halo;
    c.beginPath(); c.ellipse(b.x + w * 0.05, b.y - h * 0.5, w * 0.78, h * 0.62, 0, 0, 6.2832); c.fill();
    // 접지 그림자
    c.globalAlpha = .48; c.fillStyle = '#20180c';
    c.beginPath(); c.ellipse(b.x - w * 0.10, b.y + 3, w * 0.44, 9, 0, 0, 6.2832); c.fill();
    c.globalAlpha = 1;
    const breathe = Math.sin(b.wob * 2) * 2;
    if (img) {
      c.save();
      if (b.hit > 0) c.filter = 'brightness(1.55) saturate(1.25)';
      c.drawImage(img, b.x - w * 0.62, b.y - h + breathe + 6, w, h);
      c.restore();
    } else {
      c.fillStyle = '#2b2320'; c.fillRect(b.x - w / 2, b.y - h, w, h);
    }
    // 코어 글로우
    const g = c.createRadialGradient(b.x - w * 0.34, b.y - h * 0.42, 2, b.x - w * 0.34, b.y - h * 0.42, 26);
    g.addColorStop(0, 'rgba(255,196,90,.62)'); g.addColorStop(1, 'rgba(255,120,40,0)');
    c.fillStyle = g; c.beginPath(); c.arc(b.x - w * 0.34, b.y - h * 0.42, 26, 0, 6.2832); c.fill();
    c.restore();
  },

  drawBullet(c, b) {
    const gr = GRADES[b.grade];
    if (b.hitscan) {
      const a = clamp(b.life / 0.34, 0, 1);
      const gt = Math.min(b.grade, 9);
      c.globalAlpha = a * 0.9;
      c.strokeStyle = b.color; c.lineWidth = 1.5 + gt * 0.6;
      c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(this.W + 20, b.y - 2); c.stroke();
      c.globalAlpha = a * 0.35; c.lineWidth = 6 + gt;
      c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(this.W + 20, b.y - 2); c.stroke();
      c.globalAlpha = 1;
      return;
    }
    const ang = Math.atan2(b.vy, b.vx);
    const len = 6 + b.size * 2.2;
    c.save();
    c.translate(b.x, b.y); c.rotate(ang);
    // 트레일
    const g = c.createLinearGradient(-len * 3, 0, len, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, b.color);
    c.fillStyle = g;
    c.fillRect(-len * 3, -b.size * 0.5, len * 4, b.size);
    // 탄두
    c.fillStyle = '#fff6d8';
    c.beginPath(); c.arc(0, 0, b.size * 0.9, 0, 6.2832); c.fill();
    if (b.grade >= 2) {
      c.globalAlpha = .5; c.fillStyle = b.color;
      c.beginPath(); c.arc(0, 0, b.size * 2.2, 0, 6.2832); c.fill();
    }
    c.restore();
    c.globalAlpha = 1;
    void gr;
  },
};
