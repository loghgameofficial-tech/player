// Чтение тегов: ID3v1/2.2/2.3/2.4, FLAC, M4A, OGG
const td=(b,e)=>new TextDecoder(e).decode(b);
const latin=b=>{ // русские теги старых MP3 часто в cp1251 или utf-8
  if(b.every(x=>x<128))return td(b,'utf-8');
  try{return new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{}
  const hi=b.filter(x=>x>127).length,cyr=b.filter(x=>x>=192).length,let_=b.filter(x=>x>64&&x<91||x>96&&x<123).length;
  return td(b,cyr>=hi*.8&&hi>let_?'windows-1251':'windows-1252');
};
const clean=s=>s.replace(/\0+$/,'').split('\0')[0].trim();
const text=b=>{const e=b[0],d=b.slice(1);if(e==1)return clean(td(d,d[0]==254?'utf-16be':'utf-16le'));if(e==2)return clean(td(d,'utf-16be'));return clean(e==3?td(d,'utf-8'):latin(d))};
const num=(b,o,n=4,k=256)=>{let v=0;for(let j=0;j<n;j++)v=v*k+b[o+j];return v};
const unsync=b=>b.filter((x,i)=>!(x==0&&b[i-1]==255));
const image=b=>new Blob([b],{type:b[0]==137?'image/png':'image/jpeg'});

function vorbis(b,t){
  const le=o=>b[o]+b[o+1]*256+b[o+2]*65536+b[o+3]*16777216;let o=4+le(0),c=le(o);o+=4;
  while(c--&&o<b.length){const l=le(o),s=td(b.slice(o+4,o+4+l),'utf-8'),q=s.indexOf('='),k=s.slice(0,q).toUpperCase(),v=s.slice(q+1);o+=4+l;
    if(k=='TITLE'||k=='ARTIST'||k=='ALBUM')t[k.toLowerCase()]=v;
    if(k=='ALBUMARTIST')t.band=v;
    if(k=='TRACKNUMBER')t.track=parseInt(v);
    if(k=='METADATA_BLOCK_PICTURE')try{flacPic(Uint8Array.from(atob(v),x=>x.charCodeAt(0)),t)}catch{}}
}
function flacPic(b,t){let o=4;o+=4+num(b,o);o+=4+num(b,o)+16;t.pic=image(b.slice(o+4,o+4+num(b,o)))}

async function readTags(f){
  const t={},read=async(a,n)=>new Uint8Array(await f.slice(a,a+n).arrayBuffer());
  let h=await read(0,12),start=0;
  if(td(h.slice(0,3),'latin1')=='ID3'){
    const ver=h[3],size=num(h,6,4,128);start=size+10;
    let d=await read(10,size);if(h[5]&128&&ver<4)d=unsync(d);
    let p=0;if(h[5]&64&&ver>2)p=ver==4?num(d,0,4,128):num(d,0)+4;
    const hl=ver==2?6:10,il=ver==2?3:4;
    while(p+hl<d.length&&d[p]){
      const id=td(d.slice(p,p+il),'latin1'),n=ver==2?num(d,p+3,3):num(d,p+4,4,ver==4?128:256);
      let b=d.slice(p+hl,p+hl+n);const fl=ver==4?d[p+9]:0;p+=hl+n;
      if(!b.length)continue;if(fl&1)b=b.slice(4);if(fl&2)b=unsync(b);
      const k={TIT2:'title',TT2:'title',TPE1:'artist',TP1:'artist',TPE2:'band',TP2:'band',TALB:'album',TAL:'album',TRCK:'track',TRK:'track'}[id];
      if(k)t[k]=k=='track'?parseInt(text(b)):text(b);
      if(id=='APIC'||id=='PIC'){
        let z=id=='PIC'?4:b.indexOf(0,1)+1;z++; // тип картинки
        if(b[0]==1||b[0]==2){while(z+1<b.length&&(b[z]||b[z+1]))z+=2;z+=2}else z=b.indexOf(0,z)+1;
        t.pic=image(b.slice(z));
      }
    }
    h=await read(start,12);
  }
  const magic=td(h.slice(0,4),'latin1');
  if(magic=='RIFF'){ // WAV: блок INFO
    for(let p=12;p+8<=f.size;){const m=await read(p,8),n=m[4]+m[5]*256+m[6]*65536+m[7]*16777216;
      if(td(m.slice(0,4),'latin1')=='LIST'){const b=await read(p+8,n);for(let o=4;o+8<=b.length;){const l=b[o+4]+b[o+5]*256,k={INAM:'title',IART:'artist',IPRD:'album'}[td(b.slice(o,o+4),'latin1')];if(k)t[k]=clean(latin(b.slice(o+8,o+8+l)));o+=8+l+(l&1)}}
      p+=8+n+(n&1)}
  }
  if(magic=='fLaC'){
    for(let p=start+4,last=0;!last&&p<f.size;){
      const m=await read(p,4),type=m[0]&127,n=num(m,1,3);last=m[0]&128;p+=4;
      if(type==0){const b=await read(p,n);t.rate=num(b,10,3)>>4}
      if(type==4)vorbis(await read(p,n),t);
      if(type==6)flacPic(await read(p,n),t);
      p+=n;
    }
  }else if(magic=='OggS'){
    const d=await read(0,Math.min(f.size,4<<20)),parts=[[]];
    for(let p=0;p+27<d.length&&parts.length<3;){ // собираем пакеты из страниц
      const segs=d[p+26];let o=p+27+segs;
      for(let i=0;i<segs;i++){const l=d[p+27+i];parts[parts.length-1].push(d.slice(o,o+l));o+=l;if(l<255)parts.push([])}
      p=o;
    }
    if(parts[1]){const b=new Uint8Array(await new Blob(parts[1]).arrayBuffer());vorbis(b.slice(b[0]==3?7:8),t)}
  }else if(td(h.slice(4,8),'latin1')=='ftyp'){
    const walk=async(a,end)=>{
      while(a+8<=end){
        const m=await read(a,16);let n=num(m,0),hl=8;const id=td(m.slice(4,8),'latin1');
        if(n==1){n=num(m,8,8);hl=16}if(n==0)n=end-a;if(n<8)break;
        if(['moov','udta','ilst','trak','mdia','minf','stbl'].includes(id))await walk(a+hl,a+n);
        else if(id=='meta')await walk(a+hl+4,a+n);
        else if(id=='stsd'){const b=await read(a+16,36);if(td(b.slice(4,8),'latin1').match(/mp4a|alac/))t.rate=num(b,32,2)}
        else{const k={'©nam':'title','©ART':'artist',aART:'band','©alb':'album',covr:'pic',trkn:'track'}[id];
          if(k){const b=await read(a+hl+16,n-hl-16);t[k]=k=='pic'?image(b):k=='track'?num(b,2,2):td(b,'utf-8')}}
        a+=n;
      }
    };
    await walk(0,f.size);
  }
  if((!t.title||!t.artist)&&f.size>128){ // ID3v1 в конце файла
    const b=await read(f.size-128,128);
    if(td(b.slice(0,3),'latin1')=='TAG'){const g=(a,n)=>clean(latin(b.slice(a,a+n)));t.title||=g(3,30);t.artist||=g(33,30);t.album||=g(63,30)}
  }
  t.artist||=t.band;
  return t;
}
if(typeof module!='undefined')module.exports=readTags;
