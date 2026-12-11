// يجرب شكل الرسايل الأربع بدون دسكورد (ما يحتاج توكن)
const { buildMessage } = require('../src/messages');
const now = Math.floor(Date.now() / 1000);
const trail = Array.from({ length: 80 }, (_, k) => [now - 8 + k / 10, 100 + k * 2, 20 + (k > 30 ? Math.min(60, (k - 30) * 3) : 0), 50, k > 30 ? Math.min(60, (k - 30) * 3) : 0, 0]);
const base = { t: now, server: 'abcdef123456', playersInServer: 12 };
const samples = [
  { ...base, type: 'suspicious', id: 'A1B2C3D4', userId: 1, name: 'Roblox', label: '🕊️ طيران', detail: 'معلّق بالهوا 3 ثواني على ارتفاع 40 ستد', action: 'alert', detT: now - 3, trail, money: 5000, level: 3, accountAge: 12 },
  { ...base, type: 'autoban', id: 'E5F6A7B8', userId: 1, name: 'Roblox', label: '⚡ تنقل مفاجئ', detail: 'انتقل 300 ستد بنص ثانية — المرة 3', action: 'ban', banMinutes: 0, detT: now - 1, trail },
  { ...base, type: 'admin', by: 'Nawaf_30000XD', byId: 502490881, action: 'إعطاء فلوس', target: 'Roblox', info: '1000' },
  { ...base, type: 'punish', by: 'alohy9900', byId: 148708446, action: 'تايم اوت 60د', target: 'Roblox', targetId: 1, reason: 'سب', minutes: 60, untilT: now + 3600 },
  { ...base, type: 'punish', by: 'alohy9900', byId: 148708446, action: 'فك باند', target: 'Roblox', targetId: 1 },
];
(async () => {
  for (const e of samples) {
    const m = await buildMessage(e);
    const j = m.embeds[0].toJSON();
    console.log(`\n[${e.type}] ${j.title || j.author?.name}  files=${m.files.length}  thumb=${!!j.thumbnail}`);
    for (const f of j.fields || []) console.log('   -', f.name, ':', f.value.slice(0, 70));
    if (j.description) console.log('   desc:', j.description);
  }
})();
