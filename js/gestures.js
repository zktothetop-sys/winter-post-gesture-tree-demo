import { CONFIG, STATE } from './config.js';
import { particleSystem } from './particle.js';
import { setStatus, setDebug } from './ui.js';

const WASM = new URL('../vendor/mediapipe/wasm',import.meta.url).href;
const MODEL = new URL('../vendor/mediapipe/models/hand_landmarker.task',import.meta.url).href;
const MODE_LABEL = { TREE:'握拳 · 聚成树', SCATTER:'张掌 · 散为星云', FOCUS:'捏合 · 放大画片' };
let active=null, video, button, preview;
const stopTracks = s => s?.getTracks().forEach(t => t.stop());
function log(code, value) {
    console.info('[冬夜留影 1.3]', code, value ?? '');
    document.documentElement.dataset.cameraEvent=code;
}
function setPhase(phase) {
    button.dataset.phase=phase;
    // The whole artwork is the optional camera-activation hit area; no visible UI.
    button.textContent='';
    button.hidden = phase!=='idle';
    button.disabled = button.hidden;
    button.setAttribute('aria-label','轻点画面以启用相机手势');
    button.setAttribute('aria-pressed',String(phase==='running'));
}
function handPose(p) {const d=document.documentElement.dataset;if(d.handPose!==p)d.handPose=p;}
function stop(message, code='STOP') {
    const a=active;
    active=null;
    if(a) { cancelAnimationFrame(a.raf); clearTimeout(a.timer); stopTracks(a.stream); try {a.model?.close();} catch{} }
    video.pause(); video.srcObject=null; preview.hidden=true;
    STATE.hand.detected=false; STATE.mode='TREE'; STATE.focusTarget=null;
    handPose(''); setPhase('idle'); setStatus(message); log(code);
}
export function bindGestures() {
    video=document.querySelector('#webcam'); button=document.querySelector('#camera-toggle');
    preview=document.querySelector('#webcam-wrapper');
    let decided=false, foreground=0;
    setPhase('idle'); setStatus('将整只手放在手机前方');
    button.addEventListener('click',()=>{decided=true; ++foreground; if(!document.hidden && !active) start('tap');});
    async function firstVisit() {
        if (document.hidden || decided || active) return;
        decided=true;
        const token=foreground;
        document.documentElement.dataset.cameraSource='auto';
        try {
            const permissions=navigator.permissions;
            if (permissions && (await permissions.query({name:'camera'})).state==='denied') {
                if (!active && token===foreground && !document.hidden) {
                    setStatus('未获摄像头权限，可在浏览器网站设置中允许。');
                    log('CAMERA_NotAllowedError');
                }
                return;
            }
        } catch {} // Some WebViews don't implement Permissions.query('camera').
        if (!active && token===foreground && !document.hidden) start('auto');
    }
    // A visibility change is never an unauthorized retry after an actual attempt.
    document.addEventListener('visibilitychange',()=>{
        if(document.hidden){++foreground; if(active)stop('相机已暂停，轻点画面可继续','HIDDEN');}
        else if(!decided) firstVisit();
    });
    window.addEventListener('pagehide',()=>{++foreground; if(active) stop('已关闭摄像头','PAGEHIDE');});
    firstVisit();
}
async function start(source) {
    document.documentElement.dataset.cameraSource=source;
    if(!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        return stop('请用 Safari 或 Chrome 直接打开 HTTPS 链接后重试','NO_CAMERA_API');
    }
    const a={stream:null,model:null,raf:0, lastVideo:-1,lastTime:-Infinity, errors:0};
    active=a; setPhase('starting'); setStatus('请允许使用前置摄像头'); log('REQUEST');
    let stage='camera';
    try {
        const stream=await navigator.mediaDevices.getUserMedia({audio:false, video:{
            facingMode:{ideal:'user'},width:{ideal:640},height:{ideal:480},frameRate:{ideal:24,max:30}
        }});
        if(a!==active) { stopTracks(stream); return; }
        a.stream=stream;
        for(const track of stream.getVideoTracks()) track.addEventListener('ended',()=>{if(a===active)stop('摄像头已断开，可轻点画面重试','CAMERA_ENDED')},{once:true});
        video.srcObject=stream; video.muted=true; preview.hidden=false; await video.play();
        if (a!==active) return;
        stage='model'; setStatus('正在加载手势模型，首次打开请稍候…');
        a.timer=setTimeout(()=>{if(a===active && !a.model)setStatus('模型加载中，可等待或取消后重试')},12000);
        const {FilesetResolver,HandLandmarker}=await import('@mediapipe/tasks-vision');
        if(a!==active)return;
        const vision=await FilesetResolver.forVisionTasks(WASM);
        const make=delegate=>HandLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:MODEL,delegate},runningMode:'VIDEO',numHands:1});
        if(a!==active)return;
        let model;
        try { model=await make('GPU'); }
        catch(err) { if(a!==active)return; log('CPU_FALLBACK',err.name); model=await make('CPU'); }
        if(a!==active){model.close();return;}
        clearTimeout(a.timer); a.model=model; setPhase('running'); setStatus('伸出一只手，试试张掌'); log('READY');
        const frame=now=>{
            if(a!==active)return;
            if(video.readyState>=2 && video.videoWidth && now-a.lastTime>=40 && video.currentTime!==a.lastVideo) {
                a.lastTime=now; a.lastVideo=video.currentTime;
                try {processGestures(a.model.detectForVideo(video,now)); a.errors=0;}
                catch(e){if(++a.errors>=8){stop('识别暂时中断，轻点画面重试','DETECT_ERROR');return;}}
            }
            a.raf=requestAnimationFrame(frame);
        };
        a.raf=requestAnimationFrame(frame);
    } catch(e) {
        if(a!==active)return;
        const messages={NotAllowedError:'未获相机权限。请在浏览器网站设置中允许相机，再轻点画面。',NotFoundError:'没有找到可用摄像头，请在带摄像头的手机上打开。',NotReadableError:'摄像头正被占用，请关闭其他相机应用后重试。'};
        stop(stage==='model'?'手势模型未能启动，请检查网络并用新版 Safari 或 Chrome 重试。':messages[e.name]||'摄像头启动失败，请用系统浏览器打开后重试。',stage.toUpperCase()+'_'+e.name);
    }
}

function processGestures(result) {
    if (!result.landmarks?.length) {
        handPose(''); STATE.hand.detected = false;
        setStatus('请将一只手完整放入取景框');
        setDebug('—');
        return;
    }

    const lm = result.landmarks[0];
    const middle = lm[9];
    // x and y are normalized against different image dimensions (portrait video
    // differs considerably from landscape). Compare in equal physical pixel units.
    const hOverW = video.videoHeight>0 && video.videoWidth>0 ? video.videoHeight/video.videoWidth : 1;
    const dist=(a,b)=>Math.hypot(lm[a].x-lm[b].x,(lm[a].y-lm[b].y)*hOverW);
    const palm=Math.max(dist(0,9), dist(5,17)*.94);
    if (!(palm >= CONFIG.gestures.minHandSize * Math.min(1,hOverW))) {
        handPose(''); STATE.hand.detected=false; return;
    }
    STATE.hand.detected=true;
    STATE.hand.x=-(middle.x-.5)*2;
    STATE.hand.y=(middle.y-.5)*2;
    const reach=i=>dist(0,i)/palm;
    const index=reach(8), m=reach(12), r=reach(16), p=reach(20);
    const others=(m+r+p)/3, ext=(index+m+r+p)/4;
    const pinch=dist(4,8)/palm;
    const contact=pinch < (STATE.mode==='FOCUS' ? CONFIG.gestures.pinchReleaseRatio : CONFIG.gestures.pinchRatio);
    // A real fist can put thumb and index tips close together too. Reject that
    // compact folded configuration rather than vetoing a pinch just because the
    // other three fingers are curled. The old mean-extension-first rule did that.
    const anyFree=Math.max(m,r,p)>1.54;
    const projectedIndex=index>1.35 || (index>1.03 && index>others+.23);
    const foldedIndex=dist(5,8)/palm<.52;
    const compact=!anyFree && others<1.39 && !projectedIndex && foldedIndex;
    const looksFist=ext<CONFIG.gestures.fistExtensionRatio;
    setDebug('palm='+palm.toFixed(2)+' pinch='+pinch.toFixed(2)+' reach='+ext.toFixed(2));
    if(contact && !compact && (anyFree || projectedIndex || !looksFist ||
            (dist(5,8)/palm>.60 && index>1.02))) {
        if(STATE.mode!=='FOCUS' || !STATE.focusTarget) {
            const photos=particleSystem.filter(p=>p.type==='PHOTO');
            if(photos.length) {
                STATE.focusTarget=photos[Math.floor(Math.random()*photos.length)].mesh;
                STATE.mode='FOCUS';
            }
        }
    } else if(looksFist && (compact || !contact)) {
        STATE.mode='TREE'; STATE.focusTarget=null;
    } else if(ext>CONFIG.gestures.openExtensionRatio && !contact) {
        STATE.mode='SCATTER'; STATE.focusTarget=null;
    }
    handPose(STATE.mode); setStatus(MODE_LABEL[STATE.mode] || '');
}
