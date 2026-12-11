// 🧾 أنواع اللوقات + شكل رسايل الدسكورد
const { EmbedBuilder, AttachmentBuilder } = require('discord.js');
const { renderTrailGif } = require('./trail');
const { loadImage } = require('@napi-rs/canvas');

// ------------------------------------------------ أنواع اللوقات
const LOGS = {
  suspicious: { cmd: 'لوق-الشبهة', title: '⚠️ لوق الشبهة', desc: 'تنبيهات الحماية التلقائية (مشكوك فيه) مع فديو الحركة', color: 0xf0a020, env: 'LOG_SUSPICIOUS' },
  admin:      { cmd: 'لوق-الأدمن', title: '🛠️ لوق أوامر الأدمن', desc: 'كل أوامر لوحة الأدمن (ما عدا المراقبة)', color: 0x3c78d8, env: 'LOG_ADMIN' },
  punish:     { cmd: 'لوق-العقوبات', title: '⚖️ لوق عقوبات الأدمن', desc: 'الطرد والتايم اوت والباند وفك الباند من الأدمن', color: 0x9b59b6, env: 'LOG_PUNISH' },
};

// ------------------------------------------------ صور اللاعبين (روبلوكس)
const avatarCache = new Map();
async function avatar(userId) {
  if (!userId || userId < 1) return null;
  const hit = avatarCache.get(userId);
  if (hit && hit.until > Date.now()) return hit.url;
  try {
    const r = await fetch(`https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${userId}&size=150x150&format=Png&isCircular=false`);
    const j = await r.json();
    const url = j?.data?.[0]?.imageUrl || null;
    avatarCache.set(userId, { url, until: Date.now() + 6 * 3600e3 });
    return url;
  } catch { return null; }
}

// صورة الشخصية كاملة (الجسم) من روبلوكس — تنحط داخل الفديو على ارتفاعه الحقيقي
const bodyCache = new Map();
async function bodyAvatar(userId) {
  if (!userId || userId < 1) return { url: null, img: null };
  const hit = bodyCache.get(userId);
  if (hit && hit.until > Date.now()) return hit;
  let url = null, img = null;
  try {
    const r = await fetch(`https://thumbnails.roblox.com/v1/users/avatar?userIds=${userId}&size=150x150&format=Png&isCircular=false`);
    const j = await r.json();
    url = j?.data?.[0]?.imageUrl || null;
    if (url) {
      const b = await fetch(url);
      if (b.ok) img = await loadImage(Buffer.from(await b.arrayBuffer()));
    }
  } catch { /* بدون صورة */ }
  const v = { url, img, until: Date.now() + 6 * 3600e3 };
  bodyCache.set(userId, v);
  return v;
}

const profile = (id, name) => (id ? `[${name}](https://www.roblox.com/users/${id}/profile)` : String(name ?? '-'));
const ts = (t) => `<t:${Math.floor(t)}:F> • <t:${Math.floor(t)}:R>`;
const cut = (s, n = 1000) => { s = String(s ?? '-'); return s.length > n ? s.slice(0, n - 1) + '…' : s || '-'; };
const serverText = (s) => (!s ? 'ستوديو' : s === 'test' ? 'تجربة' : '`' + String(s).slice(0, 8) + '`');

// ------------------------------------------------ بناء الرسايل
async function buildMessage(e) {
  const type = e.type;
  const L = LOGS[type];
  const embed = new EmbedBuilder().setColor(L.color).setTimestamp(new Date((e.t || Date.now() / 1000) * 1000));
  const files = [];

  if (type === 'suspicious' || type === 'autoban') {
    const isBan = type === 'autoban';
    const severe = e.severe === true;
    if (severe) embed.setColor(0xd03030);
    embed
      .setTitle(`${isBan ? '⛔ باند تلقائي' : severe ? '🔴 شبهة خطيرة (شبه مؤكد)' : '⚠️ شبهة'} — ${cut(String(e.label || '').replace(/^🔴\s*/, ''), 80)}`)
      .setDescription(`**اليوزر:** \`${cut(e.name, 40)}\`${e.displayName ? `  •  **الاسم الظاهر:** ${cut(e.displayName, 40)}` : ''}\n${profile(e.userId, 'افتح بروفايله في روبلوكس')}`)
      .addFields(
        { name: 'UserId', value: '`' + e.userId + '`', inline: true },
        { name: 'رقم التنبيه', value: '`' + (e.id || '-') + '`', inline: true },
        { name: isBan ? 'سبب الباند' : 'وش صار', value: cut(e.detail) },
        { name: 'الوقت', value: ts(e.t), inline: false },
      );
    if (isBan) embed.addFields({ name: 'مدة الباند', value: !e.banMinutes ? 'نهائي ⛔' : `${e.banMinutes} دقيقة`, inline: true });
    const extra = [];
    if (e.money != null) extra.push(`💰 ${e.money}`);
    if (e.level != null) extra.push(`⭐ مستوى ${e.level}`);
    if (e.accountAge != null) extra.push(`👶 عمر الحساب ${e.accountAge} يوم`);
    if (extra.length) embed.addFields({ name: 'معلومات', value: extra.join('  •  '), inline: true });
    embed.addFields({ name: 'الخادم', value: `${serverText(e.server)} • ${e.playersInServer ?? '?'} لاعب`, inline: true });
    const body = await bodyAvatar(e.userId);
    const thumb = body.url || await avatar(e.userId);
    if (thumb) embed.setThumbnail(thumb);
    const gif = (() => { try { return renderTrailGif(e.trail, { detT: e.detT, name: e.name, label: e.kind || '', avatar: body.img }); } catch (err) { console.error('GIF:', err.message); return null; } })();
    if (gif) {
      files.push(new AttachmentBuilder(gif, { name: 'evidence.gif' }));
      embed.setImage('attachment://evidence.gif');
      embed.setFooter({ text: 'الفديو = شخصية اللاعب وحركته آخر 8 ثواني من السيرفر (أحمر = بالهوا) • الباند يدوي: لوحة الأدمن ← ⚖️ العقوبات • الإعادة ثلاثية الأبعاد ← 🛡️ الحماية' });
    } else {
      embed.setFooter({ text: 'ما فيه تسجيل حركة لهالتنبيه' });
    }
  } else if (type === 'admin') {
    embed
      .setAuthor({ name: `🛠️ ${e.by}` })
      .setDescription(`**${cut(e.action, 100)}**${e.target ? ` ← ${cut(e.target, 60)}` : ''}${e.info ? `\n${cut(e.info, 800)}` : ''}`)
      .addFields({ name: 'الوقت', value: ts(e.t), inline: true }, { name: 'الخادم', value: serverText(e.server), inline: true });
    const a = await avatar(e.byId);
    if (a) embed.setThumbnail(a);
  } else if (type === 'punish') {
    const act = String(e.action || '');
    const kind = act.startsWith('طرد') ? ['👢 طرد', 0xe67e22]
      : act.startsWith('تايم') ? ['⏱️ تايم اوت', 0xf39c12]
      : act.startsWith('باند') ? ['⛔ باند نهائي', 0xc0392b]
      : act.startsWith('فك') ? ['✅ فك باند', 0x2ecc71]
      : ['✏️ تعديل عقوبة', 0x8e44ad];
    embed.setColor(kind[1]).setTitle(`${kind[0]} — ${cut(e.target, 60)}`)
      .addFields(
        { name: 'اللاعب', value: profile(e.targetId, e.target), inline: true },
        { name: 'الأدمن', value: profile(e.byId, e.by), inline: true },
      );
    if (e.reason) embed.addFields({ name: 'السبب', value: cut(e.reason) });
    if (act.startsWith('تايم') || act.startsWith('تغيير')) {
      if (e.untilT === 0) embed.addFields({ name: 'المدة', value: 'نهائي ⛔', inline: true });
      else if (e.untilT) embed.addFields({ name: 'ينتهي', value: ts(e.untilT), inline: true });
    }
    if (e.info && !e.reason) embed.addFields({ name: 'التفاصيل', value: cut(e.info) });
    else if (act.startsWith('تغيير') && e.info) embed.addFields({ name: 'التغيير', value: cut(e.info) });
    embed.addFields({ name: 'الوقت', value: ts(e.t) });
    const a = await avatar(e.targetId);
    if (a) embed.setThumbnail(a);
  }
  return { embeds: [embed], files };
}

module.exports = { LOGS, buildMessage, avatar };
