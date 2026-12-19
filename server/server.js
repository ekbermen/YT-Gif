const http=require('http'),fs=require('fs'),path=require('path');
const {WebSocketServer}=require('ws');
const PORT=process.env.PORT||8080;
const COL=['#ff4d4d','#4da6ff','#4dff88','#ffd24d'];
const GAMES=[['quiz','Bilgi Yarışması'],['pen','Penaltı'],['car','Araba Yarışı'],['tap','Hızlı Tık']];
const QS=[
["Türkiye'nin başkenti neresidir?",["İstanbul","Ankara","İzmir","Bursa"],1],
["Dünyanın en büyük okyanusu hangisidir?",["Atlas","Hint","Pasifik","Arktik"],2],
["Bir futbol takımı sahada kaç kişiyle oynar?",["9","10","11","12"],2],
["7 x 8 kaçtır?",["54","56","58","64"],1],
["Güneş sistemindeki en büyük gezegen?",["Satürn","Jüpiter","Neptün","Mars"],1],
["Hangisi bir sebzedir?",["Elma","Armut","Havuç","Kiraz"],2],
["İstanbul Boğazı hangi denizleri birbirine bağlar?",["Karadeniz-Marmara","Ege-Akdeniz","Marmara-Ege","Karadeniz-Akdeniz"],0],
["Suyun kimyasal formülü nedir?",["CO2","H2O","O2","NaCl"],1],
["Mona Lisa tablosunu kim yapmıştır?",["Michelangelo","Da Vinci","Picasso","Van Gogh"],1],
["Nil nehri hangi kıtadadır?",["Asya","Afrika","Avrupa","Amerika"],1],
["Üçgenin iç açıları toplamı kaç derecedir?","90 180 270 360".split(' '),1],
["Ay'a ilk ayak basan insan kimdir?",["Yuri Gagarin","Neil Armstrong","Alan Shepard","Michael Collins"],1],
["Türkiye'nin en yüksek dağı hangisidir?",["Erciyes","Uludağ","Ağrı","Palandöken"],2]
];
const page=n=>fs.readFileSync(path.join(__dirname,n));
const srv=http.createServer((q,r)=>{
  const u=q.url.split('?')[0];
  if(u==='/ping'){r.end('ok');return}
  const h={'Content-Type':'text/html; charset=utf-8'};
  if(u==='/tv'){r.writeHead(200,h);r.end(page('tv.html'));return}
  if(u==='/kol'){r.writeHead(200,h);r.end(page('kol.html'));return}
  r.writeHead(200,h);
  r.end('<meta name=viewport content="width=device-width"><body style="background:#111;color:#fff;font:26px sans-serif;text-align:center;padding:40px"><h1>GSTV</h1><p><a href=/tv style=color:#6f6>/tv</a> &nbsp; <a href=/kol style=color:#6f6>/kol</a></p>');
});
const wss=new WebSocketServer({server:srv,path:'/ws'});
const players=[null,null,null,null];
const tvs=new Set();
let G={m:'menu'};
let lastPush=0;
const now=()=>Date.now();
const act=()=>players.map((p,i)=>p?i:-1).filter(i=>i>=0);
const rnd3=()=>Math.floor(Math.random()*3);
const shuf=a=>a.map(v=>[Math.random(),v]).sort((x,y)=>x[0]-y[0]).map(v=>v[1]);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function pk(){
  const a=act();
  if(G.m!=='pen'||a.length<2)return -1;
  const s=G.seq[G.k];
  return a[(a.indexOf(s)+1)%a.length];
}
function GV(){
  const t=now(),el=t-(G.st||t);
  if(G.m==='menu')return {list:GAMES.map(g=>g[1])};
  if(G.m==='quiz'){
    const q=G.o[G.i],an={};
    act().forEach(s=>{an[s]=G.an[s]!==undefined});
    return {i:G.i,tot:G.o.length,q:q[0],opts:q[1],ph:G.ph,left:Math.max(0,10-el/1000),an:an,ok:G.ph==='rev'?q[2]:-1};
  }
  if(G.m==='pen'){
    const rev=G.ph==='res';
    return {k:G.k,tot:G.seq.length,sh:G.seq[G.k],kp:pk(),ph:G.ph,left:Math.max(0,6-el/1000),shot:rev?G.cs:-1,keep:rev?G.ck:-1,goal:G.goal,cs:G.cs!==null,ck:G.ck!==null};
  }
  if(G.m==='car')return {ph:G.ph,cnt:Math.max(0,3.5-el/1000),c:G.c,win:G.win===undefined?null:G.win};
  if(G.m==='tap')return {ph:G.ph,cnt:Math.max(0,3.5-el/1000),left:Math.max(0,10-el/1000),n:G.n};
  if(G.m==='res')return {sc:G.sc};
  return {};
}
function push(){
  lastPush=now();
  const pl=players.map((p,i)=>p?{n:p.n,s:p.s,c:COL[i]}:null);
  const j=JSON.stringify({m:G.m,pl:pl,g:GV()});
  wss.clients.forEach(c=>{if(c.readyState===1)c.send(j)});
}
function sendTR(c){
  if(G.m==='car'&&c.readyState===1)c.send(JSON.stringify({t:'tr',tr:G.tr}));
}
function finish(sc){
  act().forEach(s=>{sc[s]=sc[s]||0;players[s].s+=sc[s]});
  G={m:'res',sc:sc};
  push();
}
function start(g){
  const a=act();
  if(!a.length)return;
  const t=now();
  if(g==='quiz'){
    G={m:'quiz',i:0,o:shuf(QS).slice(0,8),ph:'ask',st:t,an:{},sc:{}};
  }else if(g==='pen'){
    const seq=[];
    for(let r=0;r<3;r++)a.forEach(s=>seq.push(s));
    G={m:'pen',seq:seq,k:0,ph:'pick',st:t,cs:null,ck:null,sc:{}};
  }else if(g==='car'){
    const tr=[];
    for(let y=300;y<4000;y+=100){
      tr.push({y:y,x:.15+Math.random()*.7});
      if(Math.random()<.5)tr.push({y:y+40,x:.15+Math.random()*.7});
    }
    G={m:'car',tr:tr,st:t,ph:'count',c:{}};
    a.forEach(s=>{G.c[s]={x:.5,d:0,stun:0,v:0,fin:0,in:0,h:{}}});
    tvs.forEach(sendTR);
  }else if(g==='tap'){
    G={m:'tap',st:t,ph:'count',n:{}};
    a.forEach(s=>{G.n[s]=0});
  }else return;
  push();
}
setInterval(()=>{
  const t=now(),a=act();
  if(G.m!=='menu'&&G.m!=='res'&&!a.length){G={m:'menu'};push();return}
  if(G.m==='quiz'){
    const el=t-G.st;
    if(G.ph==='ask'){
      if(el>10000||a.every(s=>G.an[s]!==undefined)){
        const q=G.o[G.i];
        a.forEach(s=>{
          const x=G.an[s];
          if(x&&x.v===q[2])G.sc[s]=(G.sc[s]||0)+Math.max(300,1000-Math.round(x.t/10));
        });
        G.ph='rev';G.st=t;push();
      }
    }else if(el>3000){
      if(++G.i>=G.o.length)finish(G.sc);
      else{G.ph='ask';G.st=t;G.an={};push()}
    }
  }else if(G.m==='pen'){
    const s=G.seq[G.k],k=pk(),el=t-G.st;
    if(G.ph==='pick'){
      if(el>6000||(G.cs!==null&&(k<0||G.ck!==null))){
        if(G.cs===null)G.cs=rnd3();
        if(G.ck===null)G.ck=rnd3();
        G.goal=G.cs!==G.ck;
        if(G.goal)G.sc[s]=(G.sc[s]||0)+1;
        else if(k>=0)G.sc[k]=(G.sc[k]||0)+1;
        G.ph='res';G.st=t;push();
      }
    }else if(el>2800){
      if(++G.k>=G.seq.length)finish(G.sc);
      else{G.ph='pick';G.st=t;G.cs=null;G.ck=null;push()}
    }
  }else if(G.m==='car'){
    const el=t-G.st;
    if(G.ph==='count'){
      if(el>3500){G.ph='go';G.st=t}
    }else if(G.ph==='go'){
      let all=true;
      for(const s in G.c){
        const c=G.c[s];
        if(c.fin)continue;
        all=false;
        c.x=Math.min(.9,Math.max(.1,c.x+c.in*.9*.05));
        if(c.stun>0){c.stun-=.05;c.v=0}else c.v=Math.min(130,c.v+90*.05);
        c.d+=c.v*.05;
        for(const o of G.tr){
          if(!c.h[o.y]&&Math.abs(o.y-c.d)<14&&Math.abs(o.x-c.x)<.11){c.h[o.y]=1;c.stun=1;c.v=0}
        }
        if(c.d>=4000){c.fin=t-G.st;c.d=4000;if(G.win===undefined)G.win=s}
      }
      if(all||el>70000){
        const sc={};
        for(const s in G.c)sc[s]=Math.round(G.c[s].d/10)+(s===G.win?100:0);
        finish(sc);
        return;
      }
    }
  }else if(G.m==='tap'){
    const el=t-G.st;
    if(G.ph==='count'){
      if(el>3500){G.ph='go';G.st=t}
    }else if(el>10000){
      const sc={};
      for(const s in G.n)sc[s]=G.n[s];
      finish(sc);
      return;
    }
  }
  if(G.m==='car'||G.m==='tap'||t-lastPush>250)push();
},50);
setInterval(()=>{wss.clients.forEach(c=>{try{c.ping()}catch(e){}})},25000);
wss.on('connection',ws=>{
  ws.on('message',d=>{
    let m;
    try{m=JSON.parse(d)}catch(e){return}
    if(m.t==='tv'){tvs.add(ws);sendTR(ws);push();return}
    if(m.t==='join'){
      let s=ws.slot!==undefined?ws.slot:players.findIndex(p=>!p);
      if(s<0){ws.send(JSON.stringify({full:1}));return}
      ws.slot=s;
      players[s]={ws:ws,n:String(m.n||'Oyuncu').slice(0,12),s:players[s]?players[s].s:0};
      ws.send(JSON.stringify({you:s}));
      push();
      return;
    }
    const s=ws.slot;
    if(s===undefined)return;
    if(m.t==='pick'&&G.m==='menu'){if(GAMES[m.g])start(GAMES[m.g][0])}
    else if(m.t==='menu'&&G.m==='res'){G={m:'menu'};push()}
    else if(m.t==='a'&&G.m==='quiz'&&G.ph==='ask'&&G.an[s]===undefined){G.an[s]={v:clamp(m.v|0,0,3),t:now()-G.st};push()}
    else if(m.t==='d'&&G.m==='pen'&&G.ph==='pick'){
      if(s===G.seq[G.k]&&G.cs===null)G.cs=clamp(m.v|0,0,2);
      else if(s===pk()&&G.ck===null)G.ck=clamp(m.v|0,0,2);
      push();
    }
    else if(m.t==='s'&&G.m==='car'&&G.c[s])G.c[s].in=clamp(+m.v||0,-1,1);
    else if(m.t==='tap'&&G.m==='tap'&&G.ph==='go'&&G.n[s]!==undefined)G.n[s]++;
  });
  ws.on('close',()=>{
    tvs.delete(ws);
    const s=ws.slot;
    if(s!==undefined&&players[s]&&players[s].ws===ws){
      players[s]=null;
      if(!act().length)G={m:'menu'};
      push();
    }
  });
});
srv.listen(PORT,'0.0.0.0',()=>console.log('GSTV '+PORT));
