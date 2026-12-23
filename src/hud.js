import { MAP } from './city.js';
import { WEAPONS } from './player.js';
import { MISSIONS } from './missions.js';
import { money, clamp } from './util.js';

const $ = (id) => document.getElementById(id);

export class Hud {
  constructor(G) {
    this.G = G;
    this.el = {
      hud: $('hud'),
      money: $('money'),
      healthFill: $('health-fill'),
      healthNum: $('health-num'),
      weaponName: $('weapon-name'),
      weaponAmmo: $('weapon-ammo'),
      stars: $('stars'),
      clock: $('clock'),
      carBox: $('car-box'),
      carSpeed: $('car-speed'),
      carName: $('car-name'),
      objective: $('objective'),
      objTitle: $('obj-title'),
      objText: $('obj-text'),
      objDist: $('obj-dist'),
      prompt: $('prompt'),
      toast: $('toast'),
      banner: $('banner'),
      bannerTitle: $('banner-title'),
      bannerSub: $('banner-sub'),
      crosshair: $('crosshair'),
      reloadTip: $('reload-tip'),
      hurtEl: $('hurt'),
      start: $('start-screen'),
      startBtn: $('start-btn'),
      pause: $('pause-screen'),
      pauseSub: $('pause-sub'),
      missions: $('missions-screen'),
      missionList: $('mission-list'),
      sideStats: $('side-stats'),
      dead: $('dead-screen'),
      deadText: $('dead-text'),
    };
    this.starEls = [];
    for (let i = 0; i < 5; i++) {
      const s = document.createElement('span');
      s.className = 'star';
      s.textContent = '★';
      this.el.stars.appendChild(s);
      this.starEls.push(s);
    }
    this.mini = $('minimap');
    this.mctx = this.mini.getContext('2d');
    this.lastPrompt = null;
    this.toastTimer = 0;
    this.bannerTimer = 0;
    this._moneyShown = -1;
    this._lastStars = -1;
  }

  enableStart(label) {
    this.el.startBtn.disabled = false;
    this.el.startBtn.textContent = label;
  }

  hideStart() {
    this.el.start.classList.add('hidden');
  }

  showHud() {
    this.el.hud.classList.remove('hidden');
  }

  toast(msg, ms = 2200) {
    const el = this.el.toast;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  }

  bigToast(title, sub = '', ms = 3600) {
    const el = this.el.banner;
    this.el.bannerTitle.textContent = title;
    this.el.bannerSub.textContent = sub || '';
    el.classList.remove('hidden', 'show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => el.classList.add('hidden'), ms);
  }

  missionStart(def) {
    this.bigToast(def.title.toUpperCase(), def.brief, 5200);
  }

  hurt() {
    const el = this.el.hurtEl;
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
  }

  setPrompt(text) {
    if (text === this.lastPrompt) return;
    this.lastPrompt = text;
    const el = this.el.prompt;
    if (text) {
      el.innerHTML = text;
      el.classList.remove('hidden');
    } else {
      el.classList.add('hidden');
    }
  }

  showDead(show, text) {
    if (show) {
      this.el.deadText.textContent = text || '';
      this.el.dead.classList.remove('hidden');
    } else {
      this.el.dead.classList.add('hidden');
    }
  }

  showPause(show, sub) {
    if (show) {
      if (sub) this.el.pauseSub.textContent = sub;
      this.el.pause.classList.remove('hidden');
      const ab = $('abandon-btn');
      if (ab) ab.disabled = !this.G.missions.active;
    } else {
      this.el.pause.classList.add('hidden');
    }
  }

  showMissions(show) {
    if (show) {
      this.renderMissionList();
      this.el.missions.classList.remove('hidden');
    } else {
      this.el.missions.classList.add('hidden');
    }
  }

  renderMissionList() {
    const G = this.G;
    let html = '';
    MISSIONS.forEach((m, i) => {
      const done = G.missions.completed[i];
      const active = !!G.missions.active && G.missions.idx === i;
      const avail = !done && !active && i === G.missions.idx;
      const cls = done ? 'done' : active ? 'active' : avail ? 'avail' : 'locked';
      const badge = done ? 'DONE' : active ? 'ACTIVE' : avail ? 'AVAILABLE' : 'LOCKED';
      const brief = done || active || avail ? m.brief : 'Finish the earlier jobs to unlock this one.';
      let obj = '';
      if (active) {
        const o = G.missions.currentObjective();
        if (o) obj = `<div class="m-meta" style="color:#2de2e6">Now: ${o}</div>`;
      }
      html += `<div class="mission-card ${cls}">
        <div class="m-head"><span class="m-num">${i + 1}</span><span class="m-title">${m.title}</span><span class="m-badge">${badge}</span></div>
        <div class="m-meta">${m.giver} · ${m.where} · ${money(m.reward)}</div>
        ${obj}
        <div class="m-brief">${brief}</div>
      </div>`;
    });
    this.el.missionList.innerHTML = html;
    const fl = G.pickups.flamingosFound();
    const flN = G.pickups.flamingos.length;
    const cashN = G.pickups.cash.filter((c) => c.taken).length;
    const cashT = G.pickups.cash.length;
    const st = G.stuntDone.filter(Boolean).length;
    const done = G.missions.completed.filter(Boolean).length;
    this.el.sideStats.innerHTML =
      `<span>★ Story jobs <b>${done} / ${MISSIONS.length}</b></span>` +
      `<span>★ Neon flamingos <b>${fl} / ${flN}</b></span>` +
      `<span>★ Cash bundles <b>${cashN} / ${cashT}</b></span>` +
      `<span>★ Stunt jumps <b>${st} / ${G.stuntDone.length}</b></span>`;
  }

  // ---------------------------------------------------------------
  // Per-frame HUD refresh
  // ---------------------------------------------------------------
  updateHud() {
    const G = this.G;
    const p = G.player;
    const c = G.vehicles.playerCar;
    const el = this.el;

    if (G.money !== this._moneyShown) {
      this._moneyShown = G.money;
      el.money.textContent = money(G.money);
      el.money.classList.remove('bump');
      void el.money.offsetWidth;
      el.money.classList.add('bump');
    }

    const hpr = clamp(p.hp / p.maxHp, 0, 1);
    el.healthFill.style.width = (hpr * 100).toFixed(1) + '%';
    el.healthFill.style.background =
      hpr > 0.5 ? 'linear-gradient(90deg,#2de27a,#7dff9b)' : hpr > 0.25 ? 'linear-gradient(90deg,#ffb81a,#ffd23f)' : 'linear-gradient(90deg,#e6304a,#ff5f7a)';
    el.healthNum.textContent = Math.ceil(p.hp);

    const w = WEAPONS[p.weaponIdx];
    el.weaponName.textContent = w.name;
    el.weaponAmmo.textContent = w.melee ? 'melee' : p.reloadT > 0 ? 'reloading…' : `${p.ammo[p.weaponIdx]} / ${w.mag}`;

    for (let i = 0; i < 5; i++) this.starEls[i].classList.toggle('on', i < G.police.stars);
    el.stars.classList.toggle('cooling', G.police.stars > 0 && G.police.heat > 3);
    el.stars.classList.toggle('flash', G.police.stars > 0 && G.police.crimeFlash > 0);

    const mins = Math.floor(G.dayTime);
    const hh = Math.floor(mins / 60);
    const mm = mins % 60;
    el.clock.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${G.isNight ? '· NIGHT' : ''}`;

    if (p.inCar && c) {
      el.carBox.classList.remove('hidden');
      el.carSpeed.textContent = String(Math.round(Math.abs(c.speed) * 3.6));
      el.carName.textContent = c.spec.name;
    } else {
      el.carBox.classList.add('hidden');
    }

    // Objective panel
    const plx = p.inCar && c ? c.x : p.pos.x;
    const plz = p.inCar && c ? c.z : p.pos.z;
    const act = G.missions.active;
    el.objective.classList.remove('hidden');
    if (act) {
      const step = act.def.steps[act.stepIdx];
      el.objTitle.textContent = `${act.def.title} · ${act.def.giver}`;
      el.objText.textContent = step ? step.text : '';
      const m = G.missions.markerInfo;
      if (m) el.objDist.textContent = `${Math.round(Math.hypot(m.x - plx, m.z - plz))} m`;
      else el.objDist.textContent = '';
    } else if (!G.missions.finished) {
      const m = MISSIONS[G.missions.idx];
      el.objTitle.textContent = 'FREE ROAM · NEXT JOB';
      el.objText.textContent = `${m.title} — ${m.giver} at ${m.where}`;
      el.objDist.textContent = `${Math.round(Math.hypot(m.giverPos.x - plx, m.giverPos.z - plz))} m  ·  press E at the yellow marker to start`;
    } else {
      el.objTitle.textContent = 'FREE ROAM';
      el.objText.textContent = 'Story complete. Hunt flamingos, grab cash and hit the stunt ramps.';
      el.objDist.textContent = '';
    }

    const showCross = p.aiming && !p.inCar && !p.dead && !w.melee;
    el.crosshair.classList.toggle('hidden', !showCross);
    el.reloadTip.classList.toggle('hidden', !(p.reloadT > 0 && !p.inCar && !p.dead));

    this.drawMinimap();
  }

  drawMinimap() {
    const G = this.G;
    const p = G.player;
    const c = G.vehicles.playerCar;
    const ctx = this.mctx;
    const S = this.mini.width;
    const half = S / 2;
    const R = half - 3;
    const cx = p.inCar && c ? c.x : p.pos.x;
    const cz = p.inCar && c ? c.z : p.pos.z;
    const viewM = 72;
    const map = G.city.mapCanvas;
    const mpp = MAP.mpp;
    const mpx = (cx - MAP.x0) / mpp;
    const mpz = (cz - MAP.z0) / mpp;
    const hw = viewM / mpp;
    const t = G.time;

    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, R, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#155f88';
    ctx.fillRect(0, 0, S, S);
    ctx.drawImage(map, mpx - hw, mpz - hw, hw * 2, hw * 2, 0, 0, S, S);

    const toMini = (x, z) => [((x - cx) / viewM) * half + half, ((z - cz) / viewM) * half + half];
    const put = (x, z, clampEdge) => {
      let [mx, my] = toMini(x, z);
      const dx = mx - half;
      const dy = my - half;
      const d = Math.hypot(dx, dy) || 0.001;
      if (clampEdge && d > R - 10) {
        mx = half + (dx / d) * (R - 10);
        my = half + (dy / d) * (R - 10);
      }
      return [mx, my];
    };
    const dot = (x, z, color, r, edge = true, stroke = true) => {
      const [mx, my] = put(x, z, edge);
      ctx.beginPath();
      ctx.arc(mx, my, r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      if (stroke) {
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = '#07101f';
        ctx.stroke();
      }
    };

    // Pickups
    const pk = G.pickups.markers(cx, cz);
    for (const m of pk) {
      if (m.type === 'cash') dot(m.x, m.z, '#46e06a', 2.6, false, false);
    }
    for (const m of pk) {
      if (m.type === 'flamingo') dot(m.x, m.z, '#ff5fa8', 3.8, true, true);
    }
    // Enemies
    for (const e of G.peds.list) {
      if (e.alive && e.kind === 'enemy') dot(e.x, e.z, '#ff4040', 3.8, true, true);
    }
    // Cops
    const flash = Math.floor(t * 5) % 2;
    for (const cp of G.peds.list) {
      if (cp.alive && cp.kind === 'cop' && !cp.retreat) dot(cp.x, cp.z, flash ? '#3b82ff' : '#ff4040', 3.8, true, true);
    }
    for (const car of G.police.cars) {
      if (!car.removed && car.ai === 'chase') dot(car.x, car.z, flash ? '#3b82ff' : '#ff4040', 5.2, true, true);
    }

    // Mission marker
    const mi = G.missions.markerInfo;
    if (mi && mi.type !== 'enemy') {
      const [mx, my] = put(mi.x, mi.z, true);
      ctx.save();
      ctx.translate(mx, my);
      if (mi.type === 'drop') {
        ctx.beginPath();
        ctx.arc(0, 0, 7, 0, Math.PI * 2);
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#2de2e6';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = '#2de2e6';
        ctx.fill();
      } else {
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = mi.type === 'car' ? '#ffd23f' : mi.type === 'objective' ? '#2de2e6' : '#ffd23f';
        ctx.strokeStyle = '#07101f';
        ctx.lineWidth = 2;
        ctx.fillRect(-5.5, -5.5, 11, 11);
        ctx.strokeRect(-5.5, -5.5, 11, 11);
        ctx.fillStyle = '#07101f';
        ctx.fillRect(-2, -2, 4, 4);
      }
      ctx.restore();
    }

    // Player arrow
    const a = p.inCar && c ? c.heading : p.facing;
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(Math.PI - a);
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6, 6.5);
    ctx.lineTo(0, 3.5);
    ctx.lineTo(-6, 6.5);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#07101f';
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    // Rim
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(half, half, R, 0, Math.PI * 2);
    ctx.stroke();
    // North marker
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(7,16,31,0.9)';
    ctx.strokeText('N', half, 7);
    ctx.fillText('N', half, 7);
  }
}
