/* QR code encoder (ISO/IEC 18004), versions 1-40, error correction L/M/Q/H.
   Numeric, alphanumeric and byte (UTF-8) modes. Runs in browsers and Node. No dependencies. */
(function(root){
'use strict';
const ECL={L:0,M:1,Q:2,H:3};
const FORMAT_BITS=[1,0,3,2]; // L,M,Q,H
const ECC_PER_BLOCK=[
 [-1,7,10,15,20,26,18,20,24,30,18,20,24,26,30,22,24,28,30,28,28,28,28,30,30,26,28,30,30,30,30,30,30,30,30,30,30,30,30,30,30],
 [-1,10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26,26,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28],
 [-1,13,22,18,26,18,24,18,22,20,24,28,26,24,20,30,24,28,28,26,30,28,30,30,30,30,28,30,30,30,30,30,30,30,30,30,30,30,30,30,30],
 [-1,17,28,22,16,22,28,26,26,24,28,24,28,22,24,24,30,28,28,26,28,30,24,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30]];
const NUM_BLOCKS=[
 [-1,1,1,1,1,1,2,2,2,2,4,4,4,4,4,6,6,6,6,7,8,8,9,9,10,12,12,12,13,14,15,16,17,18,19,19,20,21,22,24,25],
 [-1,1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16,17,17,18,20,21,23,25,26,28,29,31,33,35,37,38,40,43,45,47,49],
 [-1,1,1,2,2,4,4,6,6,8,8,8,10,12,16,12,17,16,18,21,20,23,23,25,27,29,34,34,35,38,40,43,45,48,51,53,56,59,62,65,68],
 [-1,1,1,2,4,4,4,5,6,8,8,11,11,16,16,18,16,19,21,25,25,25,34,30,32,35,37,40,42,45,48,51,54,57,60,63,66,70,74,77,81]];
const ALNUM='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';

function rawModules(v){let r=(16*v+128)*v+64;if(v>=2){const n=Math.floor(v/7)+2;r-=(25*n-10)*n-55;if(v>=7)r-=36}return r}
function dataCodewords(v,e){return Math.floor(rawModules(v)/8)-ECC_PER_BLOCK[e][v]*NUM_BLOCKS[e][v]}
function utf8(s){return Array.from(new TextEncoder().encode(s))}

function makeSegment(text){
  if(/^[0-9]*$/.test(text)){
    const bits=[];for(let i=0;i<text.length;i+=3){const c=text.substr(i,3);push(bits,parseInt(c,10),c.length*3+1)}
    return{mode:1,count:text.length,bits,cc:[10,12,14]};
  }
  if(new RegExp('^['+ALNUM.replace(/[\-\/$*+.]/g,'\\$&')+']*$').test(text)){
    const bits=[];let i;for(i=0;i+2<=text.length;i+=2)push(bits,ALNUM.indexOf(text[i])*45+ALNUM.indexOf(text[i+1]),11);
    if(i<text.length)push(bits,ALNUM.indexOf(text[i]),6);
    return{mode:2,count:text.length,bits,cc:[9,11,13]};
  }
  const b=utf8(text),bits=[];for(const x of b)push(bits,x,8);
  return{mode:4,count:b.length,bits,cc:[8,16,16]};
}
function push(arr,val,len){for(let i=len-1;i>=0;i--)arr.push((val>>>i)&1)}
function ccBits(seg,v){return seg.cc[v<=9?0:v<=26?1:2]}
function segBits(seg,v){const c=ccBits(seg,v);if(seg.count>=(1<<c))return Infinity;return 4+c+seg.bits.length}

/* Reed-Solomon over GF(256), poly 0x11D */
function gmul(x,y){let z=0;for(let i=7;i>=0;i--){z=(z<<1)^((z>>>7)*0x11D);z^=((y>>>i)&1)*x}return z}
function rsDivisor(deg){const r=[];for(let i=0;i<deg-1;i++)r.push(0);r.push(1);let root=1;for(let i=0;i<deg;i++){for(let j=0;j<r.length;j++){r[j]=gmul(r[j],root);if(j+1<r.length)r[j]^=r[j+1]}root=gmul(root,2)}return r}
function rsRemainder(data,div){const r=div.map(()=>0);for(const b of data){const f=b^r.shift();r.push(0);div.forEach((c,i)=>{r[i]^=gmul(c,f)})}return r}

function encode(text,opts){
  opts=opts||{};
  let e=ECL[opts.ecl||'M'];if(e===undefined)e=1;
  const minV=opts.minVersion||1,boost=opts.boost!==false;
  const seg=makeSegment(String(text));
  let v,used;
  for(v=minV;;v++){
    if(v>40)throw new Error('Too much data for a QR code. Shorten the text or use a lower error correction level.');
    used=segBits(seg,v);if(used<=dataCodewords(v,e)*8)break;
  }
  if(boost)for(let ne=3;ne>e;ne--)if(used<=dataCodewords(v,ne)*8){e=ne;break}
  const cap=dataCodewords(v,e)*8;
  const bits=[];push(bits,seg.mode,4);push(bits,seg.count,ccBits(seg,v));for(const b of seg.bits)bits.push(b);
  for(let i=0;i<4&&bits.length<cap;i++)bits.push(0);
  while(bits.length%8)bits.push(0);
  for(let p=0xEC;bits.length<cap;p^=0xEC^0x11)push(bits,p,8);
  const data=[];for(let i=0;i<bits.length;i+=8){let x=0;for(let j=0;j<8;j++)x=(x<<1)|bits[i+j];data.push(x)}
  // blocks + ECC + interleave
  const nb=NUM_BLOCKS[e][v],eccLen=ECC_PER_BLOCK[e][v],raw=Math.floor(rawModules(v)/8);
  const nShort=nb-raw%nb,shortLen=Math.floor(raw/nb),div=rsDivisor(eccLen),blocks=[];
  for(let i=0,k=0;i<nb;i++){const d=data.slice(k,k+shortLen-eccLen+(i<nShort?0:1));k+=d.length;const ecc=rsRemainder(d,div);if(i<nShort)d.push(0);blocks.push(d.concat(ecc))}
  const all=[];for(let i=0;i<blocks[0].length;i++)blocks.forEach((b,j)=>{if(i!==shortLen-eccLen||j>=nShort)all.push(b[i])});
  // matrix
  const size=v*4+17,M=[],F=[];for(let y=0;y<size;y++){M.push(new Array(size).fill(false));F.push(new Array(size).fill(false))}
  const set=(x,y,d)=>{M[y][x]=d;F[y][x]=true};
  for(let i=0;i<size;i++){set(6,i,i%2===0);set(i,6,i%2===0)}
  const finder=(cx,cy)=>{for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const d=Math.max(Math.abs(dx),Math.abs(dy)),x=cx+dx,y=cy+dy;if(x>=0&&x<size&&y>=0&&y<size)set(x,y,d!==2&&d!==4)}};
  finder(3,3);finder(size-4,3);finder(3,size-4);
  const al=alignPos(v),n=al.length;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){if((i===0&&j===0)||(i===0&&j===n-1)||(i===n-1&&j===0))continue;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)set(al[i]+dx,al[j]+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1)}
  drawFormat(M,F,size,e,0,true);
  if(v>=7){let r=v;for(let i=0;i<12;i++)r=(r<<1)^((r>>>11)*0x1F25);const b=v<<12|r;for(let i=0;i<18;i++){const bit=((b>>>i)&1)===1,a=size-11+i%3,c=Math.floor(i/3);set(a,c,bit);set(c,a,bit)}}
  // codewords
  let i=0;
  for(let right=size-1;right>=1;right-=2){if(right===6)right=5;
    for(let vert=0;vert<size;vert++)for(let j=0;j<2;j++){const x=right-j,up=((right+1)&2)===0,y=up?size-1-vert:vert;
      if(!F[y][x]&&i<all.length*8){M[y][x]=((all[i>>>3]>>>(7-(i&7)))&1)===1;i++}}}
  // mask
  let mask=opts.mask,best=null;
  if(mask===undefined||mask<0){let min=Infinity;for(let m=0;m<8;m++){applyMask(M,F,size,m);drawFormat(M,F,size,e,m);const p=penalty(M,size);if(p<min){min=p;mask=m}applyMask(M,F,size,m)}}
  applyMask(M,F,size,mask);drawFormat(M,F,size,e,mask);
  return{size,version:v,ecl:'LMQH'[e],mask,modules:M,isFunction:F};
}
function alignPos(v){if(v===1)return[];const n=Math.floor(v/7)+2,step=Math.floor((v*8+n*3+5)/(n*4-4))*2,r=[6];for(let p=v*4+17-7;r.length<n;p-=step)r.splice(1,0,p);return r}
function drawFormat(M,F,size,e,mask){
  const d=FORMAT_BITS[e]<<3|mask;let r=d;for(let i=0;i<10;i++)r=(r<<1)^((r>>>9)*0x537);const b=(d<<10|r)^0x5412;
  const g=i=>((b>>>i)&1)===1,set=(x,y,v)=>{M[y][x]=v;F[y][x]=true};
  for(let i=0;i<=5;i++)set(8,i,g(i));set(8,7,g(6));set(8,8,g(7));set(7,8,g(8));for(let i=9;i<15;i++)set(14-i,8,g(i));
  for(let i=0;i<8;i++)set(size-1-i,8,g(i));for(let i=8;i<15;i++)set(8,size-15+i,g(i));set(8,size-8,true);
}
function applyMask(M,F,size,m){
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){if(F[y][x])continue;let inv;
    switch(m){case 0:inv=(x+y)%2===0;break;case 1:inv=y%2===0;break;case 2:inv=x%3===0;break;case 3:inv=(x+y)%3===0;break;
      case 4:inv=(Math.floor(x/3)+Math.floor(y/2))%2===0;break;case 5:inv=x*y%2+x*y%3===0;break;case 6:inv=(x*y%2+x*y%3)%2===0;break;default:inv=((x+y)%2+x*y%3)%2===0}
    if(inv)M[y][x]=!M[y][x]}
}
function penalty(M,size){
  let p=0,dark=0;
  const line=get=>{let run=1,prev=get(0);const s=[];for(let i=0;i<size;i++)s.push(get(i)?1:0);
    for(let i=1;i<size;i++){const c=get(i);if(c===prev){run++}else{if(run>=5)p+=run-2;run=1;prev=c}}if(run>=5)p+=run-2;
    const str='0000'+s.join('')+'0000';
    for(const pat of ['10111010000','00001011101']){let k=str.indexOf(pat);while(k!==-1){p+=40;k=str.indexOf(pat,k+1)}}};
  for(let y=0;y<size;y++)line(x=>M[y][x]);for(let x=0;x<size;x++)line(y=>M[y][x]);
  for(let y=0;y<size-1;y++)for(let x=0;x<size-1;x++){const c=M[y][x];if(c===M[y][x+1]&&c===M[y+1][x]&&c===M[y+1][x+1])p+=3}
  for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(M[y][x])dark++;
  const total=size*size;p+=(Math.ceil(Math.abs(dark*20-total*10)/total)-1)*10;
  return p;
}
const API={encode,dataCodewords,_alignPos:alignPos};
if(typeof module!=='undefined'&&module.exports)module.exports=API;else root.QR=API;
})(this);
