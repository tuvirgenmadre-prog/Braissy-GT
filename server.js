const http=require('http'),fs=require('fs'),path=require('path'),{WebSocketServer}=require('ws');
const PORT=process.env.PORT||3000,PUB=path.join(__dirname,'public'),MAXP=5;
const MIME={'.html':'text/html; charset=utf-8','.json':'application/json','.png':'image/png'};
const srv=http.createServer((q,s)=>{
 let u;try{u=decodeURIComponent(new URL(q.url,'http://x').pathname)}catch{s.writeHead(400);return s.end()}
 const f=path.join(PUB,path.normalize(u==='/'?'/index.html':u));
 if(!f.startsWith(PUB)){s.writeHead(403);return s.end()}
 fs.readFile(f,(e,d)=>{
  if(e){s.writeHead(404);return s.end('No encontrado')}
  s.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});s.end(d)})});
const wss=new WebSocketServer({server:srv}),rooms=new Map();let nid=1;
const send=(w,o)=>w.readyState===1&&w.send(JSON.stringify(o));
const info=r=>({t:'players',host:r.host,players:r.p.map(p=>({id:p.id,n:p.n,c:p.c}))});
const clean=n=>String(n||'').replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,16);
function leave(ws){
 const r=ws.room;if(!r)return;ws.room=null;r.p=r.p.filter(p=>p.ws!==ws);
 if(!r.p.length)rooms.delete(r.code);
 else{if(r.host===ws.id)r.host=r.p[0].id;r.p.forEach(p=>send(p.ws,info(r)))}}
wss.on('connection',ws=>{
 ws.alive=true;ws.on('pong',()=>ws.alive=true);
 ws.on('message',raw=>{
  let m;try{m=JSON.parse(raw)}catch{return}
  if(m.t==='create'||m.t==='join'){
   const name=clean(m.n);if(!name)return send(ws,{t:'err',msg:'Escribe tu nombre de usuario'});
   leave(ws);let r,code=String(m.code||'').trim();
   if(m.t==='create'){
    if(code&&!/^\d{4}$/.test(code))return send(ws,{t:'err',msg:'El código son 4 números'});
    if(!code){do{code=String(Math.floor(Math.random()*10000)).padStart(4,'0')}while(rooms.has(code))}
    else if(rooms.has(code))return send(ws,{t:'err',msg:'Ese código ya está en uso, prueba con otro'});
    r={code,p:[],host:0};rooms.set(code,r)}
   else{
    r=rooms.get(code);
    if(!r)return send(ws,{t:'err',msg:'No existe ninguna sala con ese código'});
    if(r.p.length>=MAXP)return send(ws,{t:'err',msg:'Sala llena (máx. '+MAXP+')'})}
   ws.id=nid++;ws.room=r;
   r.p.push({id:ws.id,ws,n:name,c:(m.c|0)%5});
   if(m.t==='create')r.host=ws.id;
   send(ws,{t:'room',code:r.code,id:ws.id});
   r.p.forEach(p=>send(p.ws,info(r)));return}
  const r=ws.room;if(!r)return;
  if(m.t==='start'&&ws.id===r.host){
   const order=r.p.map(p=>p.id);
   r.p.forEach(p=>send(p.ws,{t:'start',ti:m.ti|0,li:m.li|0,order}))}
  else if(m.t==='s')r.p.forEach(p=>p.ws!==ws&&send(p.ws,{t:'s',id:ws.id,T:m.T,x:m.x,v:m.v}))});
 ws.on('close',()=>leave(ws))});
setInterval(()=>wss.clients.forEach(w=>{if(!w.alive)return w.terminate();w.alive=false;w.ping()}),25000);
srv.listen(PORT,()=>console.log('Kart World online en http://localhost:'+PORT));
