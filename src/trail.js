// 🎞️ يحوّل "مسار الحركة" اللي يرسله السيرفر (آخر 8 ثواني، 10 مرات بالثانية) إلى فديو GIF
// روبلوكس ما يسمح بتصوير شاشة اللاعب، فهذا هو الدليل: شكل الحركة من فوق + الارتفاع عن الأرض + السرعة
// كل عينة: [الوقت, x, y, z, البعد عن الأرض, راكب سيارة 1/0]

const path = require('path');
const { createCanvas, GlobalFonts } = require('@napi-rs/canvas');
const { GIFEncoder, quantize, applyPalette } = require('gifenc');

const FONT_DIR = path.join(path.dirname(require.resolve('dejavu-fonts-ttf/package.json')), 'ttf');
GlobalFonts.registerFromPath(path.join(FONT_DIR, 'DejaVuSans.ttf'), 'DV');
GlobalFonts.registerFromPath(path.join(FONT_DIR, 'DejaVuSans-Bold.ttf'), 'DVB');

const W = 640, H = 362;
const MAP = { x: 12, y: 40, w: 300, h: 288 };
const GR = { x: 330, y: 40, w: 298, h: 160 };
const SP = { x: 330, y: 228, w: 298, h: 100 };
const FRAMES = 50;
const BG = '#14141a', PANEL = '#20202a', GRID = '#30303c', TXT = '#e6e6ee', DIM = '#9090a0';
const GOLD = '#f5c33c', RED = '#ff4d4d', GREEN = '#50e678', YEL = '#ffc83c', BLUE = '#5aa0ff';

function clean(trail) {
  if (!Array.isArray(trail)) return [];
  return trail
    .filter((s) => Array.isArray(s) && s.length >= 5 && s.slice(0, 5).every((n) => typeof n === 'number' && isFinite(n)))
    .map((s) => ({ t: s[0], x: s[1], y: s[2], z: s[3], g: Math.min(s[4], 600), seat: s[5] === 1 }));
}

function lerp(a, b, k) { return a + (b - a) * k; }

function sampleAt(S, t) {
  for (let i = 1; i < S.length; i++) {
    if (S[i].t >= t) {
      const a = S[i - 1], b = S[i];
      const k = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 1;
      return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k), g: lerp(a.g, b.g, k), seat: b.seat, i };
    }
  }
  const l = S[S.length - 1];
  return { ...l, i: S.length - 1 };
}

function speeds(S) {
  // ستد/ثانية بين كل عينتين
  return S.map((s, i) => {
    if (i === 0) return 0;
    const a = S[i - 1];
    const dt = Math.max(0.05, s.t - a.t);
    return Math.hypot(s.x - a.x, s.y - a.y, s.z - a.z) / dt;
  });
}

function colorFor(g) { return g > 10 ? RED : g > 4 ? YEL : GREEN; }

function panel(ctx, r, title) {
  ctx.fillStyle = PANEL;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.fillStyle = DIM;
  ctx.font = '11px DV';
  ctx.fillText(title, r.x + 6, r.y - 6);
}

/**
 * @returns {Buffer|null} GIF
 */
function renderTrailGif(trail, opts = {}) {
  const S = clean(trail);
  if (S.length < 2) return null;
  const t0 = S[0].t, t1 = S[S.length - 1].t, dur = Math.max(0.1, t1 - t0);
  const detT = typeof opts.detT === 'number' ? opts.detT : null;
  const sp = speeds(S);
  const maxSp = Math.max(30, ...sp);
  const maxG = Math.max(15, ...S.map((s) => s.g));

  // حدود الخريطة (من فوق) بنفس المقياس للمحورين
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const s of S) { minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x); minZ = Math.min(minZ, s.z); maxZ = Math.max(maxZ, s.z); }
  const span = Math.max(20, maxX - minX, maxZ - minZ) * 1.15;
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const scale = Math.min(MAP.w, MAP.h) / span;
  const mx = (x) => MAP.x + MAP.w / 2 + (x - cx) * scale;
  const mz = (z) => MAP.y + MAP.h / 2 + (z - cz) * scale;
  const gx = (r, t) => r.x + ((t - t0) / dur) * r.w;
  // الارتفاع: نخلي فوق مساحة للشخصية
  const hy = (g) => GR.y + GR.h - 4 - (g / maxG) * (GR.h - 58);

  // الخلفية الثابتة (ترسم مرة وحدة)
  const base = createCanvas(W, H);
  const b = base.getContext('2d');
  b.fillStyle = BG; b.fillRect(0, 0, W, H);
  b.fillStyle = GOLD; b.font = '15px DVB';
  b.fillText(`${opts.name || 'player'}  —  ${opts.label || 'evidence'}`, 12, 22);
  panel(b, MAP, 'TOP VIEW (path)');
  panel(b, GR, 'SIDE VIEW - HEIGHT ABOVE GROUND (studs)');
  panel(b, SP, 'SPEED (studs/s)');
  // شبكة الخريطة
  b.strokeStyle = GRID; b.lineWidth = 1;
  const gridStep = Math.pow(10, Math.floor(Math.log10(span / 3)));
  for (let gxw = Math.ceil((cx - span / 2) / gridStep) * gridStep; gxw < cx + span / 2; gxw += gridStep) {
    const X = mx(gxw); if (X > MAP.x && X < MAP.x + MAP.w) { b.beginPath(); b.moveTo(X, MAP.y); b.lineTo(X, MAP.y + MAP.h); b.stroke(); }
  }
  for (let gzw = Math.ceil((cz - span / 2) / gridStep) * gridStep; gzw < cz + span / 2; gzw += gridStep) {
    const Y = mz(gzw); if (Y > MAP.y && Y < MAP.y + MAP.h) { b.beginPath(); b.moveTo(MAP.x, Y); b.lineTo(MAP.x + MAP.w, Y); b.stroke(); }
  }
  b.fillStyle = DIM; b.font = '10px DV';
  b.fillText(`grid ${gridStep} studs`, MAP.x + 6, MAP.y + MAP.h - 6);
  // المسار كامل باهت
  b.globalAlpha = 0.35;
  for (let i = 1; i < S.length; i++) {
    b.strokeStyle = colorFor(S[i].g); b.lineWidth = 2;
    b.beginPath(); b.moveTo(mx(S[i - 1].x), mz(S[i - 1].z)); b.lineTo(mx(S[i].x), mz(S[i].z)); b.stroke();
  }
  b.globalAlpha = 1;
  // خطوط الرسوم
  const line = (r, vals, max, color) => {
    b.strokeStyle = color; b.lineWidth = 2; b.beginPath();
    S.forEach((s, i) => { const X = gx(r, s.t), Y = r === GR ? hy(vals[i]) : r.y + r.h - (vals[i] / max) * (r.h - 8); i ? b.lineTo(X, Y) : b.moveTo(X, Y); });
    b.stroke();
    b.fillStyle = DIM; b.font = '10px DV';
    b.fillText(String(Math.round(max)), r.x + r.w - 30, r.y + 12);
  };
  // الأرض تحت (عشان يبان إنه فوقها)
  b.fillStyle = '#4a3b28'; b.fillRect(GR.x, GR.y + GR.h - 4, GR.w, 4);
  // حد "بالهوا" بالرسم
  const hY = hy(10);
  b.strokeStyle = '#663333'; b.setLineDash([4, 4]); b.beginPath(); b.moveTo(GR.x, hY); b.lineTo(GR.x + GR.w, hY); b.stroke(); b.setLineDash([]);
  line(GR, S.map((s) => s.g), maxG, YEL);
  line(SP, sp, maxSp, BLUE);
  // لحظة الكشف
  if (detT !== null && detT >= t0 && detT <= t1) {
    b.strokeStyle = RED; b.lineWidth = 2;
    for (const r of [GR, SP]) { const X = gx(r, detT); b.beginPath(); b.moveTo(X, r.y); b.lineTo(X, r.y + r.h); b.stroke(); }
    const d = sampleAt(S, detT);
    b.beginPath(); b.arc(mx(d.x), mz(d.z), 9, 0, Math.PI * 2); b.stroke();
    b.fillStyle = RED; b.font = '11px DVB'; b.fillText('DETECTED', mx(d.x) + 11, mz(d.z) - 8);
  }
  // البداية
  b.fillStyle = '#ffffff'; b.beginPath(); b.arc(mx(S[0].x), mz(S[0].z), 4, 0, Math.PI * 2); b.fill();
  b.fillStyle = DIM; b.font = '10px DV'; b.fillText('start', mx(S[0].x) + 6, mz(S[0].z) + 4);

  const baseData = b.getImageData(0, 0, W, H);

  // الفريمات
  const gif = GIFEncoder();
  const frame = createCanvas(W, H);
  const f = frame.getContext('2d');
  let palette = null;
  for (let k = 0; k < FRAMES; k++) {
    const t = t0 + (k / (FRAMES - 1)) * dur;
    f.putImageData(baseData, 0, 0);
    const c = sampleAt(S, t);
    // المسار لين اللحظة الحالية
    for (let i = 1; i <= c.i && i < S.length; i++) {
      f.strokeStyle = colorFor(S[i].g); f.lineWidth = 3;
      f.beginPath(); f.moveTo(mx(S[i - 1].x), mz(S[i - 1].z)); f.lineTo(mx(S[i].x), mz(S[i].z)); f.stroke();
    }
    // اللاعب
    f.fillStyle = GOLD; f.beginPath(); f.arc(mx(c.x), mz(c.z), 6, 0, Math.PI * 2); f.fill();
    f.strokeStyle = '#000'; f.lineWidth = 1.5; f.stroke();
    // شخصية اللاعب نفسها على ارتفاعه الحقيقي (من صورة روبلوكس)
    {
      const X = gx(GR, t), Y = hy(c.g);
      if (opts.avatar) {
        const h = 46, w = 46;
        f.save();
        f.beginPath(); f.rect(GR.x, GR.y, GR.w, GR.h); f.clip();
        f.drawImage(opts.avatar, X - w / 2, Y - h + 4, w, h);
        f.restore();
      } else {
        f.fillStyle = GOLD; f.beginPath(); f.arc(X, Y - 6, 6, 0, Math.PI * 2); f.fill();
      }
    }
    // مؤشر الوقت
    f.strokeStyle = '#ffffff'; f.lineWidth = 1;
    for (const r of [GR, SP]) { const X = gx(r, t); f.beginPath(); f.moveTo(X, r.y); f.lineTo(X, r.y + r.h); f.stroke(); }
    // الحالة
    const curSp = sp[Math.min(c.i, sp.length - 1)];
    const near = detT !== null && Math.abs(t - detT) < 0.6;
    f.fillStyle = near ? RED : TXT; f.font = '12px DVB';
    f.fillText(`t ${(t - t0).toFixed(1)}/${dur.toFixed(1)}s   height ${Math.round(c.g)}   speed ${Math.round(curSp)}   ${c.seat ? 'IN CAR' : 'ON FOOT'}${near ? '   << DETECTED' : ''}`,
      12, H - 10);

    const { data } = f.getImageData(0, 0, W, H);
    if (!palette) palette = quantize(data, 128); // لوحة ألوان وحدة لكل الفريمات (أسرع + بدون وميض)
    const index = applyPalette(data, palette);
    gif.writeFrame(index, W, H, { palette: k === 0 ? palette : undefined, delay: k === FRAMES - 1 ? 1500 : 110 });
  }
  gif.finish();
  return Buffer.from(gif.bytes());
}

module.exports = { renderTrailGif };
