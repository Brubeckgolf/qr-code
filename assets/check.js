/* QR checker: decode a QR code from an image or the camera, then explain whether it can stop working. */
{
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const C=window.QRC||{};
/* Redirect domains used by dynamic QR code services (confirmed from the services' own pages). */
const DYN={'qrco.de':'QR Code Generator (qr-code-generator.com)','l.ead.me':'QR Code Generator / Uniqode','q-r.to':'QR Code Generator (qr-code-generator.com)',
  'opn.to':'Unitag','eqrco.de':'Unitag','eqrcode.co':'Unitag','qrcode.link':'Unitag','sqr.co':'SQR'};
/* General link shorteners: the code works only while the short link stays active. */
const SHORT={'bit.ly':'Bitly','bitly.com':'Bitly','cutt.ly':'Cuttly','tinyurl.com':'TinyURL','t.ly':'T.LY','ow.ly':'Hootsuite (ow.ly)','buff.ly':'Buffer',
  'rebrand.ly':'Rebrandly','is.gd':'is.gd','shorturl.at':'ShortURL','rb.gy':'Rebrandly (rb.gy)','tiny.cc':'tiny.cc','goo.gl':'Google URL Shortener','s.id':'s.id','lnkd.in':'LinkedIn'};

function classify(text){
  const t=text.trim();
  const kinds=[[/^WIFI:/i,'WiFi login'],[/^BEGIN:VCARD/i,'contact card'],[/^MECARD:/i,'contact card'],[/^BEGIN:VEVENT|^BEGIN:VCALENDAR/i,'calendar event'],
    [/^mailto:/i,'email'],[/^tel:/i,'phone number'],[/^(SMSTO|sms):/i,'text message'],[/^geo:/i,'map location']];
  for(const [re,k] of kinds)if(re.test(t))return{v:'ok',title:'Permanent: this code will never expire',
    body:`It's a ${k} code. All the information is stored inside the code itself, so there's no website or account behind it that could be switched off.`};
  let u=null;try{if(/^https?:\/\//i.test(t))u=new URL(t)}catch(e){}
  if(!u){if(/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$)/i.test(t))try{u=new URL('https://'+t)}catch(e){}}
  if(!u)return{v:'ok',title:'Permanent: this code will never expire',body:'It contains plain text, stored inside the code itself. Nothing can switch it off.'};
  const host=u.hostname.replace(/^www\./,'').toLowerCase();
  if(DYN[host])return{v:'bad',host,title:'Warning: this is a dynamic code that can be switched off',
    body:`It doesn't point to your website directly. It goes through <strong>${esc(host)}</strong>, a redirect run by <strong>${esc(DYN[host])}</strong>. If the trial or subscription on that account ends, the service can stop the redirect and every printed copy stops working.`,fix:true};
  if(SHORT[host])return{v:'warn',host,title:'Depends on a link shortener',
    body:`It goes through <strong>${esc(host)}</strong> (${esc(SHORT[host])}) before reaching the real page. It keeps working only while that short link stays active on their service.`,fix:true};
  const seg=u.pathname.replace(/^\/|\/$/g,'');
  if((/qr/.test(host)||host.length<=10)&&/^[A-Za-z0-9_-]{4,12}$/.test(seg)&&!u.search)return{v:'warn',host,title:'Possibly a redirect link',
    body:`It points to <strong>${esc(host)}/${esc(seg)}</strong>, which looks like a short redirect code rather than a normal web page. If ${esc(host)} isn't your own website, check whether it belongs to a QR or link service.`,fix:true};
  return{v:'ok',host,title:'Direct link: no QR service can switch it off',
    body:`It points straight to <strong>${esc(host)}</strong>. It keeps working as long as that web page exists. No QR company sits in between.`};
}

function show(text){
  const r=classify(text);
  const isUrl=/^https?:\/\//i.test(text.trim());
  $('result').hidden=false;
  $('result').className='result '+r.v;
  $('rTitle').textContent=r.title;
  $('rBody').innerHTML=r.body;
  $('rData').textContent=text;
  $('rOpen').hidden=!isUrl;if(isUrl)$('rOpen').href=text.trim();
  $('rFix').hidden=!r.fix;
  $('rRemake').href=r.fix?'/':'/#'+new URLSearchParams({d:text}).toString();
  $('rRemake').textContent=r.fix?'Make a permanent code for the real address':'Make a copy of this code';
  $('result').scrollIntoView({behavior:'smooth',block:'nearest'});
  stopCam();
}
function fail(msg){$('result').hidden=false;$('result').className='result warn';$('rTitle').textContent='No QR code found';$('rBody').innerHTML=esc(msg||'Try a sharper, straighter photo with the whole code in view, including the white border.');$('rData').textContent='';$('rOpen').hidden=true;$('rFix').hidden=true;$('rRemake').href='/';$('rRemake').textContent='Make a new QR code'}

/* ---------- decoding ---------- */
let jsqrP=null;
function loadJsQR(){if(window.jsQR)return Promise.resolve();if(!jsqrP)jsqrP=new Promise((res,rej)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js';s.onload=res;s.onerror=()=>{jsqrP=null;rej(new Error('load'))};document.head.appendChild(s)});return jsqrP}
let bd=null;
async function detector(){if(bd!==null)return bd;bd=false;try{if('BarcodeDetector' in window&&(await BarcodeDetector.getSupportedFormats()).includes('qr_code'))bd=new BarcodeDetector({formats:['qr_code']})}catch(e){}return bd}
async function decodeCanvas(c){
  const d=await detector();
  if(d){try{const r=await d.detect(c);if(r.length)return r[0].rawValue}catch(e){}}
  await loadJsQR();
  const x=c.getContext('2d',{willReadFrequently:true}),im=x.getImageData(0,0,c.width,c.height);
  const r=window.jsQR(im.data,c.width,c.height,{inversionAttempts:'attemptBoth'});
  return r?r.data:null;
}
async function decodeFile(f){
  $('status').textContent='Reading…';
  try{
    const b=await createImageBitmap(f);
    const tries=[1600,900,2400];
    for(const max of tries){const s=Math.min(1,max/Math.max(b.width,b.height));const c=document.createElement('canvas');c.width=Math.round(b.width*s);c.height=Math.round(b.height*s);
      const x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(b,0,0,c.width,c.height);
      const t=await decodeCanvas(c);if(t){$('status').textContent='';show(t);return}}
    $('status').textContent='';fail();
  }catch(e){$('status').textContent='';fail(e&&e.message==='load'?'The scanner couldn\'t load. Check your connection and try again.':'Couldn\'t open that image. Try a JPG or PNG.')}
}
window.__qrcCheck=show; // used by tests

$('file').addEventListener('change',e=>{const f=e.target.files[0];if(f)decodeFile(f);e.target.value=''});
const drop=$('drop');
['dragenter','dragover'].forEach(t=>drop.addEventListener(t,e=>{e.preventDefault();drop.classList.add('over')}));
['dragleave','drop'].forEach(t=>drop.addEventListener(t,e=>{e.preventDefault();drop.classList.remove('over')}));
drop.addEventListener('drop',e=>{const f=[...(e.dataTransfer?.files||[])].find(f=>f.type.startsWith('image/'));if(f)decodeFile(f)});
document.addEventListener('paste',e=>{const f=[...(e.clipboardData?.files||[])].find(f=>f.type.startsWith('image/'));if(f){decodeFile(f);return}
  const t=e.clipboardData?.getData('text');if(t&&document.activeElement===document.body&&/^https?:\/\//i.test(t.trim()))show(t.trim())});
$('textGo').addEventListener('click',()=>{const t=$('textIn').value.trim();if(t)show(t)});
$('textIn').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('textGo').click()}});

/* ---------- camera ---------- */
let stream=null,camT=null;
async function startCam(){
  try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false})}catch(e){$('status').textContent='Camera access was blocked. Upload a photo instead.';return}
  const v=$('cam');v.srcObject=stream;v.hidden=false;await v.play().catch(()=>{});$('camBtn').textContent='Stop camera';$('status').textContent='Point your camera at the QR code…';
  const c=document.createElement('canvas');
  const tick=async()=>{if(!stream)return;if(v.videoWidth){const s=Math.min(1,900/Math.max(v.videoWidth,v.videoHeight));c.width=Math.round(v.videoWidth*s);c.height=Math.round(v.videoHeight*s);c.getContext('2d',{willReadFrequently:true}).drawImage(v,0,0,c.width,c.height);
    try{const t=await decodeCanvas(c);if(t){$('status').textContent='';show(t);return}}catch(e){}}camT=setTimeout(tick,250)};
  tick();
}
function stopCam(){if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}clearTimeout(camT);$('cam').hidden=true;$('camBtn').textContent='Use camera';if($('status').textContent.startsWith('Point'))$('status').textContent=''}
$('camBtn').addEventListener('click',()=>{stream?stopCam():startCam()});
if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)$('camBtn').hidden=true;
}
