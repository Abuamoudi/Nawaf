# بوت لوقات طريق الحرير

يستقبل اللوقات من سيرفرات روبلوكس ويرسلها لقنوات الدسكورد (الشبهة • الباند التلقائي • أوامر الأدمن • عقوبات الأدمن).

التشغيل السريع:

```bash
npm install
cp .env.example .env   # عبّي DISCORD_TOKEN و CLIENT_ID و GUILD_ID و ROBLOX_SECRET
npm start
```

بعدين بالدسكورد اكتب داخل كل قناة: `/لوق-الشبهة` • `/لوق-الباند` • `/لوق-الأدمن` • `/لوق-العقوبات`
وجرب بـ `/تجربة-اللوقات`. الشرح الكامل بالمستند المرفق مع الرسالة.

بروبلوكس: `ServerStorage ← AntiCheatConfig` → `BOT_URL` (رابط البوت) و `BOT_SECRET` (نفس ROBLOX_SECRET)، وشغّل Allow HTTP Requests.
