import * as THREE from 'three';
import { scene, renderer, camera } from './scene.js';
import { STATE } from './config.js';

let field, meteor, reduced, skyTime=0, focusLight=1;
const frac=x=>x-Math.floor(x);
function randSource(s){return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
export function createSnow(){
    // Jittered low-discrepancy placement: low tiers and the first frame both see a complete sky.
    const n=1780,xyz=new Float32Array(n*3),traits=new Float32Array(n*4),rand=randSource(197312);
    for(let i=0;i<n;i++){
        const j=i*3,k=i*4;
        xyz[j]=2*frac(.236+i*.754877666+(.5-rand())*.069)-1;
        xyz[j+1]=2*frac(.713+i*.569840291+(.5-rand())*.061)-1;
        xyz[j+2]=rand();
        traits[k]=rand();traits[k+1]=rand();traits[k+2]=rand()*Math.PI*2;traits[k+3]=rand();
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(xyz,3));
    g.setAttribute('trait',new THREE.BufferAttribute(traits,4));
    const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
        uniforms:{t:{value:0},pr:{value:1},light:{value:1},pan:{value:new THREE.Vector2()}},
        vertexShader:`attribute vec4 trait;uniform float t,pr,light;uniform vec2 pan;
        varying vec3 tint;varying float lum,kind,flash;
        float sq(float x){return x*x;}
        void main(){
            float depth=position.z;
            vec2 xy=mod(position.xy+pan*(.010+.041*depth)+1.,2.)-1.;
            kind=depth<.59 ? 0. : (depth<.85 ? 1. : (depth<.925 ? 2. : 3.));
            float phase=trait.z,pulse=.5+.5*sin(t*(.83+1.34*trait.w)+phase);
            float crest=pulse*pulse*pulse,scint=.5+.5*sin(t*(1.69+.77*trait.x)+2.39*phase);
            flash=crest*(.75+.25*scint);
            float size;
            if(kind<.5){size=1.80+1.25*trait.x;lum=(.43+.33*trait.y)*(.48+.52*pulse);}
            else if(kind<1.5){size=2.35+1.75*trait.x+1.45*crest;lum=(.48+.32*trait.x)*(.47+.54*pulse);}
            else if(kind<2.5){size=4.9+4.5*trait.x+1.55*pulse;lum=(.25+.22*trait.x)*(.50+.51*pulse);}
            else{size=7.1+4.8*trait.x+flash*(9.1+3.*trait.w);lum=.46+.25*trait.x+.92*flash;}
            float side=1.-.59*exp(-sq(xy.x/.32)-sq((xy.y-.18)/.74));
            float crown=1.-.65*exp(-sq(xy.x/.21)-sq((xy.y-.71)/.18));
            float disk=1.-.59*exp(-sq((xy.y+.61)/.22));
            lum*=side*crown*disk*light;
            tint=mix(vec3(.80,.69,1.),vec3(1.,.95,.90),trait.y);
            if(trait.y<.20)tint=mix(vec3(.71,.82,1.),vec3(.83,.78,1.),trait.x);
            gl_Position=vec4(xy,.99998,1.);gl_PointSize=pr*size;
        }`,
        fragmentShader:`varying vec3 tint;varying float lum,kind,flash;
        void main(){
            vec2 p=abs(2.*gl_PointCoord-1.);float r=length(p);if(r>1.)discard;
            float power;
            if(kind<1.5){power=exp(-4.15*r*r);}
            else if(kind<2.5){power=.72*exp(-6.*r*r)+.12*exp(-1.4*r*r);}
            else {
                float axis=min(p.x,p.y),len=max(p.x,p.y);
                float ray=exp(-axis*(31.+18.*len))*(1.-smoothstep(.05,.99,len));
                power=exp(-78.*r*r)+.28*exp(-10.*r*r)+(.31+.46*flash)*ray;
            }
            gl_FragColor=vec4(tint,lum*power*(1.-smoothstep(.83,1.,r)));
        }`});
    field=new THREE.Points(g,material);field.frustumCulled=false;field.renderOrder=-12;scene.add(field);
    reduced=matchMedia('(prefers-reduced-motion: reduce)');
    createMeteor();
}
// All trajectories stay off center. One thin trail at a time, behind the galaxy and tree.
const paths=[
    [-1.06,.88,-.28,.46], [.48,1.02,.95,.51], [.92,.49,.41,.24],
    [-.97,.45,-.48,.18], [.29,1.03,.90,.72], [-.59,.97,-1.02,.62]
];
function createMeteor(){
    const uniforms={head:{value:new THREE.Vector2()},axis:{value:new THREE.Vector2()},viewport:{value:new THREE.Vector2(1,1)},tail:{value:55},power:{value:0}};
    const m=new THREE.ShaderMaterial({uniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
        vertexShader:`uniform vec2 head,axis,viewport;uniform float tail;varying vec2 trail;
        void main(){
            trail=vec2(mix(-1.,.13,uv.x),2.*uv.y-1.);
            vec2 px=axis*trail.x*tail+vec2(-axis.y,axis.x)*trail.y*3.5;
            gl_Position=vec4(head+2.*px/viewport,.99998,1.);
        }`,
        fragmentShader:`varying vec2 trail;uniform float power;
        void main(){
            float back=max(0.,-trail.x),y=abs(trail.y);
            float taper=(1.-smoothstep(.04,1.,back))*exp(-back*2.6);
            float line=exp(-y*(7.+11.*back))*taper*(1.-smoothstep(-.03,.013,trail.x));
            float core=exp(-trail.x*trail.x*1150.-y*y*6.);
            float halo=.12*exp(-trail.x*trail.x*230.-y*y*2.);
            vec3 tone=mix(vec3(.74,.60,1.),vec3(1.,.96,.89),1.-smoothstep(.015,.59,back));
            gl_FragColor=vec4(tone,(line*.79+core+halo)*power);
        }`});
    meteor=new THREE.Mesh(new THREE.PlaneGeometry(2,2),m);meteor.frustumCulled=false;
    meteor.renderOrder=-11;meteor.visible=false;scene.add(meteor);
}
export function updateSnow(dt){
    if(!field)return;
    const c=renderer.domElement,w=Math.max(1,c.clientWidth),h=Math.max(1,c.clientHeight);
    const count=Math.max(490,Math.min(1780,Math.round(w*h/450)));
    if(field.geometry.drawRange.count!==count)field.geometry.setDrawRange(0,count);
    const still=reduced.matches,delta=Math.max(0,Math.min(.1,dt||0));
    if(!still)skyTime+=delta;
    const target=STATE.mode==='FOCUS' ? .31 : 1;
    focusLight=still?target:focusLight+(target-focusLight)*(1-Math.exp(-13*delta));
    const u=field.material.uniforms;u.t.value=still?0:skyTime;u.light.value=focusLight;u.pr.value=renderer.getPixelRatio();
    if(still)u.pan.value.set(0,0);else u.pan.value.set(Math.sin(camera.rotation.y),Math.sin(camera.rotation.x));
    const when=skyTime-2.7,period=10.4,seq=Math.floor(when/period),part=when-seq*period,span=1.47;
    meteor.visible=!still && STATE.mode!=='FOCUS' && when>=0 && part<span;
    if(!meteor.visible)return;
    const p=paths[seq%paths.length],s=part/span,dx=p[2]-p[0],dy=p[3]-p[1],v=meteor.material.uniforms;
    v.head.value.set(p[0]+dx*s,p[1]+dy*s);v.axis.value.set(dx*w,dy*h).normalize();v.viewport.value.set(w,h);
    v.tail.value=THREE.MathUtils.clamp(Math.min(w,h)*.16,32,101);
    v.power.value=.79*THREE.MathUtils.smoothstep(s,0,.18)*(1-THREE.MathUtils.smoothstep(s,.67,1));
}
