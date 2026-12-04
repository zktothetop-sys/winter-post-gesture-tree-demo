import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CONFIG, STATE } from './config.js';
export let scene,camera,renderer,composer,controls,mainGroup;
export const clock=new THREE.Clock();
function resize(){
    const c=renderer.domElement.parentElement,w=Math.max(1,c.clientWidth||innerWidth),h=Math.max(1,c.clientHeight||innerHeight),a=w/h;
    camera.aspect=a;
    if(!controls.enabled||!STATE.userControllingCamera)camera.position.set(0,1.05,Math.max(42,9.55/(Math.tan(Math.PI*21/180)*a)));
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,CONFIG.render.pixelRatio,Math.sqrt(2360000/(w*h))));
    renderer.setSize(w,h,false);controls.update();
}
export function initScene(){
    scene=new THREE.Scene();scene.background=new THREE.Color(CONFIG.colors.bg);scene.fog=new THREE.FogExp2(CONFIG.colors.fog,.006);
    camera=new THREE.PerspectiveCamera(42,1,.1,280);camera.position.set(0,1.05,48);
    renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
    document.getElementById('canvas-container').appendChild(renderer.domElement);renderer.domElement.style.cssText='display:block;width:100%;height:100%';
    mainGroup=new THREE.Group();scene.add(mainGroup);
    scene.add(new THREE.HemisphereLight(0xfff1dc,0x405846,1.75));
    const key=new THREE.DirectionalLight(0xffe0a2,3.15);key.position.set(-7,18,15);scene.add(key);
    const rim=new THREE.DirectionalLight(0x9dddd8,1.85);rim.position.set(9,8,-9);scene.add(rim);
    controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.065;controls.enablePan=false;
    controls.touches.ONE=null;controls.touches.TWO=null;controls.enabled=!matchMedia('(pointer:coarse)').matches;
    controls.minDistance=CONFIG.camera.minDistance;controls.maxDistance=CONFIG.camera.maxDistance;controls.target.set(0,.65,0);
    controls.addEventListener('start',()=>STATE.userControllingCamera=true);controls.addEventListener('end',()=>STATE.userControllingCamera=false);
    // Analytic soft lamp halos replace multi-target bloom; MSAA applies directly to the tree.
    composer={render:()=>renderer.render(scene,camera)};
    resize();addFloor();window.addEventListener('resize',resize);
}
function addFloor(){
    const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
        vertexShader:'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:'varying vec2 v;void main(){float r=length(v);float p=exp(-r*r*9.5)*.25+exp(-r*r*2.2)*.047;float ring=exp(-abs(r-.61)*240.)*.11;float a=(p+ring)*(1.-smoothstep(.72,1.,r));gl_FragColor=vec4(.99,.69,.29,a);}'});
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(29,29),mat);floor.rotation.x=-Math.PI*.5;floor.position.y=-12.55;floor.renderOrder=-3;scene.add(floor);
}