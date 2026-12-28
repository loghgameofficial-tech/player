const $=id=>document.getElementById(id),au=new Audio(),HZ=[60,230,910,3600,14000];
const PRE={Flat:[0,0,0,0,0],Rock:[5,2.5,-1,2.5,4.5],Pop:[-1,2,4.5,2,-1],Bass:[6,4,0,0,0]};
const MIME={mp3:'audio/mpeg',flac:'audio/flac',m4a:'audio/mp4',aac:'audio/aac',wav:'audio/wav',ogg:'audio/ogg'};
const NOART='Неизвестный исполнитель';
const save=(k,v)=>localStorage.setItem(k,JSON.stringify(v)),get=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};
let db,all=[],q=[],i=0,shuf=get('shuf',false),rep=get('rep',0),url,drag=false,resume=0,ctx,filters=[];
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const store=m=>db.transaction('t',m).objectStore('t');
const fmt=s=>isFinite(s)?Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'):'0:00';
const fill=el=>el.style.setProperty('--p',(el.value-el.min)/((el.max||100)-el.min)*100+'%');

// уменьшаем обложки: быстрее листать и меньше памяти
async function thumb(blob){
  if(!blob)return null;
  const u=URL.createObjectURL(blob),im=new Image();
  try{await new Promise((ok,no)=>{im.onload=ok;im.onerror=no;im.src=u});const s=Math.min(im.width,im.height),c=document.createElement('canvas');c.width=c.height=Math.min(480,s);
    c.getContext('2d').drawImage(im,(im.width-s)/2,(im.height-s)/2,s,s,0,0,c.width,c.height);
    return c.toDataURL('image/jpeg',.85)}
  catch{return null}finally{URL.revokeObjectURL(u)}
}
async function record(file,id){
  const t=await readTags(file).catch(()=>({})),name=file.name.replace(/\.\w+$/,'').replace(/_/g,' ');
  const m=name.replace(/^\d{1,3}[.)\s-]+\s*/,'').split(/\s+[-–—]\s+/); // «Исполнитель - Название»
  return{v:3,id,file,title:t.title||(m.length>1?m.slice(1).join(' - '):m[0]),artist:t.artist||(m.length>1?m[0]:NOART),
    album:t.album||'Без альбома',track:t.track||0,rate:t.rate,pic:await thumb(t.pic),ext:file.name.split('.').pop().toLowerCase()};
}

const picURL=t=>typeof t?.pic=='string'?t.pic:'';
const DISC='<svg viewBox="-50 -50 100 100"><circle r="49" style="fill:#151515"/>'+[0,1,2,3,4,5,6,7].map(k=>`<circle r="${48-k*3.7}" style="fill:none;stroke:#383838;stroke-width:.6"/>`).join('')+'<circle r="17" style="fill:#fff"/><circle r="2" style="fill:#000"/></svg>';
function sleeve(el,t){
  if(!el.firstChild)el.innerHTML=DISC+'<b></b>';
  const b=el.lastChild,u=picURL(t);b.style.backgroundImage=u?`url(${u})`:'';b.textContent=u?'':'♪';
}

function show(){
  const t=q[i];sleeve($('cover'),t);
  $('count').textContent=all.length?all.length+' тр.':'';
  if(!t)return;
  $('title').textContent=t.title;$('artist').textContent=t.artist;info();
  if('mediaSession'in navigator)navigator.mediaSession.metadata=new MediaMetadata({title:t.title,artist:t.artist,album:t.album,artwork:t.pic?[{src:picURL(t),sizes:'480x480',type:'image/jpeg'}]:[]});
}
function info(){
  const t=q[i],d=au.duration;
  $('info').textContent=t?[t.ext.toUpperCase(),d&&isFinite(d)&&Math.round(t.file.size*8/d/1000)+' kbps',t.rate&&t.rate/1000+' kHz'].filter(Boolean).join(' • '):'';
}
function load(n,play){
  if(!q.length)return;i=(n+q.length)%q.length;const t=q[i];
  URL.revokeObjectURL(url);url=URL.createObjectURL(new Blob([t.file],{type:MIME[t.ext]||t.file.type}));
  au.src=url;show();save('last',{id:t.id,pos:0});
  if(play)start();
}
const start=()=>{if(eq.on)graph();ctx?.resume();au.play().catch(()=>{})};
const toggle=()=>{if(q.length)au.paused?start():au.pause()};
function step(d,auto){
  if(auto&&rep==0&&!shuf&&i==q.length-1)return load(0,false);
  load(shuf&&q.length>1?(i+1+Math.floor(Math.random()*(q.length-1)))%q.length:i+d,true);
}
function modes(){$('shuf').className=shuf?'on':'';$('rep').className=rep?'on':'';$('one').textContent=rep==2?'1':'';au.loop=rep==2}

au.onplay=()=>$('pp').setAttribute('d','M6 5h4v14H6zM14 5h4v14h-4z');
au.onpause=()=>{$('pp').setAttribute('d','M8 5v14l11-7z');q[i]&&save('last',{id:q[i].id,pos:au.currentTime})};
au.onended=()=>step(1,true);
au.onloadedmetadata=()=>{if(resume){au.currentTime=resume;resume=0}$('total').textContent=fmt(au.duration);info()};
au.ontimeupdate=()=>{if(drag||document.hidden)return;$('time').textContent=fmt(au.currentTime);$('seek').value=au.duration?au.currentTime/au.duration*1000:0;fill($('seek'))};
au.onerror=()=>{if(au.src)$('info').textContent='iPhone не может открыть этот файл'};
$('seek').oninput=e=>{drag=true;fill(e.target);$('time').textContent=fmt(e.target.value/1000*au.duration)};
$('seek').onchange=e=>{drag=false;if(au.duration)au.currentTime=e.target.value/1000*au.duration};
$('play').onclick=toggle;$('next').onclick=()=>step(1);$('prev').onclick=()=>au.currentTime>3?au.currentTime=0:step(-1);
$('shuf').onclick=()=>{save('shuf',shuf=!shuf);modes()};$('rep').onclick=()=>{save('rep',rep=(rep+1)%3);modes()};
if('mediaSession'in navigator)for(const[a,f]of Object.entries({play:start,pause:()=>au.pause(),nexttrack:()=>step(1),previoustrack:()=>step(-1),seekto:d=>au.currentTime=d.seekTime}))try{navigator.mediaSession.setActionHandler(a,f)}catch{}

async function add(e){
  const files=[...e.target.files];e.target.value='';close();
  const dirOf=f=>(f.webkitRelativePath||'').split('/').slice(0,-1).join('/');
  const songs=files.filter(f=>MIME[f.name.split('.').pop().toLowerCase()]),art=new Map();
  for(const f of files)if(/\.(jpe?g|png)$/i.test(f.name)&&!art.has(dirOf(f)))art.set(dirOf(f),await thumb(f));
  let n=0;
  for(const f of songs){
    $('artist').textContent=`Добавляю ${++n} из ${songs.length}`;
    const r=await record(f,f.name+f.size),d=dirOf(f);
    r.pic||=art.get(d)||null;if(d&&r.album=='Без альбома')r.album=d.split('/').pop();
    const parts=d.split('/');if(r.artist==NOART&&parts.length>1)r.artist=parts[parts.length-2];
    try{await req(store('readwrite').put(r))}catch{alert('Не хватает места: '+f.name);break}
  }
  const one=art.values().next().value; // только картинка: обложка текущему альбому
  if(!songs.length&&one&&q[i])for(const t of all.filter(t=>t.album==q[i].album)){t.pic=one;await req(store('readwrite').put(t))}
  await refresh();
  if(!songs.length&&!one)alert('Музыка не найдена');
}
$('files').onchange=$('files2').onchange=$('dir').onchange=add;
if(!('webkitdirectory'in $('dir')))$('dirlab').hidden=true;

// настройки: удаление
async function remove(list){
  const ids=new Set(list.map(t=>t.id)),cur=q[i]?.id;
  for(const id of ids)await req(store('readwrite').delete(id));
  if(ids.has(cur)){au.pause();au.removeAttribute('src');au.load();q=[];i=0;save('last',null)}
  all=all.filter(t=>!ids.has(t.id));q=q.filter(t=>!ids.has(t.id));
  if(!q.length){q=all;if(all.length)load(0,false)}else i=Math.max(0,q.findIndex(t=>t.id==cur));
  if(!all.length){$('title').textContent='Нет треков';$('artist').textContent='Нажмите + и выберите музыку';$('info').textContent='';$('total').textContent=$('time').textContent='0:00';$('seek').value=0;fill($('seek'));$('cover').lastChild.style.backgroundImage=''}
  show();manage();
}
function row(title,sub,list,bold){
  const d=document.createElement('div'),s=document.createElement('span'),m=document.createElement('small'),b=document.createElement('button');
  d.className='item';s.textContent=title;m.textContent=sub;s.append(m);if(bold)s.style.fontWeight=700;b.textContent='✕';b.className='g';b.ariaLabel='Удалить';
  b.onclick=()=>confirm(`Удалить «${title}» из плеера?`)&&remove(list);
  const e=document.createElement('button');e.textContent='✎';e.className='g';e.ariaLabel='Исполнитель';
  e.onclick=async()=>{const v=prompt('Исполнитель',list[0].artist);if(v?.trim())await change(list,{artist:v.trim()})};
  d.append(s,e);
  if(bold){const l=document.createElement('label'),f=document.createElement('input');l.className='act cov';l.textContent='Обложка';f.type='file';f.accept='image/*';f.hidden=true;
    f.onchange=async()=>{const p=f.files[0]&&await thumb(f.files[0]);p?await change(list,{pic:p}):alert('Картинка не открылась')};l.append(f);d.append(l)}
  d.append(b);return d;
}
async function change(list,data){
  for(const t of list){Object.assign(t,data);await req(store('readwrite').put(t))}
  show();manage();
}
function manage(){
  const map=new Map();all.forEach(t=>map.has(t.album)?map.get(t.album).push(t):map.set(t.album,[t]));
  $('manage').replaceChildren(...[...map].flatMap(([n,s])=>[row(n,`альбом, ${s.length} тр.${s.some(t=>t.pic)?'':' • нет обложки'}`,s,true),...s.map(t=>row(t.title,t.artist,[t]))]));
  $('used').textContent=all.length?`${all.length} тр. • ${Math.round(all.reduce((n,t)=>n+t.file.size,0)/1048576)} МБ`:'Музыки пока нет';
  $('wipe').hidden=!all.length;
}
$('setb').onclick=()=>{manage();$('set').classList.add('open')};
$('wipe').onclick=()=>confirm('Удалить всю музыку из плеера?')&&remove([...all]);

async function refresh(){
  all=await req(store('readonly').getAll());
  for(let k=0;k<all.length;k++)if(all[k].v!=3){ // перечитываем теги ранее добавленной музыки
    $('artist').textContent=`Обновляю ${k+1} из ${all.length}`;
    const old=all[k],r=await record(old.file,old.id);if(r.album=='Без альбома')r.album=old.album;if(r.artist==NOART)r.artist=old.artist;r.pic||=typeof old.pic=='string'?old.pic:await thumb(old.pic);all[k]=r;await req(store('readwrite').put(all[k]));
  }
  all.sort((a,b)=>a.album.localeCompare(b.album)||a.track-b.track||a.file.name.localeCompare(b.file.name,undefined,{numeric:true}));
  if(!all.length)return show();
  if(au.paused){
    const last=get('last');q=all;const k=all.findIndex(t=>t.id==last?.id);
    load(Math.max(k,0),false);resume=k<0?0:last.pos;
  }else{const id=q[i].id;q=all;i=all.findIndex(t=>t.id==id);show()}
}

// ящик с пластинками
function pick(name,songs){
  $('alb').textContent=name;
  $('who').textContent=new Set(songs.map(t=>t.artist)).size>1?'Разные исполнители':songs[0].artist;
  $('list').replaceChildren(...songs.map((t,j)=>{const li=document.createElement('li'),s=document.createElement('small');li.textContent=t.title;s.textContent=t.artist;li.append(s);if(t.id==q[i]?.id)li.className='on';li.onclick=()=>{q=songs;load(j,true);close()};return li}));
}
$('openl').onclick=()=>{
  if(!all.length)return;
  const map=new Map();all.forEach(t=>map.has(t.album)?map.get(t.album).push(t):map.set(t.album,[t]));
  const albums=[...map],crate=$('crate');let cur=-1,frame=0;
  const select=k=>{if(k==cur)return;crate.children[cur]?.classList.remove('on');cur=k;crate.children[k].classList.add('on');pick(...albums[k])};
  crate.replaceChildren(...albums.map(([name,s],k)=>{const d=document.createElement('div');d.className='v';sleeve(d,s.find(t=>t.pic)||s[0]);d.onclick=()=>{select(k);crate.scrollTo({left:k*240,behavior:'smooth'})};return d}));
  $('lib').classList.add('open');
  const k=Math.max(0,albums.findIndex(a=>a[0]==q[i]?.album));
  select(k);crate.scrollLeft=k*240;
  crate.onscroll=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;const step=crate.children[0].offsetWidth+24;select(Math.max(0,Math.min(albums.length-1,Math.round(crate.scrollLeft/step))))})};
};

// эквалайзер
let eq=get('eq3',{on:false,p:'Flat',g:[0,0,0,0,0],bass:0}),pre;
function graph(){
  if(ctx)return;
  ctx=new(window.AudioContext||window.webkitAudioContext)();pre=ctx.createGain();ctx.createMediaElementSource(au).connect(pre);
  let node=pre;
  filters=[...HZ,100].map((hz,k)=>{const f=ctx.createBiquadFilter();f.type=k==0||k==5?'lowshelf':k==4?'highshelf':'peaking';f.frequency.value=hz;f.Q.value=1;node.connect(f);node=f;return f});
  node.connect(ctx.destination);apply();
}
function curve(){
  const c=$('curve').getContext('2d'),w=640,h=180,y=v=>h/2-v*5.5;
  c.clearRect(0,0,w,h);c.fillStyle='#222';c.fillRect(0,h/2,w,1);
  c.beginPath();c.strokeStyle=eq.on?'#fff':'#555';c.lineWidth=4;
  const x=k=>64+k*128;c.moveTo(0,y(eq.g[0]));c.lineTo(x(0),y(eq.g[0]));
  for(let k=1;k<5;k++)c.bezierCurveTo(x(k-.5),y(eq.g[k-1]),x(k-.5),y(eq.g[k]),x(k),y(eq.g[k]));
  c.lineTo(w,y(eq.g[4]));c.stroke();
}
function apply(){
  if(filters.length){
    filters.forEach((f,k)=>f.gain.value=eq.on?(k<5?eq.g[k]:eq.bass):0);
    pre.gain.value=eq.on?10**(-Math.max(0,...eq.g,eq.bass)/40):1; // запас от хрипа
  }
  $('eqon').checked=eq.on;
  [...$('bands').querySelectorAll('input')].forEach((el,k)=>{el.value=eq.g[k];fill(el)});
  $('bass').value=eq.bass;fill($('bass'));
  [...$('chips').children].forEach(b=>b.className=b.textContent==eq.p?'on':'');
  curve();save('eq3',eq);
}
HZ.forEach((hz,k)=>{
  $('bands').insertAdjacentHTML('beforeend',`<div class="band"><div><input type="range" min="-12" max="12" step="0.5" aria-label="${hz} Hz"></div>${hz<1000?hz:hz/1000+'k'}</div>`);
  $('bands').lastChild.querySelector('input').oninput=e=>{eq.g[k]=+e.target.value;eq.p='Custom';apply()};
});
[...Object.keys(PRE),'Custom'].forEach(p=>{const b=document.createElement('button');b.textContent=p;b.onclick=()=>{eq.p=p;if(PRE[p]){eq.g=[...PRE[p]];eq.bass=p=='Bass'?6:0}apply()};$('chips').append(b)});
$('bass').oninput=e=>{eq.bass=+e.target.value;apply()};
$('eqon').onchange=()=>{eq.on=$('eqon').checked;if(eq.on){graph();ctx.resume()}apply()};
$('eqb').onclick=()=>{$('eq').classList.add('open');apply()};
$('app').onscroll=()=>{$('app').scrollTop=$('app').scrollLeft=0};
function close(){document.querySelectorAll('.sheet').forEach(s=>s.classList.remove('open'))}
document.querySelectorAll('[data-x]').forEach(b=>b.onclick=close);

// всегда вертикально: iPhone не даёт заблокировать поворот, поэтому разворачиваем экран обратно
function orient(){
  const s=$('app').style,a=window.orientation??screen.orientation?.angle??0,land=innerWidth>innerHeight&&matchMedia('(pointer:coarse)').matches;
  s.cssText=land?`left:50%;top:50%;right:auto;bottom:auto;width:${innerHeight}px;height:${innerWidth}px;transform:translate(-50%,-50%) rotate(${a==90?-90:90}deg)`:'';
}
addEventListener('resize',orient);addEventListener('orientationchange',()=>setTimeout(orient,200));orient();
try{navigator.audioSession.type='playback'}catch{}

modes();sleeve($('cover'));
const open=indexedDB.open('player',1);
open.onupgradeneeded=()=>open.result.createObjectStore('t',{keyPath:'id'});
req(open).then(d=>{db=d;navigator.storage?.persist?.();return refresh()}).catch(()=>$('artist').textContent='Откройте не в частной вкладке');
navigator.serviceWorker?.register('sw.js');
