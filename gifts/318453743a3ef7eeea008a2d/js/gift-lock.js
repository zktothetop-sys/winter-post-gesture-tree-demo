// The bearer key stays in the URL fragment. No analytics, key storage or external API.
const part=/^#k=([A-Za-z0-9_-]{43})$/.exec(location.hash);
const aad=new TextEncoder(), utf8=new TextDecoder();
let key, letter;
export function hasKey(){return !!part;}
function bytes(s){return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));}
function sessionKey(){
    if(!part || !globalThis.crypto?.subtle)throw Error('GIFT_KEY_UNAVAILABLE');
    return key||(key=crypto.subtle.importKey('raw',bytes(part[1]),'AES-GCM',false,['decrypt']));
}
async function openBox(label){
    const k=await sessionKey();
    const url=new URL('../vault/'+label+'.enc',import.meta.url);
    const res=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer'});
    if(!res.ok)throw Error('GIFT_FETCH');
    const b=new Uint8Array(await res.arrayBuffer());
    if(b.length<29)throw Error('GIFT_FORMAT');
    return crypto.subtle.decrypt({name:'AES-GCM',iv:b.subarray(0,12),additionalData:aad.encode('winter-gift/1/'+label),tagLength:128},k,b.subarray(12));
}
export async function unlock(){
    const data=JSON.parse(utf8.decode(await openBox('letter')));
    if(typeof data.salutation!=='string' || typeof data.signature!=='string'||!Array.isArray(data.paragraphs)||!data.paragraphs.every(p=>typeof p==='string'))throw Error('GIFT_FORMAT');
    letter=data;
}
export function getLetter(){if(!letter)throw Error('GIFT_LOCKED');return letter;}
export async function photoBlob(n){
    if(!letter || !Number.isInteger(n)||n<1||n>13)throw Error('GIFT_LOCKED');
    const label='photo-'+String(n).padStart(2,'0');
    return URL.createObjectURL(new Blob([await openBox(label)],{type:'image/webp'}));
}
