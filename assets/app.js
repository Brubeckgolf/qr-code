/* QR generator UI. Needs qr.js (window.QR). Page config in window.QRP. */
{
const P=window.QRP||{},$=id=>document.getElementById(id);
const store={get(k,d){try{const v=localStorage.getItem('qf_'+k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem('qf_'+k,JSON.stringify(v))}catch(e){}}};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let dl=null;try{window.claude&&window.claude.use('downloads').then(d=>{dl=d}).catch(()=>{})}catch(e){}

/* ---------- content types ---------- */
const wifiEsc=s=>String(s).replace(/([\\;,:"])/g,'\\$1');
const vEsc=s=>String(s).replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/([,;])/g,'\\$1');
const icsDate=v=>v?v.replace(/[-:]/g,'').replace(/(\d{8}T\d{4})$/,'$100'):'';
const TYPES={
  url:{label:'Link',fields:[['url','Website address','url',P.urlPlaceholder||'https://example.com']],
    build:f=>{let u=(f.url||'').trim();if(!u)return'';if(!/^[a-z][a-z0-9+.-]*:/i.test(u))u='https://'+u;return u},
    hint:f=>f.url?'':'Paste or type a link.'},
  text:{label:'Text',fields:[['text','Your text','textarea','Any text, up to about 2,000 characters']],build:f=>f.text||''},
  wifi:{label:'WiFi',fields:[['ssid','Network name (SSID)','text','e.g. Cafe Guest'],['pass','Password','text',''],['sec','Security','select',[['WPA','WPA / WPA2 / WPA3'],['WEP','WEP'],['nopass','None (open network)']]],['hidden','Hidden network','check','']],
    build:f=>f.ssid?`WIFI:T:${f.sec||'WPA'};S:${wifiEsc(f.ssid)};${f.sec==='nopass'?'':'P:'+wifiEsc(f.pass||'')+';'}${f.hidden?'H:true;':''};`:'',
    hint:f=>f.ssid?'':'Enter the network name exactly as it appears on phones, including capitals.'},
  email:{label:'Email',fields:[['to','Email address','email','name@example.com'],['subject','Subject (optional)','text',''],['body','Message (optional)','textarea','']],
    build:f=>{if(!f.to)return'';const q=[];if(f.subject)q.push('subject='+encodeURIComponent(f.subject));if(f.body)q.push('body='+encodeURIComponent(f.body));return'mailto:'+f.to.trim()+(q.length?'?'+q.join('&'):'')}},
  phone:{label:'Phone',fields:[['tel','Phone number','tel','+44 20 7946 0958']],build:f=>f.tel?'tel:'+f.tel.replace(/[^\d+]/g,''):'',hint:()=>'Include the country code, like +44 or +1, so it works for visitors from abroad.'},
  sms:{label:'SMS',fields:[['num','Phone number','tel','+1 555 0100'],['msg','Message (optional)','textarea','']],build:f=>f.num?`SMSTO:${f.num.replace(/[^\d+]/g,'')}:${f.msg||''}`:''},
  whatsapp:{label:'WhatsApp',fields:[['wa','WhatsApp number with country code','tel','+44 7700 900123'],['msg','Pre-filled message (optional)','textarea','Hi! I saw your sign and…']],
    build:f=>{const d=(f.wa||'').replace(/\D/g,'');if(!d)return'';return'https://wa.me/'+d+(f.msg?'?text='+encodeURIComponent(f.msg):'')},hint:()=>'Use the full international number without the leading 0, e.g. 447700900123.'},
  vcard:{label:'Contact',fields:[['fn','First name','text',''],['ln','Last name','text',''],['org','Company','text',''],['title','Job title','text',''],['tel','Phone','tel',''],['email','Email','email',''],['web','Website','url',''],['adr','Address','text','']],
    build:f=>{if(!f.fn&&!f.ln&&!f.org)return'';const L=['BEGIN:VCARD','VERSION:3.0',`N:${vEsc(f.ln||'')};${vEsc(f.fn||'')};;;`,`FN:${vEsc([f.fn,f.ln].filter(Boolean).join(' ')||f.org)}`];
      if(f.org)L.push('ORG:'+vEsc(f.org));if(f.title)L.push('TITLE:'+vEsc(f.title));if(f.tel)L.push('TEL;TYPE=CELL:'+f.tel.replace(/[^\d+]/g,''));if(f.email)L.push('EMAIL:'+f.email.trim());
      if(f.web)L.push('URL:'+(/^https?:/i.test(f.web)?f.web:'https://'+f.web).trim());if(f.adr)L.push('ADR:;;'+vEsc(f.adr)+';;;;');L.push('END:VCARD');return L.join('\n')}},
  event:{label:'Event',fields:[['sum','Event name','text','e.g. Summer Fair'],['start','Starts','datetime-local',''],['end','Ends','datetime-local',''],['loc','Location (optional)','text',''],['desc','Details (optional)','textarea','']],
    build:f=>{if(!f.sum||!f.start)return'';const L=['BEGIN:VEVENT','SUMMARY:'+vEsc(f.sum),'DTSTART:'+icsDate(f.start)];if(f.end)L.push('DTEND:'+icsDate(f.end));if(f.loc)L.push('LOCATION:'+vEsc(f.loc));if(f.desc)L.push('DESCRIPTION:'+vEsc(f.desc));L.push('END:VEVENT');return L.join('\n')},
    hint:f=>f.sum&&!f.start?'Add a start date and time.':''},
  location:{label:'Location',fields:[['place','Address, place name or coordinates','text','e.g. Tower Bridge, London or 51.5055,-0.0754']],
    build:f=>f.place?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(f.place.trim()):'',hint:()=>'Opens Google Maps on the phone, or the browser if Maps is not installed.'},
};
const ORDER=['url','text','wifi','email','phone','sms','whatsapp','vcard','event','location'];

/* ---------- state ---------- */
const S=Object.assign({fg:'#000000',bg:'#ffffff',ecl:'M',style:'square',margin:4,px:1024,label:''},store.get('opts',{}),P.opts||{});
S.type=P.type&&TYPES[P.type]?P.type:'url';
const F={};ORDER.forEach(t=>{F[t]={}});if(P.prefill)Object.assign(F[S.type],P.prefill);
let logo=null,last=null;
try{const h=new URLSearchParams(location.hash.slice(1)),d=h.get('d');if(d){if(/^https?:\/\//i.test(d)){S.type='url';F.url.url=d}else{S.type='text';F.text.text=d}history.replaceState(null,'',location.pathname)}}catch(e){}

/* ---------- UI ---------- */
function tabs(){
  const list=P.lockType?[S.type]:ORDER;
  $('types').innerHTML=list.map(t=>`<button type="button" class="tab" role="tab" data-t="${t}" aria-selected="${t===S.type}">${TYPES[t].label}</button>`).join('');
  $('types').hidden=list.length<2;
}
function fields(){
  const T=TYPES[S.type],f=F[S.type];
  $('fields').innerHTML=T.fields.map(([k,lab,kind,ph])=>{
    const id='f_'+k,v=f[k]==null?'':f[k];
    if(kind==='textarea')return`<label for="${id}"><span class="lbl">${lab}</span><textarea id="${id}" data-k="${k}" rows="3" placeholder="${esc(ph)}">${esc(v)}</textarea></label>`;
    if(kind==='select')return`<label for="${id}"><span class="lbl">${lab}</span><select id="${id}" data-k="${k}">${ph.map(([a,b])=>`<option value="${a}"${(v||ph[0][0])===a?' selected':''}>${b}</option>`).join('')}</select></label>`;
    if(kind==='check')return`<label class="tick"><input type="checkbox" id="${id}" data-k="${k}"${v?' checked':''}> ${lab}</label>`;
    return`<label for="${id}"><span class="lbl">${lab}</span><input id="${id}" data-k="${k}" type="${kind==='url'?'text':kind}" ${kind==='url'?'inputmode="url" autocapitalize="off" spellcheck="false"':''} placeholder="${esc(ph)}" value="${esc(v)}"></label>`;
  }).join('');
}
$('types').addEventListener('click',e=>{const b=e.target.closest('[data-t]');if(!b)return;S.type=b.dataset.t;tabs();fields();render()});
$('fields').addEventListener('input',e=>{const k=e.target.dataset.k;if(!k)return;F[S.type][k]=e.target.type==='checkbox'?e.target.checked:e.target.value;render()});
$('fields').addEventListener('change',e=>{const k=e.target.dataset.k;if(!k)return;F[S.type][k]=e.target.type==='checkbox'?e.target.checked:e.target.value;render()});

const optIds={fg:'fg',bg:'bg',ecl:'ecl',style:'style',margin:'margin',px:'px',label:'label'};
for(const [k,id] of Object.entries(optIds)){const el=$(id);if(!el)continue;el.value=S[k];el.addEventListener('input',()=>{S[k]=el.type==='number'||k==='margin'||k==='px'?+el.value:el.value;if(k!=='label')store.set('opts',{fg:S.fg,bg:S.bg,ecl:S.ecl,style:S.style,margin:S.margin,px:S.px});render()})}
$('swap').addEventListener('click',()=>{[S.fg,S.bg]=[S.bg,S.fg];$('fg').value=S.fg;$('bg').value=S.bg;render()});
$('reset').addEventListener('click',()=>{Object.assign(S,{fg:'#000000',bg:'#ffffff',ecl:'M',style:'square',margin:4,label:''});for(const [k,id] of Object.entries(optIds))if($(id))$(id).value=S[k];logo=null;$('logoName').textContent='';$('logoClear').hidden=true;store.set('opts',{});render()});
$('logo').addEventListener('change',e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{logo={src:r.result,img:im,w:im.naturalWidth,h:im.naturalHeight};$('logoName').textContent=f.name;$('logoClear').hidden=false;render()};im.src=r.result};r.readAsDataURL(f);e.target.value=''});
$('logoClear').addEventListener('click',()=>{logo=null;$('logoName').textContent='';$('logoClear').hidden=true;render()});

/* ---------- drawing ---------- */
function lum(hex){const n=parseInt(hex.slice(1),16),c=[n>>16&255,n>>8&255,n&255].map(v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)});return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2]}
function contrast(a,b){const x=lum(a),y=lum(b);return(Math.max(x,y)+0.05)/(Math.min(x,y)+0.05)}
const inFinder=(x,y,n)=>(x<7&&y<7)||(x>=n-7&&y<7)||(x<7&&y>=n-7);
function logoBox(n){
  if(!logo)return null;
  const ar=logo.w/logo.h,L=n*0.22;let w=ar>=1?L:L*ar,h=ar>=1?L/ar:L;
  // cleared area snapped to whole modules, centred, with odd parity matching the grid
  let cw=Math.ceil(w+1.4),ch=Math.ceil(h+1.4);if((n-cw)%2)cw++;if((n-ch)%2)ch++;
  const x0=(n-cw)/2,y0=(n-ch)/2;return{x0,y0,x1:x0+cw,y1:y0+ch,w,h};
}
function svgFor(q){
  const n=q.size,m=S.margin,W=n+m*2,labH=S.label?Math.max(5,Math.round(W*0.14)):0,lb=logoBox(n);
  const hidden=(x,y)=>lb&&x>=lb.x0&&x<lb.x1&&y>=lb.y0&&y<lb.y1;
  let body='';
  if(S.style==='dots'){
    for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(q.modules[y][x]&&!inFinder(x,y,n)&&!hidden(x,y))body+=`<circle cx="${x+m+0.5}" cy="${y+m+0.5}" r="0.45"/>`;
    for(const [fx,fy] of [[0,0],[n-7,0],[0,n-7]]){const X=fx+m,Y=fy+m;body+=`<path fill-rule="evenodd" d="M${X} ${Y}h7v7h-7zM${X+1} ${Y+1}v5h5v-5z"/><rect x="${X+2}" y="${Y+2}" width="3" height="3"/>`}
  }else{
    let d='';for(let y=0;y<n;y++){let x=0;while(x<n){if(q.modules[y][x]&&!hidden(x,y)){let s=x;while(x<n&&q.modules[y][x]&&!hidden(x,y))x++;d+=`M${s+m} ${y+m}h${x-s}v1h${s-x}z`}else x++}}
    body=`<path d="${d}"/>`;
  }
  let lg='';
  if(lb){const cx=m+n/2,cy=m+n/2;
    lg=`<image href="${logo.src}" x="${(cx-lb.w/2).toFixed(2)}" y="${(cy-lb.h/2).toFixed(2)}" width="${lb.w.toFixed(2)}" height="${lb.h.toFixed(2)}" preserveAspectRatio="xMidYMid meet"/>`}
  const lab=S.label?`<text x="${W/2}" y="${W+labH*0.62}" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="${(labH*0.62).toFixed(2)}" fill="${S.fg}">${esc(S.label)}</text>`:'';
  return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${W+labH}" shape-rendering="${S.style==='dots'?'geometricPrecision':'crispEdges'}"><rect width="${W}" height="${W+labH}" fill="${S.bg}"/><g fill="${S.fg}">${body}</g>${lg}${lab}</svg>`;
}
function pngFor(svg,px){
  return new Promise((res,rej)=>{const im=new Image();im.onload=()=>{const r=im.naturalHeight/im.naturalWidth||1;const c=document.createElement('canvas');c.width=px;c.height=Math.round(px*r);const x=c.getContext('2d');x.imageSmoothingEnabled=false;x.drawImage(im,0,0,c.width,c.height);c.toBlob(b=>b?res({blob:b,canvas:c}):rej(new Error('png')),'image/png')};im.onerror=rej;
    im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)});
}

/* ---------- render ---------- */
let verifyT=null;
function render(){
  const T=TYPES[S.type],data=T.build(F[S.type]);
  const hint=T.hint?T.hint(F[S.type]):'';
  $('hint').textContent=hint||'';
  const warn=[];
  if(!data){$('preview').innerHTML=`<div class="empty">Your QR code appears here</div>`;$('meta').textContent='';$('verify').textContent='';setBtns(false);last=null;$('warn').textContent='';return}
  let q;
  const ecl=logo?'H':S.ecl;
  try{q=QR.encode(data,{ecl})}catch(e){$('preview').innerHTML=`<div class="empty">${esc(e.message)}</div>`;setBtns(false);last=null;return}
  const svg=svgFor(q);last={svg,data,q};
  $('preview').innerHTML=svg;
  const c=contrast(S.fg,S.bg);
  if(lum(S.fg)>lum(S.bg))warn.push('Light code on a dark background: some phone cameras and older scanners can\'t read inverted codes.');
  if(c<4)warn.push('Low contrast between the colours. Use a darker code colour so every phone can read it.');
  if(q.version>=15)warn.push('This is a lot of data, so the code is dense. Print it at least 4 cm (1.6 in) wide, or shorten the content.');
  if(logo&&S.ecl!=='H')warn.push('');
  $('warn').textContent=warn.filter(Boolean).join(' ');
  const kind=S.type==='url'?'link':S.type;
  $('meta').innerHTML=`<strong>Static code, never expires.</strong> ${q.size}×${q.size} modules · error correction ${q.ecl}${logo?' (raised for the logo)':''} · ${data.length} characters`;
  $('encoded').textContent=data;
  setBtns(true);
  clearTimeout(verifyT);verifyT=setTimeout(()=>verify(svg,data),350);
}
function setBtns(on){['dlPng','dlSvg','copy','print'].forEach(id=>{if($(id))$(id).disabled=!on})}
async function verify(svg,data){
  const v=$('verify');
  if(!('BarcodeDetector' in window)){v.textContent='';return}
  try{const fm=await BarcodeDetector.getSupportedFormats();if(!fm.includes('qr_code')){v.textContent='';return}
    const {canvas}=await pngFor(svg,640);const r=await new BarcodeDetector({formats:['qr_code']}).detect(canvas);
    if(last&&last.svg!==svg)return;
    const ok=r.some(x=>x.rawValue===data);
    v.className='verify '+(ok?'ok':'bad');
    v.textContent=ok?'✓ Test-scanned: reads correctly':'✗ Our test scan couldn\'t read this design. Try more contrast, a smaller logo or square style.';
  }catch(e){v.textContent=''}
}
const fname=ext=>'qr-'+(S.type==='url'?(()=>{try{return new URL(last.data).hostname.replace(/^www\./,'')}catch(e){return'link'}})():S.type)+'.'+ext;
async function save(blob,name){
  if(dl){try{await dl.save({filename:name,data:blob})}catch(e){}return}
  const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);
}
$('dlPng').addEventListener('click',async()=>{if(!last)return;const {blob}=await pngFor(last.svg,S.px);save(blob,fname('png'))});
$('dlSvg').addEventListener('click',()=>{if(!last)return;save(new Blob([last.svg],{type:'image/svg+xml'}),fname('svg'))});
$('copy').addEventListener('click',async()=>{if(!last)return;try{const {blob}=await pngFor(last.svg,1024);await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);flash('Copied. Paste it into your document.')}catch(e){flash('Copying images isn\'t supported in this browser. Use Download instead.')}});
$('print').addEventListener('click',()=>{if(!last)return;const w=window.open('','_blank');if(!w){flash('Allow pop-ups to print.');return}
  w.document.write(`<!doctype html><title>Print QR code</title><style>body{margin:0;display:grid;place-items:center;min-height:100vh;font-family:system-ui}svg{width:6cm;height:auto}p{font-size:12px;color:#555;text-align:center;max-width:12cm}</style>${last.svg}<p>Printed at 6 cm wide. Test-scan it with your phone before printing many copies.</p><script>setTimeout(()=>print(),300)<\/script>`);w.document.close()});
function flash(t){const el=$('flash');el.textContent=t;clearTimeout(flash.t);flash.t=setTimeout(()=>{el.textContent=''},3000)}

if(matchMedia("(min-width:821px)").matches&&$("design"))$("design").open=true;
tabs();fields();render();
}
