// A single batch of stardust winds into a tapered, free-standing helix.
// The stars, their dispersed positions and their colours never leave the GPU
// during interaction. No bitmap, camera input, network or postprocessing here.
import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { mainGroup, camera, clock, renderer } from './scene.js';

const TAU = Math.PI * 2;
const morph = { value: 0 }, dim = { value: 1 }, elapsed = { value: 0 }, projection = { value: 1 };
const uniforms = { spread: morph, exposure: dim, phase: elapsed, projectionPx: projection };
let state = 0xCEDA2026, crown, oldTime = 0;
const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
function random() { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; }
function gaussian() { return random() + random() + random() + random() - 2; }
function cloud() {
    const z = random() * 2 - 1, a = random() * TAU, r = 8 + 13 * random(), k = Math.sqrt(1-z*z)*r;
    return [k*Math.cos(a), z*r, k*Math.sin(a)];
}
function spine(u) {
    // Crescent-shaped layers: the last two turns gather much closer together at the tip.
    const t = 1 - Math.pow(1 - u, 1.22);
    const a = u * TAU * 5.43 + .41 + .13*Math.sin(u*8.4);
    const r = CONFIG.particles.treeRadius * Math.pow(1-t, .86);
    const y = (t-.487)*CONFIG.particles.treeHeight + .10*(1-t)*Math.sin(a*2);
    return [a, r, y];
}
const ink = {
    plasma: [.49, .16, .85], orchid: [.78, .33, .94], rose: [1., .50, .79],
    lilac: [.77, .69, 1.], pearl: [.98, .89, 1.], ice: [.89, .97, 1.]
};

function stardust() {
    const p=[], drift=[], tint=[], size=[], seed=[], type=[];
    function put(a,r,y,col,diameter,kind) {
        p.push(Math.cos(a)*r,y,Math.sin(a)*r);
        drift.push(...cloud()); tint.push(...col); size.push(diameter);
        seed.push(random()*TAU); type.push(kind);
    }
    const tier=CONFIG.activeQuality;
    const count=tier==='high'?10400:tier==='medium'?8150:6450;
    for(let i=0;i<count;i++){
        const u=1-Math.pow(random(), .70), [a,r,y]=spine(u);
        const w=.24+1.22*Math.pow(1-u,.62), k=random();
        let radial, vertical, color, diameter, kind;
        if(k<.46){
            // The silver surface has two extremely fine, slightly plaited fibres,
            // never a solid neon tube. Every bead can break away from the ribbon.
            const wire=random()<.53?1:-1, weave=Math.sin(a*1.47+.43);
            radial=w*(wire*.36+.37*gaussian());
            vertical=w*(wire*.22*weave+.18+.36*gaussian());
            color=random()<.72?[.97,.99,1.]:random()<.64?ink.ice:ink.pearl;
            diameter=(.15+random()*.22)*(.81+.19*w); kind=random()<.052?1:0;
        }else if(k<.79){
            // Dyed inner edge, with a pink crest and a deep violet underskirt.
            radial=w*(gaussian()*.64-.10);
            vertical=w*(gaussian()*.58-.09);
            color=vertical<-.27*w?(random()<.60?ink.plasma:ink.orchid):
                (random()<.42?ink.rose:random()<.55?ink.orchid:ink.lilac);
            diameter=(.115+.235*random())*(.8+.2*w); kind=0;
        }else if(k<.88){
            // A broad but low-opacity veil is built of separate soft bokeh sprites.
            radial=w*(.64*gaussian()-.08); vertical=w*(.41*gaussian()-.13);
            color=random()<.60?ink.plasma:ink.rose;
            diameter=(.67+.88*random())*(.53+.47*w); kind=2;
        }else if(k<.956){
            const a2=random()*TAU, sy=(random()-.5)*1.6*w;
            put(a2,r*(.61+random()*.41),y+sy,random()<.35?ink.pearl:random()<.5?ink.orchid:ink.rose,
                .085+random()*.20,random()<.08?1:3); continue;
        }else{
            // Step-out stars live just off the edge, still unmistakably part of the tree.
            radial=w*(.30+random()*1.23); vertical=w*gaussian()*.81;
            color=random()<.60?ink.pearl:random()<.65?ink.rose:ink.ice;
            diameter=.30+random()*.38; kind=random()<.37?1:3;
        }
        put(a+gaussian()*.031,Math.max(.01,r+radial),y+vertical,color,diameter,kind);
    }
    // A separate airy core, not more beads on top of the spiral. The black
    // gaps show through while parallax gives the open helix a real interior.
    const innerCount=Math.round(count*.31);
    for(let i=0;i<innerCount;i++){
        const t=1-Math.pow(random(),.51),a=random()*TAU;
        const envelope=CONFIG.particles.treeRadius*Math.pow(1-t,.86);
        const y=(t-.484)*CONFIG.particles.treeHeight;
        const r=envelope*(.08+.88*Math.pow(random(),.55));
        const edge=random(),c=edge<.40?ink.orchid:edge<.76?ink.rose:edge<.88?ink.lilac:ink.pearl;
        const isGlint=random()<.062;
        put(a,r,y,c,(isGlint?.44+random()*.26:.19+.28*random())*(.80+.20*(1-t)),isGlint?1:4);
    }
    const geometry=new THREE.BufferGeometry();
    for(const [key,values,n] of [['position',p,3],['cloudPosition',drift,3],['starColor',tint,3],
        ['diameter',size,1],['seed',seed,1],['kind',type,1]]){
        geometry.setAttribute(key,new THREE.Float32BufferAttribute(values,n));
    }
    const material=new THREE.ShaderMaterial({
        uniforms, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, toneMapped:false,
        vertexShader:`
            attribute vec3 cloudPosition,starColor;
            attribute float diameter,seed,kind;
            uniform float spread,exposure,phase,projectionPx;
            varying vec3 col; varying float form,lum;
            void main() {
                float halo=step(1.5,kind)*(1.-step(2.5,kind));
                float floaty=step(2.5,kind);
                vec3 at=position;
                float t=phase*.37+seed;
                at.x+=sin(t)*(.025+.15*floaty);
                at.y+=sin(t*.91+seed*.8)*(.022+.16*floaty);
                vec3 to=cloudPosition+vec3(sin(t),cos(t*1.1),sin(t*.6+2.))*.32;
                vec4 mv=modelViewMatrix*vec4(mix(at,to,spread),1.);
                float depth=mv.z-(modelViewMatrix*vec4(0.,0.,0.,1.)).z;
                float side=mix(.61,1.,smoothstep(-5.,3.,depth));
                float scint=.82+.18*sin(phase*(.67+seed*.09)+seed*5.);
                lum=mix(side,.83,spread)*scint*exposure;
                col=starColor; form=kind;
                gl_Position=projectionMatrix*mv;
                gl_PointSize=clamp(projectionPx*diameter*mix(1.,1.12,spread)/max(.5,-mv.z),1.45,mix(38.,60.,halo));
            }`,
        fragmentShader:`
            varying vec3 col; varying float form,lum;
            void main(){
                vec2 d=gl_PointCoord*2.-1.; float r2=dot(d,d);
                if(r2>=1.) discard;
                float rim=1.-smoothstep(.65,1.,r2);
                float core=exp(-10.*r2);
                float dotLight=.77*core+.25*exp(-3.6*r2);
                if(form>.5 && form<1.5){
                    vec2 a=abs(d);
                    float rays=exp(-44.*a.x-3.8*a.y)+exp(-44.*a.y-3.8*a.x);
                    dotLight+=rays*.38;
                }
                float halo=step(1.5,form)*(1.-step(2.5,form));
                float intensity=mix(dotLight,.107*exp(-3.9*r2),halo);
                vec3 rgb=mix(col,vec3(1.,.98,1.),core*(1.-halo)*.22);
                gl_FragColor=vec4(rgb,intensity*rim*lum);
            }`
    });
    const points=new THREE.Points(geometry,material);
    points.renderOrder=1;points.frustumCulled=false;mainGroup.add(points);
}

function starTop(){
    // Solid cut-silver star, not a halo substituted for the star. Ten faces
    // surround a raised centre. The pale rim stays legible over the soft light.
    const group=new THREE.Group(), vertices=[],colors=[];
    const outer=1.58,inner=.655;
    function xy(i){
        const a=Math.PI/2+i*Math.PI/5, r=i%2?inner:outer;
        return [Math.cos(a)*r,Math.sin(a)*r];
    }
    const facets=[
        [.91,.95,1.],[.77,.82,.97],[.97,.97,1.],[.83,.89,1.],
        [.98,.99,1.],[.79,.84,.96],[.92,.95,1.],[.75,.82,.95],
        [.99,1.,1.],[.88,.91,1.]
    ];
    for(let i=0;i<10;i++){
        const p=xy(i),q=xy(i+1),c=facets[i],factor=i%2?.97:1;
        vertices.push(0,0,.38,p[0],p[1],0,q[0],q[1],0);
        colors.push(1.,1.,1.,c[0]*factor,c[1]*factor,c[2]*factor,...c);
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    const crystal=new THREE.Mesh(geometry,new THREE.ShaderMaterial({
        vertexColors:true,side:THREE.DoubleSide,toneMapped:false,
        vertexShader:`varying vec3 facet;void main(){facet=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`varying vec3 facet;void main(){gl_FragColor=vec4(facet,1.);}`
    }));
    group.add(crystal);
    // One analytical lens halo instead of full-screen bloom: long silver rays,
    // a pink-violet outer gradient, and a steady bright centre between breaths.
    const halo=new THREE.Mesh(new THREE.PlaneGeometry(10.2,10.2),new THREE.ShaderMaterial({
        uniforms:{phase:elapsed},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,
        vertexShader:`varying vec2 st;void main(){st=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`
            varying vec2 st;uniform float phase;
            void main(){
                vec2 q=st;vec2 b=abs(q);float r=length(q);
                float breath=.93+.07*sin(phase*1.2);
                float core=exp(-4.2*r),veil=exp(-4.4*r*r);
                float flare=exp(-b.x*57.-b.y*3.65)+exp(-b.y*62.-b.x*3.2);
                vec2 v=abs(vec2(q.x+q.y,q.x-q.y))*.707;
                float diagonal=exp(-v.x*69.-v.y*5.2)+exp(-v.y*69.-v.x*5.2);
                float rayPulse=.77+.23*sin(phase*1.52+.4);
                vec3 light=vec3(.53,.31,.83)*veil*.38+vec3(1.,.89,.96)*core*1.16
                    +vec3(.98,.98,1.)*(flare*.89+diagonal*.63)*rayPulse;
                gl_FragColor=vec4(light,breath*(1.-smoothstep(.59,1.,r)));
            }`
    }));
    halo.position.z=-.07;halo.renderOrder=1;group.add(halo);
    // Tight warm-white nucleus floating just above the silver facets; the
    // translucent edges feather down before they can erase the five points.
    const nucleus=new THREE.Mesh(new THREE.PlaneGeometry(3.38,3.38),new THREE.ShaderMaterial({
        uniforms:{phase:elapsed},transparent:true,depthWrite:false,toneMapped:false,
        vertexShader:`varying vec2 st;void main(){st=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`varying vec2 st;uniform float phase;void main(){
            vec2 q=st-vec2(-.018,.026),b=abs(q);float r=length(q);
            float fire=exp(-12.*r*r),gloss=exp(-47.*b.x-4.1*b.y)+exp(-47.*b.y-4.1*b.x);
            vec3 c=mix(vec3(1.,.90,.81),vec3(1.,1.,.98),smoothstep(.32,.88,fire));
            float opacity=clamp(fire*.93+gloss*(.53+.08*sin(phase*1.15)),0.,1.)*(1.-smoothstep(.57,.99,r));
            gl_FragColor=vec4(c,opacity);
        }`
    }));
    nucleus.position.z=.41;nucleus.renderOrder=3;group.add(nucleus);
    group.position.y=spine(1)[2]+1.04;mainGroup.add(group);crown=group;
}

export function createTree(){stardust();starTop();}
export function createDust(){/* Tree dust and glints share one draw call. */}
export function updateStar(){
    const now=clock.elapsedTime,dt=Math.min(.10,Math.max(0,now-oldTime));oldTime=now;
    const target=STATE.mode==='TREE'?0:1;
    morph.value=target+(morph.value-target)*Math.exp(-dt*4.3);
    dim.value+=((STATE.mode==='FOCUS'?.26:1)-dim.value)*(1-Math.exp(-dt*8));
    elapsed.value=still?.matches?0:now;
    projection.value=renderer.domElement.height*.5/Math.tan(camera.fov*Math.PI/360);
    if(crown){
        crown.lookAt(camera.position);
        crown.scale.setScalar((1-morph.value)*(1+.023*Math.sin(elapsed.value*1.2)));
        crown.visible=morph.value<.995;
    }
}
