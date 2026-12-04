import * as THREE from 'three';

/**
 * 帧率无关的阻尼系数。
 *
 * 原来到处写的 `lerp(a, b, k * dt)` 在高刷屏上会明显更快/更慢，
 * 用 1 - e^(-k·dt) 才能保证 60Hz 和 144Hz 下的手感一致。
 */
export function damp(k, dt) {
    return 1 - Math.exp(-k * dt);
}

/** 生成拐杖糖的红白斜条纹贴图。 */
export function createCaneTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#880000';
    ctx.beginPath();
    for (let i = -128; i < 256; i += 32) {
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 32, 128);
        ctx.lineTo(i + 16, 128);
        ctx.lineTo(i - 16, 0);
    }
    ctx.fill();

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(3, 3);
    return texture;
}

/** 生成一个软边圆点，用作雪花贴图。 */
export function createSnowflakeTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');

    const gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.5, 'rgba(255,255,255,0.6)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 32, 32);

    return new THREE.CanvasTexture(canvas);
}

/**
 * 生成一张占位「照片」。
 *
 * 当本地没有照片、外链示例图又加载不出来（网络不通，或者图床链接过期）时兜底，
 * 保证这棵树上永远挂得住东西 —— 项目 clone 下来离线也能完整看到效果。
 */
export function createPlaceholderTexture(index) {
    // Small original, seeded winter prints: no fonts, images or network to fetch.
    const editions = [
        ['Polar night','#10203f','#759da9','#384d69','#172d43'], ['Rose dusk','#452946','#e99689','#765674','#4a3c50'],
        ['Blue hour','#122946','#80bcda','#426680','#25465f'], ['Pine valley','#193c3a','#b7ca9e','#476d61','#294c43'],
        ['Snow moon','#52536a','#cfbdad','#7a7789','#53596d'], ['Ember lake','#4d3443','#f2b474','#987262','#553f4c'],
        ['Silver lake','#263850','#b4cecf','#677d8a','#354958'], ['Aurora','#193449','#82d9b3','#537e84','#213e4f'],
        ['First light','#49415b','#efd0b1','#9b8398','#5d556f'], ['Glacier','#244b66','#c1ddd5','#708f9a','#3c6073'],
        ['Violet pass','#362a57','#bca5d2','#715b91','#42375e'], ['Candle snow','#3d333a','#d4b479','#877b67','#504b48']
    ];
    const ix = ((index % editions.length) + editions.length) % editions.length;
    const [title, zenith, horizon, distant, close] = editions[ix];
    const W = 384, H = 304, artBottom = 260;
    const canvas = document.createElement('canvas');
    canvas.width = W * 2; canvas.height = H * 2;
    const c = canvas.getContext('2d');
    c.scale(2,2); // retina winter print
    let seed = (ix + 1) * 89143;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const disk = (x,y,r,fill) => { c.fillStyle=fill; c.beginPath(); c.arc(x,y,r,0,2*Math.PI); c.fill(); };
    const polygon = (points,fill) => {
        c.fillStyle=fill; c.beginPath(); c.moveTo(points[0][0],points[0][1]);
        for (let j=1;j<points.length;j++) c.lineTo(points[j][0],points[j][1]);
        c.closePath(); c.fill();
    };
    c.fillStyle='#efe3c9'; c.fillRect(0,0,W,H);
    c.save(); c.beginPath(); c.rect(9,9,W-18,artBottom-9); c.clip();
    const sky=c.createLinearGradient(0,0,0,artBottom); sky.addColorStop(0,zenith); sky.addColorStop(1,horizon);
    c.fillStyle=sky; c.fillRect(0,0,W,artBottom);
    for(let j=0;j<40;j++) disk(14+rnd()*(W-28),15+rnd()*116,.5+rnd()*1.3,'rgba(255,245,216,.76)');
    const mx=44+rnd()*(W-88), my=49+rnd()*44, mr=14+rnd()*13;
    disk(mx,my,mr,'#ffe6a9');
    if(ix%4!==0){ // Paint just the shadowed portion of the moon.
        c.save(); c.beginPath(); c.arc(mx,my,mr,0,2*Math.PI); c.clip();
        disk(mx+([0,1.05,-.68,.48][ix%4])*mr,my-3,mr,sky); c.restore();
    }
    const ridge = (base,amplitude,fill) => {
        const points = [[-32,base+14]], peaks=[];
        for(let x=-15;x<W+70;){ const tip=[x+19+rnd()*30,base-amplitude*(.35+rnd()*.65)];points.push(tip);peaks.push(tip);
            x=tip[0]+29+rnd()*50;points.push([x,base-9+rnd()*17]);}
        polygon([...points,[W+100,artBottom],[-40,artBottom]],fill);
        for (const tip of peaks) {
            const at=points.indexOf(tip),L=points[at-1],R=points[at+1],t=.36;
            polygon([[tip[0]+(L[0]-tip[0])*t,tip[1]+(L[1]-tip[1])*t],tip,[tip[0]+(R[0]-tip[0])*t,tip[1]+(R[1]-tip[1])*t],[tip[0]+4,tip[1]+7],[tip[0]-3,tip[1]+12]],'#eadfca');
        }
    };
    ridge(170,62,distant); ridge(207,39,close);
    const line = 218+rnd()*12;
    polygon([[0,line+4],[75,line-3],[163,line+3],[235,line-5],[322,line],[W,line-3],[W,artBottom],[0,artBottom]],'#c7c8bb');
    for(let j=0;j<25;j++){
        const x=rnd()*W,y=line-1+rnd()*33,h=3+rnd()*14;
        polygon([[x-h*.30,y],[x,y-h],[x+h*.30,y]],close);
    }
    if(ix%3===1){
        const x=75+rnd()*205,y=line+6;
        c.fillStyle='#4f403d';c.fillRect(x,y-13,22,13);
        polygon([[x-3,y-13],[x+9,y-24],[x+26,y-13]],'#ece4cf');
        c.fillStyle='#ffdb87';c.fillRect(x+5,y-9,4,5);c.fillRect(x+14,y-9,4,5);
    }
    c.restore();
    c.fillStyle=close; c.font='italic 22px Georgia, serif';c.fillText(title,14,288,273);
    c.textAlign='right';c.font='13px monospace';c.fillText(String(ix+1).padStart(2,'0')+' / 12',W-13,285);
    const texture=new THREE.CanvasTexture(canvas);
    texture.colorSpace=THREE.SRGBColorSpace;
    return texture;
}
