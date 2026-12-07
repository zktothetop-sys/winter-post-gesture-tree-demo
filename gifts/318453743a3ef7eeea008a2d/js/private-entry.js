import {hasKey,unlock} from './gift-lock.js';
const root=document.documentElement;
function message(txt){
    root.dataset.giftAccess='locked';
    const target=document.getElementById('letter-intro');
    const wrap=document.createElement('div');wrap.className='gift-message';wrap.setAttribute('role','status');
    const title=document.createElement('h1');title.textContent='这是一封私信';
    const p=document.createElement('p');p.textContent=txt;wrap.append(title,p);
    if(hasKey()){
        const copy=document.createElement('button');
        copy.type='button';copy.textContent='复制完整私享链接';
        copy.style.cssText='padding:10px 18px;margin-top:18px;color:#f9edf5;border:1px solid #907984;background:transparent;border-radius:4px';
        const feedback=document.createElement('p');feedback.setAttribute('aria-live','polite');
        copy.addEventListener('click',async()=>{
            const link=location.origin+location.pathname+location.hash;
            try{
                await navigator.clipboard.writeText(link);feedback.textContent='已复制，可粘贴到 Safari 或 Chrome。';
            }catch{
                let input=wrap.querySelector('input');
                if(!input){input=document.createElement('input');input.type='text';input.readOnly=true;input.setAttribute('aria-label','完整私享链接');input.style.cssText='margin-top:12px;width:85%;font-size:16px';wrap.append(input);}
                input.value=link;input.focus();input.select();input.setSelectionRange(0,link.length);feedback.textContent='请长按链接复制，再粘贴到浏览器。';
            }
        });
        wrap.append(copy,feedback);
    }
    target.replaceChildren(wrap);
}
(async()=>{
    if(!hasKey()){message('请用原来的私享二维码打开，或复制完整链接（包括 # 后的部分）到浏览器。');return;}
    if(!globalThis.crypto?.subtle){message('这个浏览器无法解锁信件。请将完整私享链接复制到 Safari 或 Chrome 打开。');return;}
    try {
        root.dataset.giftAccess='unlocking';
        await unlock();
        await import('./letter.js');
        root.dataset.giftAccess='ready';
        if(window.__giftTap)document.getElementById('open-envelope')?.click();
    }catch{message('未能打开这封信。请确认网络正常，再用原来的私享二维码或完整链接重试。');}
})();
