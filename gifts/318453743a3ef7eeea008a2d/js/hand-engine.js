// One warm slot shared by the letter and the camera session; this module never opens a camera.
const WASM = new URL('../vendor/mediapipe/wasm',import.meta.url).href;
const MODEL = new URL('../vendor/mediapipe/models/hand_landmarker.task',import.meta.url).href;
let slot=null, seq=0;
const mark=k=>globalThis.performance?.mark?.('winter14:'+k);
function state(v){document.documentElement.dataset.handEngine=v;mark('engine-'+v);}
function assertLive(s){if(s.dead)throw new Error('Warm-up discarded');}
function newSlot(warm){
    const s={dead:false,model:null,id:++seq,controller:typeof AbortController==='function'?new AbortController():null};
    slot=s; state('loading');
    document.documentElement.dataset.handEngineAttempts=String(s.id);
    // Let the fold and extraction paint. Start network immediately; a fast visitor can skip the gate.
    let unblock=null;
    const onPaint=()=>unblock?.();
    const gate=warm && document.documentElement.dataset.letterPainted!=='1'
      ? new Promise(resolve=>{unblock=resolve;window.addEventListener('winter:letter-painted',onPaint);})
      : Promise.resolve();
    s.unblock=()=>{window.removeEventListener?.('winter:letter-painted',onPaint);onPaint();unblock=null;};
    s.promise=(async()=>{
        const [bytes,lib]=await Promise.all([
          fetch(MODEL,{signal:s.controller?.signal,credentials:'same-origin'}).then(async r=>{
            if(!r.ok)throw new Error('Model HTTP '+r.status);return new Uint8Array(await r.arrayBuffer());}),
          import('@mediapipe/tasks-vision').then(async mod=>({ctor:mod.HandLandmarker,vision:await mod.FilesetResolver.forVisionTasks(WASM)}))
        ]);
        await gate; assertLive(s);
        const make=delegate=>lib.ctor.createFromOptions(lib.vision,{baseOptions:{delegate,modelAssetBuffer:bytes},runningMode:'VIDEO',numHands:1});
        let model;
        try {model=await make('GPU');}
        catch(e){assertLive(s);mark('engine-cpu-fallback');model=await make('CPU');}
        if(s.dead){model.close();assertLive(s);}
        s.model=model;state('ready');return model;
    })().catch(e=>{if(slot===s){slot=null;state('failed');}throw e;}).finally(s.unblock);
    return s;
}
export function prewarmHandEngine(){
    return (slot||newSlot(true)).promise.then(()=>undefined);
}
export async function claimHandEngine(){
    const inherited=!!slot;
    let s=slot||newSlot(false);
    s.unblock();
    let model;
    try {model=await s.promise;}
    catch(e){
        // If a speculative warm-up failed just as the visitor entered, permit one fresh attempt.
        if(!inherited||s.dead||slot)throw e;
        s=newSlot(false);model=await s.promise;
    }
    if(s!==slot || s.dead)throw new Error('Detector already released');
    slot=null;s.model=null;state('claimed');return model;
}
export function discardWarmHandEngine(){
    const s=slot;if(!s)return;
    slot=null;s.dead=true;s.unblock();s.controller?.abort();try{s.model?.close();}catch{}s.model=null;state('idle');
}
window.addEventListener('pagehide',discardWarmHandEngine);
