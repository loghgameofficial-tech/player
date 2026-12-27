const $=id=>document.getElementById(id),au=new Audio(),HZ=[60,230,910,3600,14000];
let db,all=[],q=[],i=0,shuf=false,rep=false,url,ctx,filters=[];
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const store=m=>db.transaction('t',m).objectStore('t');
const fmt=s=>isFinite(s)?Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'):'0:00';
const dec=(b,e)=>new TextDecoder(['latin1','utf-16','utf-16be','utf-8'][e]||'utf-8').decode(b).replace(/\0+$/,'');

// теги: ID3v2.3/2.4 (MP3) и FLAC
async function tags(f){
  const t={},read=async(a,n)=>new Uint8Array(await f.slice(a,a+n).arrayBuffer());
  const h=await read(0,10),be=(b,o,n=4,k=256)=>{let v=0;for(let j=0;j<n;j++)v=v*k+b[o+j];return v};
  if(dec(h.slice(0,3),0)=='ID3'&&h[3]>2){
    const d=await read(10,be(h,6,4,128));
    for(let p=0;p+10<d.length&&d[p];){
      const id=dec(d.slice(p,p+4),0),n=be(d,p+4,4,h[3]==4?128:256),b=d.slice(p+10,p+10+n);p+=10+n;
      const k={TIT2:'title',TPE1:'artist',TALB:'album'}[id];
      if(k)t[k]=dec(b.slice(1),b[0]);
      if(id=='APIC'){
        let z=b.indexOf(0,1);const mime=dec(b.slice(1,z),0);z+=2;
        if(b[0]==1||b[0]==2){while(z+1<b.length&&(b[z]||b[z+1]))z+=2;z+=2}else z=b.indexOf(0,z)+1;
        t.pic=new Blob([b.slice(z)],{type:mime});
      }
    }
  }else if(dec(h.slice(0,4),0)=='fLaC'){
    for(let p=4,last=0;!last&&p<f.size;){
      const m=await read(p,4),type=m[0]&127,n=be(m,1,3);last=m[0]&128;p+=4;
      if(type==0){const b=await read(p,n);t.rate=be(b,10,3)>>4}
      if(type==4){
        const b=await read(p,n),le=o=>b[o]+b[o+1]*256+b[o+2]*65536;let o=4+le(0),c=le(o);o+=4;
        while(c--){const l=le(o),[k,...v]=dec(b.slice(o+4,o+4+l),3).split('=');o+=4+l;
          if(['TITLE','ARTIST','ALBUM'].includes(k.toUpperCase()))t[k.toLowerCase()]=v.join('=')}
      }
      if(type==6){const b=await read(p,n);let o=4;const ml=be(b,o);const mime=dec(b.slice(o+4,o+4+ml),0);o+=4+ml;o+=4+be(b,o)+16;t.pic=new Blob([b.slice(o+4,o+4+be(b,o))],{type:mime})}
      p+=n;
    }
  }
  return t;
}

const pics=new Map();
const picURL=t=>{if(!t||!t.pic)return'';if(!pics.has(t.pic))pics.set(t.pic,URL.createObjectURL(t.pic));return pics.get(t.pic)};
function sleeve(el,t){const b=el.querySelector('b'),u=picURL(t);b.style.backgroundImage=u?`url(${u})`:'';b.textContent=u?'':(t?t.album.slice(0,2):'')}

function show(){
  const t=q[i];if(!t)return;
  $('title').textContent=t.title;$('artist').textContent=t.artist;sleeve($('cover'),t);
  if('mediaSession'in navigator)navigator.mediaSession.metadata=new MediaMetadata({title:t.title,artist:t.artist,album:t.album,artwork:t.pic?[{src:picURL(t)}]:[]});
}
function load(n,play){
  if(!q.length)return;i=(n+q.length)%q.length;const t=q[i];
  URL.revokeObjectURL(url);url=URL.createObjectURL(t.file);au.src=url;show();
  if(play){ctx&&ctx.resume();au.play().catch(()=>{})}
}
const step=(d,auto)=>{
  if(auto&&!rep&&!shuf&&i==q.length-1)return load(0,false);
  load(shuf&&q.length>1?(i+1+Math.floor(Math.random()*(q.length-1)))%q.length:i+d,true);
};
const toggle=()=>{if(!q.length)return;ctx&&ctx.resume();au.paused?au.play():au.pause()};

au.onplay=()=>$('play').textContent='⏸︎';au.onpause=()=>$('play').textContent='▶︎';
au.onended=()=>step(1,true);
au.onloadedmetadata=()=>{const t=q[i];$('total').textContent=fmt(au.duration);
  $('info').textContent=[t.ext,Math.round(t.file.size*8/au.duration/1000)+' kbps',t.rate&&t.rate/1000+' kHz'].filter(Boolean).join(' • ')};
au.ontimeupdate=()=>{$('time').textContent=fmt(au.currentTime);if(au.duration)$('seek').value=au.currentTime/au.duration*1000};
$('seek').oninput=e=>{if(au.duration)au.currentTime=e.target.value/1000*au.duration};
$('play').onclick=toggle;$('next').onclick=()=>step(1);$('prev').onclick=()=>au.currentTime>3?au.currentTime=0:step(-1);
$('shuf').onclick=e=>{shuf=!shuf;e.target.classList.toggle('g',!shuf)};
$('rep').onclick=e=>{rep=!rep;au.loop=rep;e.target.classList.toggle('g',!rep)};
if('mediaSession'in navigator)for(const[a,f]of Object.entries({play:toggle,pause:toggle,nexttrack:()=>step(1),previoustrack:()=>step(-1),seekto:d=>au.currentTime=d.seekTime}))navigator.mediaSession.setActionHandler(a,f);

$('files').onchange=async e=>{
  const list=[...e.target.files].filter(f=>/\.(mp3|flac|wav|m4a|aac|ogg)$/i.test(f.name));
  let n=0;
  for(const f of list){
    $('artist').textContent=`Добавляю ${++n} из ${list.length}`;
    const t=await tags(f).catch(()=>({})),name=f.name.replace(/\.\w+$/,'');
    try{await req(store('readwrite').put({id:f.name+f.size,file:f,title:t.title||name,artist:t.artist||'Неизвестный исполнитель',album:t.album||'Без альбома',pic:t.pic,rate:t.rate,ext:f.name.split('.').pop().toUpperCase()}))}
    catch{alert('Не хватает места для '+f.name);break}
  }
  e.target.value='';await refresh();
};
async function refresh(){
  all=await req(store('readonly').getAll());
  all.sort((a,b)=>a.album.localeCompare(b.album)||a.file.name.localeCompare(b.file.name,undefined,{numeric:true}));
  if(au.paused){q=all;load(0,false)}else show();
}

// ящик с пластинками
function pick(albums,k){
  const[name,songs]=albums[k];
  [...$('crate').children].forEach((c,j)=>c.classList.toggle('on',j==k));
  $('alb').textContent=name;
  $('list').replaceChildren(...songs.map((t,j)=>{const li=document.createElement('li');li.textContent=t.title;li.onclick=()=>{q=songs;load(j,true);$('lib').close()};return li}));
}
$('openl').onclick=()=>{
  if(!all.length)return;
  const albums=Object.entries(Object.groupBy?Object.groupBy(all,t=>t.album):all.reduce((m,t)=>((m[t.album]??=[]).push(t),m),{}));
  let cur=0;
  $('crate').replaceChildren(...albums.map(([name,s],k)=>{const d=document.createElement('div');d.className='v';d.innerHTML='<i></i><b></b>';sleeve(d,s.find(t=>t.pic)||s[0]);d.onclick=()=>d.scrollIntoView({inline:'center',block:'nearest',behavior:'smooth'});return d}));
  $('lib').showModal();pick(albums,0);
  $('crate').scrollLeft=0;
  $('crate').onscroll=()=>{const k=Math.max(0,Math.min(albums.length-1,Math.round($('crate').scrollLeft/266)));if(k!=cur)pick(albums,cur=k)};
};

// эквалайзер
const gains=JSON.parse(localStorage.getItem('eq')||'[0,0,0,0,0]');
function setGains(v){v.forEach((g,k)=>{gains[k]=g;$('bands').querySelectorAll('input')[k].value=g;if(filters[k])filters[k].gain.value=g});localStorage.setItem('eq',JSON.stringify(gains))}
HZ.forEach((hz,k)=>{$('bands').insertAdjacentHTML('beforeend',`<p class="g">${hz} Гц<input type="range" min="-10" max="10" value="${gains[k]}"></p>`);$('bands').lastChild.querySelector('input').oninput=e=>setGains(gains.map((g,j)=>j==k?+e.target.value:g))});
$('eqon').onclick=()=>{
  if(ctx){alert('Чтобы выключить, закройте плеер и откройте снова.');return}
  ctx=new AudioContext();let node=ctx.createMediaElementSource(au);
  filters=HZ.map((hz,k)=>{const f=ctx.createBiquadFilter();f.type=k==0?'lowshelf':k==4?'highshelf':'peaking';f.frequency.value=hz;f.gain.value=gains[k];node.connect(f);node=f;return f});
  node.connect(ctx.destination);ctx.resume();$('eqon').textContent='Эквалайзер включён';
};
document.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>setGains(b.dataset.p.split(',').map(Number)));
$('eqb').onclick=()=>$('eq').showModal();
document.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>b.closest('dialog').close());

const open=indexedDB.open('player',1);
open.onupgradeneeded=()=>open.result.createObjectStore('t',{keyPath:'id'});
req(open).then(d=>{db=d;navigator.storage?.persist?.();refresh()});
navigator.serviceWorker?.register('sw.js');
