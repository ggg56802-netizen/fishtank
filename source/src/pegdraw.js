// =========================================================
// 深海彈珠冒險：繪圖（戰鬥列、彈珠台、敵人造型）
// =========================================================
import { ORBS } from './pegdata.js';

export const BW = 600;
export const BH = 820;
export const STRIP = 200;
export const LX = BW / 2;
export const LY = STRIP + 18;
export const TAU = Math.PI * 2;
export const slotX = (pos) => 175 + (pos - 1) * 95;

export class PegDraw {
  // ---------------- 繪製 ----------------
  _draw(now) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#031423';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (!this.foes) return;
    ctx.translate(this.ox, this.oy);
    ctx.scale(this.sc, this.sc);
    if (this.shake > 0) { const k = Math.min(1, this.shake) * 9; ctx.translate((Math.random() - 0.5) * k, (Math.random() - 0.5) * k); }
    ctx.save();
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(0, 0, BW, BH, 18); else ctx.rect(0, 0, BW, BH); ctx.clip();

    let g = ctx.createLinearGradient(0, 0, 0, STRIP);
    g.addColorStop(0, this.bg[0]); g.addColorStop(1, this.bg[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, BW, STRIP);
    ctx.fillStyle = this.act === 2 ? '#3b3552' : this.act === 1 ? '#e7b9a8' : '#d9c08a';
    ctx.fillRect(0, STRIP - 26, BW, 26);
    g = ctx.createLinearGradient(0, STRIP, 0, BH);
    g.addColorStop(0, '#0a2f4a'); g.addColorStop(1, '#04192b');
    ctx.fillStyle = g; ctx.fillRect(0, STRIP, BW, BH - STRIP);

    this._drawBattle(ctx, now);
    this._drawBoard(ctx, now);

    for (const p of this.particles) {
      ctx.globalAlpha = 1 - p.t / p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const t of this.texts) {
      ctx.globalAlpha = 1 - t.t / 1.2;
      ctx.font = `800 ${t.big ? 28 : 18}px "M PLUS Rounded 1c", system-ui`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,20,40,0.8)';
      ctx.strokeText(t.s, t.x, t.y - t.t * 40);
      ctx.fillStyle = t.c; ctx.fillText(t.s, t.x, t.y - t.t * 40);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  _drawBattle(ctx, now) {
    const base = STRIP - 30;
    const hx = 70, hy = base - 34 + Math.sin(now * 2) * 3;
    ctx.save();
    if (this.hurt > 0) ctx.translate(Math.sin(now * 80) * 4, 0);
    ctx.fillStyle = '#ffd36e';
    ctx.beginPath(); ctx.arc(hx, hy, 28, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#d8f4ff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(hx, hy - 4, 34, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(hx + 10, hy - 6, 7, 0, TAU); ctx.fill();
    ctx.fillStyle = '#10202c'; ctx.beginPath(); ctx.arc(hx + 12, hy - 6, 4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff9a5c';
    ctx.beginPath(); ctx.moveTo(hx - 26, hy); ctx.lineTo(hx - 42, hy - 12); ctx.lineTo(hx - 42, hy + 12); ctx.fill();
    ctx.restore();
    this._hpBar(ctx, hx - 40, base + 4, 80, this.run.hp, this.run.maxHp, '#4ade80', 'me', now);
    this._status(ctx, hx - 40, base - 84, [[this.block, '盾', '#e7d3b0'], [this.poison, '毒', '#7bd84a'], [this.burn, '燒', '#ff7043'], [this.thornsTurn + (this.fx?.thorns || 0), '刺', '#ffcc80']]);

    for (const f of this.foes) {
      if (f.hp <= 0) continue;
      // 攻擊時往前衝一下
      const lunge = f.lunge > 0 ? Math.sin(((0.35 - f.lunge) / 0.35) * Math.PI) * 46 : 0;
      const x = slotX(f.pos) + (f.shake > 0 ? Math.sin(now * 90) * 5 : 0) - lunge;
      this._drawFoe(ctx, f, x, base, now);
      this._hpBar(ctx, x - 36, base + 4, 72, f.hp, f.maxHp, '#ff6b6b', `${f.type}@${f.pos}`, now);
      ctx.font = '700 12px "M PLUS Rounded 1c", system-ui';
      ctx.textAlign = 'center';
      const top = f.boss ? base - 148 : f.elite ? base - 108 : base - 86;
      ctx.fillStyle = '#fff4c2';
      ctx.fillText(f.name, x, top - 14);
      ctx.fillStyle = f.frozen ? '#b9f0ff' : '#ffd1d1';
      ctx.fillText(this.intent(f), x, top);
      this._status(ctx, x - 36, top + 4, [[f.shield, '盾', '#93c5fd'], [f.armor || 0, '甲', '#cbd5e1'], [f.poison, '毒', '#7bd84a'], [f.burn, '燒', '#ff7043'], [f.frozen, '凍', '#b9f0ff'], [f.weak, '弱', '#f9e79f'], [f.vuln, '傷', '#ef9a9a']]);
    }
  }

  _status(ctx, x, y, list) {
    let i = 0;
    ctx.font = '700 11px system-ui';
    for (const [v, label, c] of list) {
      if (!v) continue;
      const px = x + (i % 3) * 37, py = y + Math.floor(i / 3) * 16;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(px, py, 34, 14);
      ctx.fillStyle = c; ctx.textAlign = 'left';
      ctx.fillText(`${label}${v}`, px + 3, py + 11);
      i++;
    }
  }

  _drawFoe(ctx, f, x, base, now) {
    const s = f.boss ? 1.5 : f.elite ? 1.25 : 1;
    ctx.save();
    ctx.translate(x, base);
    ctx.scale(s, s);
    ctx.fillStyle = f.color;
    ctx.strokeStyle = f.color;
    const eyes = (x1, y1, x2, y2, r = 6) => this._eyes(ctx, x1, y1, x2, y2, r);
    switch (f.look) {
      case 'urchin': {
        const y = -30;
        ctx.lineWidth = 3;
        for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU + now * 0.5; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 16, y + Math.sin(a) * 16); ctx.lineTo(Math.cos(a) * 30, y + Math.sin(a) * 30); ctx.stroke(); }
        ctx.beginPath(); ctx.arc(0, y, 20, 0, TAU); ctx.fill();
        eyes(-7, y - 3, 7, y - 3);
        break;
      }
      case 'crab': {
        ctx.beginPath(); ctx.ellipse(0, -22, 30, 20, 0, Math.PI, 0); ctx.fill();
        ctx.fillRect(-30, -24, 60, 8);
        for (const sd of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sd * 34, -38 + Math.sin(now * 3 + sd) * 2, 12, 9, sd * 0.5, 0, TAU); ctx.fill(); }
        ctx.fillStyle = '#9aa4b0'; ctx.fillRect(-20, -46, 40, 6);
        eyes(-9, -50, 9, -50);
        break;
      }
      case 'jelly': {
        ctx.lineWidth = 2.5;
        for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(-14 + i * 7, -30); for (let k = 1; k <= 4; k++) ctx.lineTo(-14 + i * 7 + Math.sin(now * 3 + i + k) * 4, -30 + k * 7); ctx.stroke(); }
        ctx.globalAlpha = 0.85;
        ctx.beginPath(); ctx.arc(0, -36, 22, Math.PI, 0); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1;
        eyes(-7, -42, 7, -42, 5);
        break;
      }
      case 'hermit': {
        ctx.fillStyle = '#e7d3b0';
        ctx.beginPath(); ctx.arc(-6, -40, 26, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#b08a5a'; ctx.lineWidth = 3;
        ctx.beginPath(); for (let i = 0; i < 30; i++) { const a = i * 0.4, r = 22 * (1 - i / 32); const px = -6 + Math.cos(a) * r, py = -40 + Math.sin(a) * r; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.stroke();
        ctx.fillStyle = f.color;
        ctx.beginPath(); ctx.ellipse(18, -18, 16, 12, 0, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.ellipse(32, -30, 9, 7, 0.4, 0, TAU); ctx.fill();
        eyes(14, -30, 24, -30, 4);
        break;
      }
      case 'puffer': {
        const puff = 1 + Math.max(0, Math.sin(now * 2)) * 0.1;
        ctx.lineWidth = 2;
        for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 18 * puff, -26 + Math.sin(a) * 18 * puff); ctx.lineTo(Math.cos(a) * 24 * puff, -26 + Math.sin(a) * 24 * puff); ctx.stroke(); }
        ctx.beginPath(); ctx.arc(0, -26, 19 * puff, 0, TAU); ctx.fill();
        if (f.explode) { ctx.fillStyle = '#ff3b30'; ctx.beginPath(); ctx.arc(0, -48, 3 + Math.sin(now * 12) * 1.5, 0, TAU); ctx.fill(); }
        eyes(-7, -30, 7, -30, 5);
        break;
      }
      case 'lion': {
        ctx.lineWidth = 3;
        for (let i = 0; i < 7; i++) { const a = -Math.PI * 0.9 + i * 0.3; ctx.strokeStyle = i % 2 ? '#fff' : f.color; ctx.beginPath(); ctx.moveTo(0, -28); ctx.lineTo(Math.cos(a) * 34, -28 + Math.sin(a) * 34); ctx.stroke(); }
        ctx.fillStyle = f.color;
        ctx.beginPath(); ctx.ellipse(0, -26, 22, 14, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff'; for (const bx of [-8, 4]) ctx.fillRect(bx, -38, 3, 24);
        eyes(-12, -28, -12, -28, 5);
        break;
      }
      case 'ray': {
        const flap = Math.sin(now * 3) * 8;
        ctx.beginPath(); ctx.moveTo(-36, -24 + flap); ctx.quadraticCurveTo(0, -50, 36, -24 + flap); ctx.quadraticCurveTo(0, -10, -36, -24 + flap); ctx.fill();
        ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(0, 0); ctx.stroke();
        eyes(-8, -32, 8, -32, 4);
        break;
      }
      case 'eel': {
        ctx.lineWidth = 16; ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i <= 10; i++) { const yy = -10 - i * 6; const xx = Math.sin(now * 3 + i * 0.7) * 10; i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); }
        ctx.stroke();
        const hxx = Math.sin(now * 3 + 7) * 10;
        if (f.boss) { ctx.fillStyle = '#fff59d'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(hxx - 10 + i * 10, -84, 3, 0, TAU); ctx.fill(); } }
        eyes(hxx - 6, -72, hxx + 6, -72);
        break;
      }
      case 'anemone': {
        ctx.lineWidth = 5; ctx.lineCap = 'round';
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i - 4.5) * 0.2 + Math.sin(now * 1.5 + i) * 0.1; ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(Math.cos(a) * 34, -14 + Math.sin(a) * 34); ctx.stroke(); }
        ctx.fillStyle = '#c2185b'; ctx.beginPath(); ctx.ellipse(0, -10, 22, 12, 0, 0, TAU); ctx.fill();
        eyes(-7, -12, 7, -12, 4);
        break;
      }
      case 'angler': {
        ctx.beginPath(); ctx.ellipse(0, -28, 28, 22, 0, 0, TAU); ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = '#9aa4b0';
        ctx.beginPath(); ctx.moveTo(-8, -48); ctx.quadraticCurveTo(-26, -76, -40, -60); ctx.stroke();
        ctx.fillStyle = `rgba(255,241,118,${0.6 + Math.sin(now * 4) * 0.3})`;
        ctx.beginPath(); ctx.arc(-40, -58, 6, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(-22 + i * 5, -22); ctx.lineTo(-20 + i * 5, -14); ctx.lineTo(-18 + i * 5, -22); ctx.fill(); }
        eyes(-12, -36, -12, -36, 6);
        break;
      }
      case 'shark': {
        ctx.beginPath(); ctx.ellipse(0, -28, 40, 16, 0, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-4, -42); ctx.lineTo(8, -66); ctx.lineTo(16, -40); ctx.fill();
        ctx.beginPath(); ctx.moveTo(36, -28); ctx.lineTo(54, -46); ctx.lineTo(50, -24); ctx.lineTo(56, -10); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(-6, -20, 30, 7, 0, 0, TAU); ctx.fill();
        eyes(-26, -32, -26, -32, 5);
        break;
      }
      case 'octo': {
        ctx.lineWidth = 7; ctx.lineCap = 'round';
        for (let i = 0; i < 8; i++) { const bx = (i - 3.5) * 8; ctx.beginPath(); ctx.moveTo(bx, -24); ctx.quadraticCurveTo(bx * 2 + Math.sin(now * 2 + i) * 8, -8, bx * 2.4, 0); ctx.stroke(); }
        ctx.beginPath(); ctx.ellipse(-16, -44, 18, 22, 0, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.ellipse(16, -44, 18, 22, 0, 0, TAU); ctx.fill();
        eyes(-22, -42, -10, -42, 4); eyes(10, -42, 22, -42, 4);
        break;
      }
      case 'squid': {
        ctx.lineWidth = 9; ctx.lineCap = 'round';
        for (let i = 0; i < 8; i++) { const bx = (i - 3.5) * 10; ctx.beginPath(); ctx.moveTo(bx, -40); ctx.quadraticCurveTo(bx * 2 + Math.sin(now * 2 + i) * 12, -10, bx * 2.6 + Math.sin(now * 2.5 + i) * 10, 0); ctx.stroke(); }
        ctx.beginPath(); ctx.ellipse(0, -80, 40, 52, 0, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-40, -110); ctx.lineTo(0, -150); ctx.lineTo(40, -110); ctx.fill();
        eyes(-15, -72, 15, -72, 9);
        break;
      }
      default:
        ctx.beginPath(); ctx.arc(0, -26, 20, 0, TAU); ctx.fill();
        eyes(-7, -30, 7, -30);
    }
    if (f.frozen > 0) { ctx.fillStyle = 'rgba(185,240,255,0.35)'; ctx.fillRect(-40, -90, 80, 90); }
    ctx.restore();
  }

  _eyes(ctx, x1, y1, x2, y2, r = 6) {
    for (const [x, y] of [[x1, y1], [x2, y2]]) {
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.fillStyle = '#10202c'; ctx.beginPath(); ctx.arc(x - r * 0.25, y, r * 0.55, 0, TAU); ctx.fill();
    }
  }

  // 血條：真正的血量立刻變，白色「殘影」慢慢跟著掉下來
  _hpBar(ctx, x, y, w, v, max, color, key, now) {
    const sm = (this._sm ||= {});
    let d = sm[key];
    if (!d || d.max !== max) d = sm[key] = { v, max, t: now };
    const dt = Math.min(0.1, Math.max(0, now - d.t));
    d.t = now;
    if (v < d.v) d.v = Math.max(v, d.v - Math.max(max * 0.6, 40) * dt);
    else d.v = v;
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(x, y, w, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(x, y, (w * Math.max(0, d.v)) / max, 12);
    ctx.fillStyle = color; ctx.fillRect(x, y, (w * Math.max(0, v)) / max, 12);
    ctx.font = '700 10px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
    ctx.fillText(`${v}/${max}`, x + w / 2, y + 10);
  }

  _drawBoard(ctx, now) {
    for (const rk of this.rocks) {
      ctx.fillStyle = '#4b5a6b';
      ctx.beginPath(); ctx.arc(rk.x, rk.y, rk.r, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.beginPath(); ctx.arc(rk.x - rk.r * 0.3, rk.y - rk.r * 0.3, rk.r * 0.35, 0, TAU); ctx.fill();
    }
    const COL = { n: '#8fd3ff', c: '#ffd84a', r: '#6dff9b', b: '#2b2f38', g: '#ffc93c', d: '#5eead4', k: '#111318' };
    for (const p of this.pegs) {
      if (p.gone) continue;
      if (p.type === 'u') { this._bumperDraw(ctx, p, now); continue; }
      ctx.globalAlpha = p.hit && p.type !== 'b' && !(p.type === 'd' && p.hp > 1) ? 0.35 : 1;
      if (p.type === 't') {
        ctx.fillStyle = `rgba(255,143,208,${0.3 + Math.sin(now * 5) * 0.15})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 9, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ff8fd0';
        ctx.beginPath(); ctx.moveTo(p.x, p.y - 13); ctx.quadraticCurveTo(p.x + 10, p.y, p.x, p.y + 9); ctx.quadraticCurveTo(p.x - 10, p.y, p.x, p.y - 13); ctx.fill();
        continue;
      }
      const col = COL[p.type] || COL.n;
      if (p.type === 'c' || p.type === 'r') {
        ctx.fillStyle = col + '55';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 5 + Math.sin(now * 4) * 1.5, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r + (p.type === 'b' ? 3 : 0), 0, TAU); ctx.fill();
      if (p.type === 'b') {
        ctx.strokeStyle = p.bombHits ? '#ff6b3d' : '#ffb347'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(p.x + 5, p.y - 8); ctx.quadraticCurveTo(p.x + 12, p.y - 16, p.x + 8, p.y - 20); ctx.stroke();
        if (p.bombHits) { ctx.fillStyle = '#ff6b3d'; ctx.beginPath(); ctx.arc(p.x + 8, p.y - 20, 3 + Math.sin(now * 20) * 1.5, 0, TAU); ctx.fill(); }
      } else if (p.type === 'g') {
        ctx.fillStyle = '#8a5a00'; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'center'; ctx.fillText('$', p.x, p.y + 3.5);
      } else if (p.type === 'd') {
        ctx.strokeStyle = '#ccfbf1'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 3, 0, TAU); ctx.stroke();
        if (p.hp > 1) { ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 6, 0, TAU); ctx.stroke(); }
      } else if (p.type === 'k') {
        ctx.fillStyle = 'rgba(255,255,255,0.15)';
        ctx.beginPath(); ctx.arc(p.x + 3, p.y - 3, 4, 0, TAU); ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath(); ctx.arc(p.x - 2.5, p.y - 2.5, 2.5, 0, TAU); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // 貝殼回收桶
    const bx = this.bucket?.x ?? BW / 2, bw = this.bucket?.w ?? 84;
    ctx.fillStyle = 'rgba(255,224,138,0.18)';
    ctx.fillRect(bx - bw / 2, BH - 40, bw, 40);
    ctx.fillStyle = '#f5c98a';
    ctx.beginPath(); ctx.moveTo(bx - bw / 2, BH - 18); ctx.quadraticCurveTo(bx, BH + 14, bx + bw / 2, BH - 18); ctx.lineTo(bx + bw / 2 - 6, BH - 14); ctx.quadraticCurveTo(bx, BH + 4, bx - bw / 2 + 6, BH - 14); ctx.fill();
    ctx.strokeStyle = '#c98b4a'; ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(bx, BH + 2); ctx.lineTo(bx + i * bw / 6, BH - 16); ctx.stroke(); }

    // 潮汐能量條
    const tp = this.tidePct ?? 0;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(16, STRIP + 10, 120, 10);
    ctx.fillStyle = this.tideArmed ? '#f472b6' : tp >= 1 ? `hsl(195,90%,${60 + Math.sin(now * 8) * 15}%)` : '#38bdf8';
    ctx.fillRect(16, STRIP + 10, 120 * (this.tideArmed ? 1 : tp), 10);
    ctx.font = '700 11px system-ui'; ctx.textAlign = 'left'; ctx.fillStyle = '#e0f2fe';
    ctx.fillText(this.tideArmed ? '🌊 潮汐準備好了：這一發 ×2・全體' : tp >= 1 ? '🌊 潮汐能量滿了！按「潮汐」' : '潮汐能量', 16, STRIP + 34);

    ctx.fillStyle = '#d9c08a';
    ctx.beginPath(); ctx.arc(LX, LY - 6, 16, 0, Math.PI); ctx.fill();
    if (this.mode === 'aim' && this.current) {
      const pts = this._preview();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      pts.forEach(([x, y], i) => { if (i % 3 === 0) { ctx.beginPath(); ctx.arc(x, y, 2.6, 0, TAU); ctx.fill(); } });
      this._orb(ctx, LX, LY, this.current.id, 8);
    }
    if (this.mode === 'shoot') for (const b of this.balls) this._orb(ctx, b.x, b.y, this.shot.O.id, b.r);
    // 傷害飛向敵人
    if (this.mode === 'resolve' && this.pending && !this.pending.done && this.foes) {
      const k = Math.min(1, (this.timer || 0) / 0.45);
      const alive = this.foes.filter((f) => f.hp > 0).sort((a, b) => a.pos - b.pos);
      const O = this.shot?.O || {};
      const tg = this.shot?.aoe ? alive : O.target === 'last' ? alive.slice(-1) : O.target === 'lowest' ? [...alive].sort((a, b) => a.hp - b.hp).slice(0, 1) : alive.slice(0, 1);
      const dmg = this.pending.dmg;
      const r = Math.min(26, 8 + Math.sqrt(dmg) * 1.6);
      for (const f of tg) {
        const tx = slotX(f.pos), ty = STRIP - 70;
        const e = k * k * (3 - 2 * k);
        const px = LX + (tx - LX) * e, py = LY + (ty - LY) * e - Math.sin(e * Math.PI) * 120;
        ctx.globalAlpha = 0.35;
        this._orb(ctx, LX + (tx - LX) * e * 0.85, LY + (ty - LY) * e * 0.85 - Math.sin(e * 0.85 * Math.PI) * 120, O.id || 'stone', r * 0.7);
        ctx.globalAlpha = 1;
        this._orb(ctx, px, py, O.id || 'stone', r);
        ctx.font = '900 20px "M PLUS Rounded 1c", system-ui'; ctx.textAlign = 'center';
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,20,40,0.8)'; ctx.strokeText(String(dmg), px, py - r - 4);
        ctx.fillStyle = this.shot?.crit ? '#ffd84a' : '#fff'; ctx.fillText(String(dmg), px, py - r - 4);
      }
    }

    if (this.shot && (this.mode === 'shoot' || this.mode === 'resolve')) {
      const dmg = this.shotDamage();
      ctx.font = '800 24px "M PLUS Rounded 1c", system-ui';
      ctx.textAlign = 'right';
      ctx.fillStyle = this.shot.crit ? '#ffd84a' : '#ffffff';
      ctx.fillText(`${this.shot.crit ? '暴擊 ' : ''}${dmg}`, BW - 16, STRIP + 34);
      const hits = this.shot.hits ?? this.comboHits ?? 0;
      if (hits >= 3) {
        const big = hits >= 40 ? 34 : hits >= 25 ? 30 : hits >= 15 ? 26 : 20;
        ctx.font = `900 ${big}px "M PLUS Rounded 1c", system-ui`;
        ctx.fillStyle = hits >= 40 ? '#f472b6' : hits >= 25 ? '#fb923c' : hits >= 15 ? '#fde047' : '#bae6fd';
        ctx.fillText(`${hits} 連擊`, BW - 16, STRIP + 34 + big + 4);
      }
      const tags = [this.shot.caught && '接住 ×1.5', this.shot.tide && '潮汐 ×2'].filter(Boolean);
      if (tags.length) { ctx.font = '800 14px system-ui'; ctx.fillStyle = '#ffe08a'; ctx.fillText(tags.join('・'), BW - 16, STRIP + 100); }
    }
  }

  _bumperDraw(ctx, p, now) {
    const pulse = p.flash > 0 ? 5 : Math.sin(now * 3 + p.x) * 1.5;
    ctx.fillStyle = p.flash > 0 ? 'rgba(240,171,252,0.55)' : 'rgba(240,171,252,0.2)';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 6 + pulse, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#f0abfc'; ctx.lineWidth = 2;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + now * 0.6;
      ctx.beginPath(); ctx.moveTo(p.x + Math.cos(a) * p.r, p.y + Math.sin(a) * p.r); ctx.lineTo(p.x + Math.cos(a) * (p.r + 6), p.y + Math.sin(a) * (p.r + 6)); ctx.stroke();
    }
    ctx.fillStyle = p.flash > 0 ? '#ffffff' : '#c026d3';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(p.x - 4, p.y - 2, 2.4, 0, TAU); ctx.arc(p.x + 4, p.y - 2, 2.4, 0, TAU); ctx.fill();
  }

  _orb(ctx, x, y, id, r = 8) {
    const O = ORBS[id];
    if (!O) return;
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, 1, x, y, r + 1);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, O.color);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
}
