import { letter } from './letter-content.js';

const byId=id=>document.getElementById(id), intro=byId('letter-intro'), sheet=byId('letter-sheet');
const open=byId('open-envelope'),enter=byId('enter-tree'),scene=byId('tree-scene'),root=document.documentElement;
const reduced=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const mark=k=>globalThis.performance?.mark?.('winter14:'+k);
root.dataset.experience='sealed';
byId('letter-salutation').textContent=letter.salutation;
for(const copy of letter.paragraphs){const p=document.createElement('p');p.textContent=copy;byId('letter-body').appendChild(p);}
byId('letter-signature').textContent=letter.signature;
function warm(){
    // Never await the detector from the letter UI. A slow network must not prevent reading.
    void import('./hand-engine.js').then(m=>{
        if(!document.hidden && ['opening','reading'].includes(intro.dataset.phase))return m.prewarmHandEngine();
    }).catch(()=>mark('prewarm-unavailable'));
}
function phase(name){intro.dataset.phase=name;root.dataset.experience=name;mark(name);}
open.addEventListener('click',()=>{
    if(intro.dataset.phase!=='sealed')return;
    phase('opening');open.disabled=true;warm();
    setTimeout(()=>{
        phase('reading');sheet.inert=false;sheet.removeAttribute('inert');
        try{sheet.focus({preventScroll:true});}catch{sheet.focus();}
        // Paint the fully extracted sheet before MediaPipe can occupy the main thread.
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
            root.dataset.letterPainted='1';
            window.dispatchEvent(new Event('winter:letter-painted'));
        }));

    },reduced()?60:900);
});
enter.addEventListener('click',()=>{
    if(intro.dataset.phase!=='reading')return;
    phase('leaving');enter.disabled=true;
    setTimeout(async()=>{
        intro.hidden=true;intro.setAttribute('inert','');
        scene.hidden=false;scene.inert=false;scene.removeAttribute('inert');
        root.dataset.experience='tree';mark('tree');
        try{await import('./main.js');}
        catch{const el=byId('loader');el.hidden=false;el.textContent='圣诞树还没加载好，请检查网络，刷新后重新拆信。';}
    },reduced()?50:280);
});
// On bfcache return following pagehide, warm only if still reading; no camera permission here.
window.addEventListener('pageshow',e=>{if(e.persisted && ['reading','opening'].includes(intro.dataset.phase))warm();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&['reading','opening'].includes(intro.dataset.phase))warm();});
