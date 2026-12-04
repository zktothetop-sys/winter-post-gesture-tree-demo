// The fir is generated once as botanical sprays. Foliage and lights share a GPU
// morph instead of recomputing a matrix for every leaf on the camera thread.
import * as THREE from 'three';
import { CONFIG,STATE } from './config.js';
import { mainGroup,camera,clock,renderer } from './scene.js';

const TAU=Math.PI*2;
let rng=27121825; function rand(){rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296;}
const uMorph={value:0},uDim={value:1},uTime={value:0},uPx={value:1};
const uniforms={morph:uMorph,dim:uDim,tm:uTime,px:uPx};
let star,ornaments=[],oldTime=0;
const treeY=t=>(t-.5)*CONFIG.particles.treeHeight;
const radius=t=>CONFIG.particles.treeRadius*Math.pow(Math.max(0,1-t),.89);
function cloud(){
    const z=rand()*2-1,a=rand()*TAU,r=9+rand()*13,k=Math.sqrt(1-z*z)*r;
    return [Math.cos(a)*k,z*r,Math.sin(a)*k];
}
function polar(r,a,y){return [Math.cos(a)*r,y,Math.sin(a)*r];}
const sprigVertex=`attribute vec3 shade;attribute vec3 drift;uniform float morph;varying vec3 col;
void main(){col=shade;vec3 p=mix(position,drift+position*.18,morph);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`;
const sprigFragment=`varying vec3 col;uniform float dim;void main(){gl_FragColor=vec4(col*dim,1.);}`;
function firNeedles(){
    const verts=[],colors=[],targets=[];
    function vertex(p,color,gain,d){verts.push(...p);colors.push(color[0]*gain,color[1]*gain,color[2]*gain);targets.push(...d);}
    function tri(p,q,r,c,d){vertex(p,c,.49,d);vertex(q,c,.91,d);vertex(r,c,1.16,d);}
    const layers=CONFIG.activeQuality==='high'?31:CONFIG.activeQuality==='medium'?28:25;
    for(let li=0;li<layers;li++){
        const t=(li+.35)/layers,by=treeY(t),maxr=radius(t);
        const rays=Math.max(5,Math.round(7+9*(1-t)));
        for(let ray=0;ray<rays;ray++){
            const a=TAU*ray/rays+li*2.39996+(rand()-.5)*.15,ca=Math.cos(a),sa=Math.sin(a);
            const reach=maxr*(.81+.2*rand()),sag=(.24+.68*(1-t))*(.82+.3*rand()),jitter=(rand()-.5)*.36;
            const basis=(r,side,y)=>[r*ca-side*sa,y,r*sa+side*ca];
            const colorGain=.8+.40*rand(),d=cloud();
            function path(u){return by+jitter+.49*(1-t)-sag*Math.sin(2.3*u)+.35*u*u;}
            const n=Math.round(4+5*(1-t));
            // Dark rich interior silhouettes bridge the airy needles. Broken lobes,
            // not a continuous cone, give backlit space between branch tiers.
            for(let j=0;j<n;j++){
                const u=.045+.88*j/n,tipU=u+.10,base=reach*u;
                const width=(.086+.175*Math.pow(1-u,.7))*reach*(.7+.3*rand());
                for(const side of [-1,1]){
                    const st=basis(base,0,path(u)),en=basis(reach*tipU,side*width,path(u)+.29);
                    const bark=[.073*colorGain,.175*colorGain,.137*colorGain];
                    tri(st,basis(base+.15,side*.045,path(u)-.055),en,bark,d);
                    const ns=CONFIG.activeQuality==='high'?9:7;
                    const leafCloud=cloud();
                    for(let b=0;b<ns;b++){
                        const v=(b+.35)/ns,ar=base+(reach*tipU-base)*v;
                        const az=side*width*v,ay=path(u)+.29*v-.08*Math.sin(Math.PI*v);
                        const len=(.13+.32*(1-t)*(.75+.5*rand())+.11*(1-v)),w=.027+.028*(1-t);
                        const evergreen=rand()>.86;
                        const val=(.67+.51*rand())*(.83+.2*v)*colorGain;
                        const tint=evergreen?[.36*val,.56*val,.415*val]:[.105*val,.41*val,.28*val];
                        const needleDirection=b%2===0?-1:1;
                        const tip=basis(ar+len*(.26+.76*rand()),az+side*len*(.40+.75*rand())*needleDirection,ay+.15+rand()*.23);
                        tri(basis(ar-w,az,ay-.04),basis(ar+w,az+side*.022,ay+.045),tip,tint,leafCloud);
                    }
                }
            }
        }
    }
    const geometry=new THREE.BufferGeometry();
    for(const [name,arr] of [['position',verts],['shade',colors],['drift',targets]])geometry.setAttribute(name,new THREE.Float32BufferAttribute(arr,3));
    const mesh=new THREE.Mesh(geometry,new THREE.ShaderMaterial({uniforms,side:THREE.DoubleSide,vertexShader:sprigVertex,fragmentShader:sprigFragment}));
    mesh.frustumCulled=false;mainGroup.add(mesh);
}
function lamps(){
    const pos=[],target=[],color=[],sizes=[],seeds=[],kinds=[];
    const add=(p,c,s,k,seed=rand())=>{pos.push(...p);target.push(...cloud());color.push(...c);sizes.push(s);seeds.push(seed);kinds.push(k);};
    // Closely spaced champagne bulbs form a narrow helical garland. Each is
    // still an individual soft, antialiased light with a slightly different wick.
    const turns=4.45,N=CONFIG.activeQuality==='high'?870:650;
    for(let i=0;i<N;i++){
        const t=.025+.955*(i/(N-1)),a=t*TAU*turns+.48;
        const r=radius(t)*(1.006+.014*Math.sin(3*a))+.055;
        const y=treeY(t)-.22*(1-t)*Math.pow(Math.sin(a+.4),2);
        const p=polar(r+(rand()-.5)*.15,a+(rand()-.5)*.012,y+(rand()-.5)*.085);
        const v=.62+rand()*.38;
        add(p,[1,.70+.21*rand(),.30+.30*rand()],(.23+.31*rand())*v,i%19===0?1:0);
    }
    const sparks=CONFIG.particles.count;
    for(let i=0;i<sparks;i++){
        const t=.01+.98*(1-Math.sqrt(rand())),a=rand()*TAU,r=radius(t)*(.69+.37*rand());
        const warm=rand()>.35,white=rand()>.93;
        const c=white?[.87,.99,.92]:warm?[1,.71+.16*rand(),.42+.18*rand()]:[.32,.70+.19*rand(),.57];
        add(polar(r,a,treeY(t)),c,rand()>.975?.63:.105+rand()*.20,rand()>.87?1:0);
    }
    // Hovering golden motes right at the foot make the tree feel grounded.
    for(let i=0;i<140;i++){const a=rand()*TAU,r=(.3+Math.sqrt(rand())*.78)*CONFIG.particles.treeRadius;add(polar(r,a,treeY(0)-.30+rand()*.16),[.91,.62,.28],.10+rand()*.12,0);}
    const g=new THREE.BufferGeometry();
    for(const [field,data,n] of [['position',pos,3],['drift',target,3],['shade',color,3],['size',sizes,1],['seed',seeds,1],['kind',kinds,1]])g.setAttribute(field,new THREE.Float32BufferAttribute(data,n));
    const mat=new THREE.ShaderMaterial({uniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
        vertexShader:`attribute vec3 drift,shade;attribute float size,seed,kind;uniform float tm,morph,px,dim;varying vec3 col;varying float k,shine;
        void main(){vec3 p=mix(position,drift,morph);p.y+=morph*.19*sin(tm*.5+seed*20.);vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(px*size*(1.+morph*.40)/max(4.,-mv.z),1.3,57.);col=shade;k=kind;shine=(.84+.16*sin(tm*(.9+seed)+seed*36.))*dim;}`,
        fragmentShader:`varying vec3 col;varying float k,shine;void main(){vec2 uv=gl_PointCoord*2.-1.;float rr=dot(uv,uv);if(rr>1.)discard;
        float glow=.35*exp(-4.8*rr)+.75*exp(-24.*rr);float core=exp(-50.*rr);
        float star=(exp(-abs(uv.x)*55.)*exp(-abs(uv.y)*4.3)+exp(-abs(uv.y)*55.)*exp(-abs(uv.x)*4.3))*.44*k;
        gl_FragColor=vec4(mix(col,vec3(1.,.99,.91),core*.72),min(1.,(glow+star)*shine)*(1.-smoothstep(.74,1.,rr)));}`});
    const pts=new THREE.Points(g,mat);pts.frustumCulled=false;pts.renderOrder=1;mainGroup.add(pts);
}
function baubles(){
    const sphere=new THREE.SphereGeometry(1,18,14),cap=new THREE.CylinderGeometry(.34,.41,.26,10);
    const palette=[0xae1838,0xaa1937,0xdf4350,0xcf9b49,0xcdd3bc];
    const mats=palette.map(color=>new THREE.MeshStandardMaterial({color,metalness:.32,roughness:.22}));
    const gold=new THREE.MeshStandardMaterial({color:0xdbb978,metalness:.32,roughness:.32});
    // Batched pieces; their glints come from the lights, not flat square pixels.
    const count=32,balls=new THREE.InstancedMesh(sphere,new THREE.MeshStandardMaterial({metalness:.26,roughness:.22}),count);
    const caps=new THREE.InstancedMesh(cap,gold,count); caps.frustumCulled=balls.frustumCulled=false;
    mainGroup.add(balls,caps);const tmp=new THREE.Object3D();
    for(let i=0;i<count;i++){
        const t=.10+.81*i/count,a=i*2.4+.31,r=radius(t)*.98,cc=polar(r,a,treeY(t));
        const p=new THREE.Vector3(...cc),s=(.12+rand()*.14)*(1.03-.45*t);
        balls.setColorAt(i,mats[i%palette.length].color);
        ornaments.push({balls,caps,tmp,i,p,s,d:new THREE.Vector3(...cloud())});
    }
    mats.forEach(m=>m.dispose());moveBaubles(0);
}
function moveBaubles(m){
    for(const {balls,caps,tmp,i,p,s,d} of ornaments){
        tmp.position.copy(p).lerp(d,m);tmp.scale.setScalar(s*(1+m*.25));tmp.updateMatrix();balls.setMatrixAt(i,tmp.matrix);
        tmp.position.y+=tmp.scale.y*.99;tmp.updateMatrix();caps.setMatrixAt(i,tmp.matrix);
    }
    if(ornaments.length){ornaments[0].balls.instanceMatrix.needsUpdate=true;ornaments[0].caps.instanceMatrix.needsUpdate=true;}
}
function starTop(){
    const group=new THREE.Group(),outer=1.17,inner=.52;
    function outline(scale){
        return Array.from({length:10},(_,i)=>{const a=Math.PI/2+i*Math.PI/5,r=(i%2?inner:outer)*scale;return new THREE.Vector2(Math.cos(a)*r,Math.sin(a)*r);});
    }
    const poly=new THREE.Shape(outline(1));poly.closePath();const hole=new THREE.Path(outline(.77).reverse());hole.closePath();poly.holes.push(hole);
    const ring=new THREE.Mesh(new THREE.ExtrudeGeometry(poly,{depth:.075,bevelEnabled:true,bevelSegments:3,bevelSize:.025,bevelThickness:.035}),
        new THREE.MeshStandardMaterial({color:0xffe9af,emissive:0xffbd63,emissiveIntensity:.65,metalness:.24,roughness:.25,side:THREE.DoubleSide}));
    group.add(ring); const sz=128,c=document.createElement('canvas');c.width=c.height=sz;const ctx=c.getContext('2d');
    const gr=ctx.createRadialGradient(64,64,0,64,64,64);
    gr.addColorStop(0,'rgba(255,223,132,.80)');gr.addColorStop(.1,'rgba(255,223,132,.50)');gr.addColorStop(.35,'rgba(255,176,68,.18)');gr.addColorStop(1,'rgba(255,155,55,0)');
    ctx.fillStyle=gr;ctx.fillRect(0,0,128,128);const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
    const halo=new THREE.Sprite(new THREE.SpriteMaterial({map,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false,opacity:.62}));
    halo.position.z=-.10;halo.scale.setScalar(5.3);group.add(halo);
    const jewels=new THREE.MeshBasicMaterial({color:0xfff5d9,toneMapped:false});
    const bead=new THREE.SphereGeometry(.055,10,8);
    for(const p of outline(.97)){const gem=new THREE.Mesh(bead,jewels);gem.position.set(p.x,p.y,.11);group.add(gem);}
    group.position.y=treeY(1)+.65;mainGroup.add(group);star=group;
}
export function createTree(){firNeedles();lamps();baubles();starTop();}
export function createDust(){/* Sparkles and dust are in the same GPU batch. */}
export function updateStar(){
    const now=clock.elapsedTime,dt=Math.min(.10,Math.max(0,now-oldTime));oldTime=now;
    const target=STATE.mode==='TREE'?0:1,prev=uMorph.value;
    uMorph.value=target+(prev-target)*Math.exp(-dt*4);
    uDim.value+=( (STATE.mode==='FOCUS'?.36:1)-uDim.value)*(1-Math.exp(-dt*8));
    uTime.value=now;uPx.value=renderer.domElement.height*.5/(Math.tan(camera.fov*Math.PI/360));
    if(Math.abs(prev-uMorph.value)>.00001)moveBaubles(uMorph.value);
    if(star){star.lookAt(camera.position);star.scale.setScalar((1-uMorph.value)*(.995+.012*Math.sin(now*1.42)));star.visible=uMorph.value<.995;}
}