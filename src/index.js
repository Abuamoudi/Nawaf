// 🤖 بوت لوقات طريق الحرير
// - يستقبل اللوقات من سيرفرات روبلوكس (POST /roblox/logs) ويرسلها لقنوات الدسكورد
// - 4 لوقات: الشبهة • الباند التلقائي • أوامر الأدمن • عقوبات الأدمن
// - تحدد قناة كل لوق بأمر سلاش داخل القناة نفسها (مثلاً /لوق-الشبهة)

require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const {
  Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder, PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');

const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID, ROBLOX_SECRET } = process.env;
const PORT = Number(process.env.PORT) || 3000;

if (!DISCORD_TOKEN || !CLIENT_ID || !GUILD_ID || !ROBLOX_SECRET) {
  console.error('❌ ناقص بملف .env: DISCORD_TOKEN و CLIENT_ID و GUILD_ID و ROBLOX_SECRET');
  process.exit(1);
}

const { LOGS, buildMessage } = require('./messages');

// ------------------------------------------------ حفظ القنوات (data/channels.json) + احتياط من .env
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'channels.json');
let channels = {};
try { channels = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch { channels = {}; }
function saveChannels() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(channels, null, 2));
}
function channelFor(type) {
  return channels[type] || process.env[LOGS[type].env] || null;
}

// ------------------------------------------------ أوامر السلاش
function buildCommands() {
  const admin = PermissionFlagsBits.Administrator;
  const list = Object.entries(LOGS).map(([, l]) =>
    new SlashCommandBuilder().setName(l.cmd).setDescription(`خلّ ${l.title} يوصل بهالقناة — ${l.desc}`).setDefaultMemberPermissions(admin));
  const choice = (o) => o.setName('النوع').setDescription('أي لوق').setRequired(true)
    .addChoices(...Object.entries(LOGS).map(([k, l]) => ({ name: l.title, value: k })));
  list.push(
    new SlashCommandBuilder().setName('اللوقات').setDescription('وين يروح كل لوق الحين').setDefaultMemberPermissions(admin),
    new SlashCommandBuilder().setName('إلغاء-لوق').setDescription('يوقف لوق (ما يرسل لأي قناة)').setDefaultMemberPermissions(admin).addStringOption(choice),
    new SlashCommandBuilder().setName('تجربة-اللوقات').setDescription('يرسل رسالة تجربة لكل لوق (عشان تتأكد إن كل شي شغال)').setDefaultMemberPermissions(admin),
  );
  return list.map((c) => c.toJSON());
}

async function registerCommands() {
  const rest = new REST({ version: '10' }).setToken(DISCORD_TOKEN);
  await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: buildCommands() });
  console.log('✅ أوامر السلاش انسجلت بالسيرفر');
}

// ------------------------------------------------ الدسكورد
const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once('clientReady', async (c) => {
  console.log(`✅ البوت شغال: ${c.user.tag}`);
  try { await registerCommands(); } catch (e) { console.error('❌ تسجيل الأوامر فشل:', e.message); }
  if (process.env.BOT_AVATAR_URL && !c.user.avatar) c.user.setAvatar(process.env.BOT_AVATAR_URL).then(() => console.log('✅ صورة البوت تغيرت')).catch((e) => console.error('❌ صورة البوت:', e.message));
});

client.on('interactionCreate', async (i) => {
  if (!i.isChatInputCommand()) return;
  const reply = (content) => i.reply({ content, flags: MessageFlags.Ephemeral });
  try {
    const entry = Object.entries(LOGS).find(([, l]) => l.cmd === i.commandName);
    if (entry) {
      const [type, l] = entry;
      // نتأكد إن البوت يقدر يكتب بالقناة
      const perms = i.channel?.permissionsFor?.(i.client.user);
      if (perms && !perms.has(['ViewChannel', 'SendMessages', 'EmbedLinks', 'AttachFiles'])) {
        return reply('❌ ما عندي صلاحية بهالقناة. أعطني: View Channel + Send Messages + Embed Links + Attach Files');
      }
      channels[type] = i.channelId;
      saveChannels();
      return reply(`✅ ${l.title} صار يوصل هنا <#${i.channelId}>`);
    }
    if (i.commandName === 'اللوقات') {
      const lines = Object.entries(LOGS).map(([k, l]) => `${l.title}: ${channelFor(k) ? `<#${channelFor(k)}>` : '— مو محدد'}`);
      return reply(lines.join('\n'));
    }
    if (i.commandName === 'إلغاء-لوق') {
      const type = i.options.getString('النوع');
      delete channels[type];
      saveChannels();
      return reply(`🛑 ${LOGS[type].title} وقف${process.env[LOGS[type].env] ? ' (بس فيه قناة بملف .env، شيلها من هناك بعد)' : ''}`);
    }
    if (i.commandName === 'تجربة-اللوقات') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const now = Math.floor(Date.now() / 1000);
      const demoTrail = Array.from({ length: 80 }, (_, k) => {
        const t = now - 8 + k / 10;
        const up = k > 30 ? Math.min(60, (k - 30) * 3) : 0;
        return [t, 100 + k * 2, 20 + up, 50 + Math.sin(k / 8) * 15, up, 0];
      });
      const base = { t: now, server: 'test', playersInServer: 1, userId: 1, name: 'TestPlayer', displayName: 'تجربة' };
      await handle({ ...base, type: 'suspicious', id: 'TEST1', label: '🕊️ طيران', detail: 'تجربة: معلّق بالهوا 3 ثواني', action: 'alert', detT: now - 3, trail: demoTrail });
      await handle({ ...base, type: 'suspicious', id: 'TEST2', label: '🔴 🕊️ طيران', detail: 'تجربة: معلّق بالهوا 7 ثواني', action: 'alert', severe: true, detT: now - 1, trail: demoTrail });
      await handle({ ...base, type: 'suspicious', id: 'TEST3', label: '💰 فلوس بدون سبب', detail: 'تجربة: جاه 40000 ريال خلال دقيقة (آخر زيادة +40000)', action: 'alert', trail: demoTrail });
      await handle({ ...base, type: 'admin', by: 'Nawaf_30000XD', byId: 502490881, action: 'إعطاء فلوس', target: 'TestPlayer', info: '1000' });
      await handle({ ...base, type: 'punish', by: 'Nawaf_30000XD', byId: 502490881, action: 'تايم اوت 60د', target: 'TestPlayer', targetId: 1, reason: 'تجربة', minutes: 60, untilT: now + 3600 });
      return i.editReply('✅ انرسلت رسالة تجربة لكل لوق محدد (اللي ما له قناة ما يرسل)');
    }
  } catch (e) {
    console.error(e);
    if (i.deferred) i.editReply('❌ صار خطأ').catch(() => {}); else reply('❌ صار خطأ').catch(() => {});
  }
});

async function handle(e) {
  if (!e || !LOGS[e.type]) return;
  const id = channelFor(e.type);
  if (!id) return; // ما حددت قناة لهاللوق
  const ch = await client.channels.fetch(id).catch(() => null);
  if (!ch || !ch.isTextBased()) { console.warn(`⚠️ قناة ${e.type} مو موجودة أو ما أقدر أوصلها`); return; }
  const msg = await buildMessage(e);
  // 🔴 الشبهة الخطيرة: منشن لرتبة الأونر (OWNER_ROLE = اسم الرتبة أو رقمها، الافتراضي Owner)
  if (e.type === 'suspicious' && e.severe === true) {
    const role = await ownerRole(ch.guild);
    if (role) {
      msg.content = `${role} 🔴 شبهة خطيرة — \`${String(e.name || '').slice(0, 40)}\``;
      msg.allowedMentions = { roles: [role.id] };
    }
  }
  await ch.send(msg);
}

let ownerRoleCache = null;
async function ownerRole(guild) {
  if (!guild) return null;
  if (ownerRoleCache && guild.roles.cache.has(ownerRoleCache)) return guild.roles.cache.get(ownerRoleCache);
  const want = String(process.env.OWNER_ROLE || 'Owner').trim();
  const roles = await guild.roles.fetch().catch(() => null);
  if (!roles) return null;
  const norm = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const r = roles.get(want)
    || roles.find((x) => norm(x.name) === norm(want))          // «👑 Owner» بالضبط (بدون الإيموجي)
    || roles.find((x) => x.name.toLowerCase().includes(want.toLowerCase()));
  if (!r) { console.warn(`⚠️ ما لقيت رتبة "${want}" للمنشن`); return null; }
  ownerRoleCache = r.id;
  return r;
}

// طابور: نرسل بالترتيب، والدسكورد.js يتكفل بحدود السرعة
const queue = [];
let working = false;
async function pump() {
  if (working) return;
  working = true;
  while (queue.length) {
    const e = queue.shift();
    try { await handle(e); } catch (err) { console.error('❌ إرسال لوق فشل:', err.message); }
  }
  working = false;
}

// ------------------------------------------------ السيرفر اللي يستقبل من روبلوكس
const app = express();
app.use(express.json({ limit: '1mb' }));
app.get('/', (_, res) => res.send('Silk Road bot ✅'));

function secretOk(given) {
  const a = Buffer.from(String(given || ''));
  const b = Buffer.from(ROBLOX_SECRET);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

app.post('/roblox/logs', (req, res) => {
  if (!secretOk(req.get('X-Secret'))) return res.status(401).json({ ok: false, error: 'bad secret' });
  const events = Array.isArray(req.body?.events) ? req.body.events.slice(0, 20) : [];
  let n = 0;
  for (const e of events) if (e && typeof e === 'object' && LOGS[e.type]) { queue.push(e); n++; }
  while (queue.length > 500) queue.shift(); // لو صار ضغط كبير
  res.json({ ok: true, queued: n });
  pump();
});

app.listen(PORT, () => console.log(`🌐 يستقبل من روبلوكس على البورت ${PORT}  (POST /roblox/logs)`));
client.login(DISCORD_TOKEN).catch((e) => console.error('❌ الدخول للدسكورد فشل (تأكد من DISCORD_TOKEN):', e.message));
