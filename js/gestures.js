import { CONFIG, STATE } from './config.js';
import { particleSystem } from './particle.js';
import { setStatus, setDebug } from './ui.js';

const WASM = new URL('../vendor/mediapipe/wasm',import.meta.url).href;
const MODEL = new URL('../vendor/mediapipe/models/hand_landmarker.task',import.meta.url).href;
const MODE_LABEL = { TREE:'握拳 · 聚成树', SCATTER:'张掌 · 散为星云', FOCUS:'捏合 · 放大画片' };
let active=null, video, button, preview;
const stopTracks = s => s?.getTracks().forEach(t => t.stop());
function log(code, value) {
    console.info('[冬夜留影 1.0]', code, value ?? '');
    document.documentElement.dataset.cameraEvent=code;
}
function setPhase(phase) {
    button.dataset.phase=phase;
    button.textContent=phase==='idle'?'开启手势':phase==='starting'?'取消开启':'关闭手势';
    button.setAttribute('aria-pressed',String(phase==='running'));
}
function stop(message, code='STOP') {
    const a=active;
    active=null;
    if(a) { cancelAnimationFrame(a.raf); clearTimeout(a.timer); stopTracks(a.stream); try {a.model?.close();} catch{} }
    video.pause(); video.srcObject=null; preview.hidden=true;
    STATE.hand.detected=false; STATE.mode='TREE'; STATE.focusTarget=null;
    setPhase('idle'); setStatus(message); log(code);
}
export function bindGestures() {
    video=document.querySelector('#webcam'); button=document.querySelector('#camera-toggle');
    preview=document.querySelector('#webcam-wrapper');
    button.disabled=false; setPhase('idle'); setStatus('开启后，将手完整放入取景框');
    button.addEventListener('click',()=>active?stop('手势已关闭，可随时重新开启'):start());
    document.addEventListener('visibilitychange',()=>{if(document.hidden && active)stop('已暂停摄像头，点「开启手势」继续','HIDDEN')});
    window.addEventListener('pagehide',()=>{if(active) stop('已关闭摄像头','PAGEHIDE')});
}
async function start() {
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
        for(const track of stream.getVideoTracks()) track.addEventListener('ended',()=>{if(a===active)stop('摄像头已断开，可点按钮重试','CAMERA_ENDED')},{once:true});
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
            if(video.readyState>=2 && video.videoWidth && now-a.lastTime>=70 && video.currentTime!==a.lastVideo) {
                a.lastTime=now; a.lastVideo=video.currentTime;
                try {processGestures(a.model.detectForVideo(video,now)); a.errors=0;}
                catch(e){if(++a.errors>=8){stop('识别暂时中断，点「开启手势」重试','DETECT_ERROR');return;}}
            }
            a.raf=requestAnimationFrame(frame);
        };
        a.raf=requestAnimationFrame(frame);
    } catch(e) {
        if(a!==active)return;
        const messages={NotAllowedError:'未获相机权限。请在浏览器网站设置中允许相机，再点开启。',NotFoundError:'没有找到可用摄像头，请在带摄像头的手机上打开。',NotReadableError:'摄像头正被占用，请关闭其他相机应用后重试。'};
        stop(stage==='model'?'手势模型未能启动，请检查网络并用新版 Safari 或 Chrome 重试。':messages[e.name]||'摄像头启动失败，请用系统浏览器打开后重试。',stage.toUpperCase()+'_'+e.name);
    }
}

function processGestures(result) {
    if (!result.landmarks?.length) {
        STATE.hand.detected = false;
        setStatus('请将一只手完整放入取景框');
        setDebug('—');
        return;
    }

    const lm = result.landmarks[0];
    const wrist = lm[0];
    const middleMCP = lm[9];   // 中指指根

    // 以「手腕→中指指根」为基准长度，抵消远近带来的尺度差异。
    // 这道门槛必须在写 STATE.hand 之前：手太小说明人离得很远或识别不稳，
    // 此时的坐标抖得厉害，一旦写进去就会直接甩动 SCATTER 模式下的视角。
    const handSize = Math.hypot(middleMCP.x - wrist.x, middleMCP.y - wrist.y);
    if (handSize < CONFIG.gestures.minHandSize) {
        STATE.hand.detected = false;
        return;
    }

    STATE.hand.detected = true;

    // 取负号做镜像：预览画面用 CSS scaleX(-1) 翻转过（照镜子的直觉），
    // 而 MediaPipe 给的是未翻转的原始坐标。不翻的话，用户看着预览里手往右移，
    // 树却往反方向转 —— 画面和操作对不上。
    STATE.hand.x = -(middleMCP.x - 0.5) * 2;
    STATE.hand.y = (middleMCP.y - 0.5) * 2;

    const tips = [lm[8], lm[12], lm[16], lm[20]];
    const avgTipDist =
        tips.reduce((sum, t) => sum + Math.hypot(t.x - wrist.x, t.y - wrist.y), 0) / tips.length;

    const extensionRatio = avgTipDist / handSize;
    const pinchRatio = Math.hypot(lm[4].x - lm[8].x, lm[4].y - lm[8].y) / handSize;

    setDebug(
        `size ${handSize.toFixed(3)} · ext ${extensionRatio.toFixed(2)} · pinch ${pinchRatio.toFixed(2)}`
    );

    const g = CONFIG.gestures;

    // 先判握拳：否则大拇指贴近食指时会被误判成「捏合」
    if (extensionRatio < g.fistExtensionRatio) {
        STATE.mode = 'TREE';
        STATE.focusTarget = null;
    } else if (pinchRatio < g.pinchRatio) {
        if (STATE.mode !== 'FOCUS') {
            STATE.mode = 'FOCUS';
            const photos = particleSystem.filter((p) => p.type === 'PHOTO');
            STATE.focusTarget = photos.length
                ? photos[Math.floor(Math.random() * photos.length)].mesh
                : null;
        }
    } else if (extensionRatio > g.openExtensionRatio) {
        STATE.mode = 'SCATTER';
        STATE.focusTarget = null;
    }

    setStatus(MODE_LABEL[STATE.mode] ?? STATE.mode);
}
