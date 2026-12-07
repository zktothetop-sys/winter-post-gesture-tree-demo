import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CONFIG, STATE } from './config.js';

export let scene,camera,renderer,composer,controls,mainGroup;
export const clock=new THREE.Clock();
const lens=Math.tan(Math.PI*21/180), radius=32;
let galaxy, spiral, gas, grains, reduced;
let lastGroundTime=0, groundLight=1, lastMode='TREE', waveStart=-99, waveOut=true;
function resize(){
    const c=renderer.domElement.parentElement,w=Math.max(1,c.clientWidth||innerWidth),h=Math.max(1,c.clientHeight||innerHeight),a=w/h;
    camera.aspect=a;
    const d=Math.max(51.5,9.9/(lens*a));
    if(!controls.enabled||!STATE.userControllingCamera) camera.position.set(0,5.7,d);
    const scale=THREE.MathUtils.clamp(d*lens*a*1.23/radius,.32,1.08);
    if(galaxy) galaxy.scale.set(scale,1,Math.min(scale,.67));
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,CONFIG.render.pixelRatio,Math.sqrt(2360000/(w*h))));
    renderer.setSize(w,h,false);controls.update();
}
export function initScene(){
    reduced=matchMedia('(prefers-reduced-motion: reduce)');
    scene=new THREE.Scene();scene.background=new THREE.Color(0x020104);scene.fog=new THREE.FogExp2(0x030205,.0045);
    camera=new THREE.PerspectiveCamera(42,1,.1,280);camera.position.set(0,5.7,51.5);
    renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
    document.getElementById('canvas-container').appendChild(renderer.domElement);renderer.domElement.style.cssText='display:block;width:100%;height:100%';
    mainGroup=new THREE.Group();scene.add(mainGroup);
    scene.add(new THREE.HemisphereLight(0xfff3fa,0x5c4964,1.55));
    const key=new THREE.DirectionalLight(0xffefdb,2.95);key.position.set(-7,18,15);scene.add(key);
    const rim=new THREE.DirectionalLight(0xd0bbff,1.9);rim.position.set(9,8,-9);scene.add(rim);
    controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.065;controls.enablePan=false;
    controls.touches.ONE=null;controls.touches.TWO=null;controls.enabled=!matchMedia('(pointer:coarse)').matches;
    controls.minDistance=CONFIG.camera.minDistance;controls.maxDistance=CONFIG.camera.maxDistance;controls.target.set(0,-.6,0);
    controls.addEventListener('start',()=>STATE.userControllingCamera=true);controls.addEventListener('end',()=>STATE.userControllingCamera=false);
    createGalaxy();resize();window.addEventListener('resize',resize);
    composer={render:()=>{
        const mode=STATE.mode, now=clock.elapsedTime, dt=Math.min(.1,Math.max(0,now-lastGroundTime));lastGroundTime=now;
        if(mode!==lastMode){
            // Only the nearby grains catch this wave; never blink the whole frame.
            waveStart=mode==='FOCUS'?-99:now;waveOut=mode==='SCATTER';lastMode=mode;
        }
        const goal=mode==='FOCUS'?.28:mode==='SCATTER'?.73:1;
        groundLight+=(goal-groundLight)*(1-Math.exp(-dt*9));const level=groundLight;
        const age=(now-waveStart)/1.65, alive=age>=0 && age<1 && !reduced.matches;
        grains.uniforms.wave.value=alive?(waveOut?age:1-age):-2;
        spiral.rotation.y=reduced.matches ? 0 : clock.elapsedTime*.025;
        gas.uniforms.power.value=level;grains.uniforms.power.value=level;
        grains.uniforms.time.value=reduced.matches ? 0 : clock.elapsedTime;
        grains.uniforms.pr.value=renderer.getPixelRatio();renderer.render(scene,camera);
    }};
}
function seeded(s){return ()=>{s=Math.imul(s,1664525)+1013904223>>>0;return s/4294967296;};}
// A small seamless luminosity map supplies turbulent dust structure to a single gas plane.
function cloudMap(){
    const side=128,bits=new Uint8Array(side*side*4),rand=seeded(43581),grids=[4,8,16,32,64].map(n=>{
        const values=Float32Array.from({length:n*n},rand);return {n,values};
    });
    for(let y=0;y<side;y++)for(let x=0;x<side;x++){
        let fb=0,weight=.52;
        for(const {n,values} of grids){
            const fx=x*n/side,fy=y*n/side,ix=Math.floor(fx),iy=Math.floor(fy);
            const dx=fx-ix,dy=fy-iy,u=dx*dx*(3-2*dx),v=dy*dy*(3-2*dy);
            const at=(i,j)=>values[(j%n)*n+i%n];
            fb+=(THREE.MathUtils.lerp(THREE.MathUtils.lerp(at(ix,iy),at(ix+1,iy),u),THREE.MathUtils.lerp(at(ix,iy+1),at(ix+1,iy+1),u),v))*weight;
            weight*=.5;
        }
        const i=(y*side+x)*4;bits[i]=bits[i+1]=bits[i+2]=Math.round(255*fb);bits[i+3]=255;
    }
    const tex=new THREE.DataTexture(bits,side,side,THREE.RGBAFormat);tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
    tex.magFilter=THREE.LinearFilter;tex.minFilter=THREE.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;return tex;
}
function createGalaxy(){
    galaxy=new THREE.Group();galaxy.position.y=-12.3;scene.add(galaxy);spiral=new THREE.Group();galaxy.add(spiral);
    gas=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.FrontSide,blending:THREE.AdditiveBlending,
        uniforms:{power:{value:1},clouds:{value:cloudMap()}},
        vertexShader:'varying vec2 v; void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:`varying vec2 v;uniform float power;uniform sampler2D clouds;
        void main(){
            float r=length(v);if(r>=1.)discard;
            float a=atan(v.y,v.x+.00001), sw=-1.18+8.65*pow(r,.72)+.18*sin(r*7.1);
            // Asymmetric, porous shoulders: the broad cloud is a different scale
            // from the filament grooves, not a blurred ring behind every star.
            float coarse=texture2D(clouds,v*.88+.19).r, fine=texture2D(clouds,v*3.75-.38).r;
            float cloudsMix=clamp(.53+.73*(coarse-.48)+.58*(fine-.48),0.,1.);
            float w=3.*(a-sw)+.98*(coarse-.48)+.31*(fine-.48);
            float fade=1.-smoothstep(.79,1.,r);
            float m=sin(.5*w),sh=sin(.5*(w-.63)),c=sin(.5*(w+.86+.28*sin(14.*r)));
            float swell=exp(-sh*sh*3.45),cloud=exp(-m*m*8.5);
            float vein=exp(-m*m*49.)*(.72+.28*sin(27.*r+2.*a));
            float sister=exp(-c*c*20.)*(.58+.42*sin(20.*r+1.7*a));
            float patches=.65+.35*sin(1.75*a+15.*r+coarse*4.);
            vec3 haze=mix(vec3(.38,.18,.83),vec3(.86,.32,.80),cloudsMix);
            vec3 ink=mix(vec3(.60,.32,.99),vec3(.99,.53,.84),.5+.5*sin(12.*r-2.1*a+fine));
            float lit=.46+.88*cloudsMix;
            vec3 arms=(haze*(.43*swell+.32*cloud)*lit*patches
                      +ink*(.42*vein+.32*sister)*(.60+.67*cloudsMix))*smoothstep(.035,.18,r);
            vec3 light=arms+vec3(.36,.12,.60)*(.065+.085*cloudsMix)*exp(-r*r*1.4)
                      +vec3(1.,.67,.43)*.72*exp(-r*r*58.)+vec3(.99,.39,.58)*.20*exp(-r*r*13.);
            gl_FragColor=vec4(light,fade*power);
        }`});
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(radius*2,radius*2),gas);mesh.rotation.x=-Math.PI/2;mesh.renderOrder=-6;spiral.add(mesh);
    const n=CONFIG.particles.count<1400?7300:CONFIG.particles.count<1800?9700:13300;
    const rng=seeded(102413), p=new Float32Array(3*n), props=new Float32Array(3*n);
    for(let i=0;i<n;i++){
        const k=3*i,r=Math.pow(rng(),.69)*.99, arm=Math.floor(rng()*3), loose=rng(), spread=(rng()+rng()+rng()-1.5);
        const sw=-1.18+8.65*Math.pow(r,.72)+.18*Math.sin(r*7.1);
        let th=sw+arm*Math.PI*2/3+spread*(.25+.35*r);
        if(loose<.31) th-=.27+.10*Math.sin(13*r);
        if(loose>.72) th+=spread*(loose>.94?4.1:1.08);
        p[k]=Math.cos(th)*r*radius;p[k+1]=.035+rng()*.21;p[k+2]=-Math.sin(th)*r*radius;
        props[k]=r;props[k+1]=rng();props[k+2]=rng();
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('data',new THREE.BufferAttribute(props,3));
    grains=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{time:{value:0},pr:{value:1},power:{value:1},wave:{value:-2}},
        vertexShader:`attribute vec3 data;uniform float time,pr,power,wave;varying vec3 tint;varying float lum,facet;
        void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;
        float b=pow(data.y,4.5),spark=smoothstep(.965,.994,data.y);
        float gleam=smoothstep(.30,.98,sin(time*(1.02+.45*data.z)+83.*data.z+34.*data.x));
        float ripple=1.-smoothstep(.012,.105,abs(data.x-wave));
        facet=spark*(.25+.75*gleam);
        gl_PointSize=clamp((1.85+2.65*b+facet*5.0+ripple*b*1.3)*pr*clamp(52./-mv.z,.75,1.65),1.5,21.);
        tint=mix(vec3(1.,.71,.42),mix(vec3(.69,.44,.99),vec3(1.,.69,.88),data.z),smoothstep(.07,.36,data.x));
        tint=mix(tint,vec3(1.,.94,1.),.50*facet);
        lum=(.30+.81*b+.55*facet+ripple*(.08+.34*b))*(.89+.11*sin(31.*data.z+time*.85))*(1.-smoothstep(.84,1.,data.x))*power;}`,
        fragmentShader:`varying vec3 tint;varying float lum,facet;void main(){vec2 q=2.*gl_PointCoord-1.;float rr=dot(q,q);if(rr>1.)discard;
        vec2 ax=abs(q);float blades=exp(-28.*min(ax.x,ax.y)-2.2*max(ax.x,ax.y));
        gl_FragColor=vec4(tint,lum*(mix(.80*exp(-rr*4.3)+.20*exp(-rr*1.55),.68*exp(-rr*13.)+.58*blades,facet)));}`});
    const pts=new THREE.Points(g,grains);pts.renderOrder=-5;spiral.add(pts);
}
