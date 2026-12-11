const { renderTrailGif } = require('/home/claude/silkroad-bot/src/trail.js');
const { SlashCommandBuilder } = require('discord.js');
for (const n of ['لوق-الشبهة','لوق-الباند','لوق-الأدمن','لوق-العقوبات','اللوقات','إلغاء-لوق','تجربة-اللوقات']) {
  new SlashCommandBuilder().setName(n).setDescription('x').toJSON();
}
console.log('command names OK');
const now = 1765450000;
// realistic: walk, then client-teleport, then hover (fly)
const tr = []; let x=0,y=20,z=0;
for (let k=0;k<80;k++){ const t=now-8+k/10; if(k<25){x+=2.4} else if(k==25){z+=90} else if(k<40){x+=1;y+=4} else {x+=0.6}
 const g = Math.max(0, y-20); tr.push([t,+x.toFixed(1),+y.toFixed(1),+z.toFixed(1),+g.toFixed(1),0]); }
const t0=Date.now(); const buf = renderTrailGif(tr,{detT: now-3, name:'Hacker123', label:'fly'});
require('fs').writeFileSync('/tmp/evidence.gif', buf); console.log('gif', buf.length, 'bytes in', Date.now()-t0,'ms');
