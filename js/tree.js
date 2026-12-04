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
function current(u,lane){
    if(lane===0)return [5.8*Math.sin(TAU*(u*.91-.205))+.5*Math.sin(u*11),-12.2+24.4*u,2.25*Math.cos(u*7.4)-2.2];
    if(lane===1)return [-7.4+14.5*u,-6.8+12.3*u+5*Math.sin(u*4.3-.46),-4+2.7*Math.sin(u*6)];
    return [4.7*Math.cos(4.7*u+.2),-7.8+16.2*u,3.4*Math.sin(u*4.8)+2.3];
}
function cloud() {
    // Three draws keep the 1.2 tree fixed. The destinations are currents,
    // suspended banks and a small distant background, not a uniform shell.
    const c=random(),u=random(),j=random(),lane=c<.42?0:c<.70?1:2;
    const r=(k)=>{const v=Math.sin(c*730.3+u*219.3+j*70.1+k*87.4)*34568.21;return v-Math.floor(v)-.5;};
    if(c>.81)return [r(1)*21.5,r(2)*29,r(3)*19-2];
    const p=current(u,lane),w=c<.26?.54:c<.42?2.65:c<.55?.66:c<.70?3.1:3.8;
    return [p[0]+(r(1)+r(4))*w,p[1]+(r(2)+r(5))*w*.83,p[2]+r(3)*(3.2+w*1.6)];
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
                vec3 to=cloudPosition+vec3(sin(t*.72+cloudPosition.y*.22),cos(t*.91+cloudPosition.x*.15),sin(t*.6+2.))*.42;
                vec3 stop=mix(to,(modelMatrix*vec4(to,1.)).xyz,.16);
                vec3 world=mix((modelMatrix*vec4(at,1.)).xyz,stop,spread);
                world+=vec3(sin(seed)*2.7,cos(seed)*2.1,1.9)*spread*(1.-spread);
                vec4 mv=viewMatrix*vec4(world,1.);
                float depth=mv.z-(modelViewMatrix*vec4(0.,0.,0.,1.)).z;
                float side=mix(.61,1.,smoothstep(-5.,3.,depth));
                float beat=.5+.5*sin(phase*(1.13+seed*.18)+seed*5.);
                float scint=.56+.39*beat+.19*beat*beat*beat*beat;
                lum=mix(side,.62,spread)*scint*exposure;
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


// A compact five-skin atlas. Facets, strokes and feathered halos stay readable
// at phone scale; the atlas is generated once, not painted frame by frame.
function jewelleryAtlas(){
    const tile=128,canvas=document.createElement('canvas');canvas.width=tile*4;canvas.height=tile*2;
    const c=canvas.getContext('2d');
    function poly(pts,color){
        c.fillStyle=color;c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill();
    }
    function line(pts,color,width){
        c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.lineJoin='round';c.beginPath();
        pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();
    }
    function bloom(x,y,r,a){
        const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba(255,255,255,'+a+')');
        g.addColorStop(.29,'rgba(238,232,255,'+(a*.53)+')');g.addColorStop(1,'rgba(210,195,255,0)');
        c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
    }
    function jewel(n,outer,inner){
        const pts=Array.from({length:n*2},(_,i)=>{const a=i*Math.PI/n-Math.PI/2,r=i%2?inner:outer;return [Math.cos(a)*r,Math.sin(a)*r];});
        poly(pts,'#f1eef7');
        for(let i=0;i<pts.length;i++)poly([[0,0],pts[i],pts[(i+1)%pts.length]],i%2?'#b7b2cb':'#fff');
        bloom(-1,-1,inner*1.3,.90);
    }
    for(let k=0;k<5;k++){
        c.save();c.translate((k%4+.5)*tile,(Math.floor(k/4)+.5)*tile);
        if(k===0){
            bloom(0,0,54,.33);c.save();c.rotate(.77);
            line([[-30,0],[30,0]],'rgba(230,223,255,.68)',2.9);line([[0,-29],[0,29]],'rgba(230,223,255,.68)',2.9);c.restore();
            jewel(4,54,10);bloom(0,0,14,.95);
        }else if(k===1){bloom(0,0,54,.26);jewel(5,48,20);}
        else if(k===2){
            bloom(0,0,48,.22);
            for(let i=0;i<6;i++){
                c.save();c.rotate(i*Math.PI/3);line([[0,0],[0,-49]],'#f6f8ff',5.5);
                line([[-11,-38],[0,-27],[11,-38]],'#e2e1f7',4.6);line([[-13,-25],[0,-15],[13,-25]],'#e6ebff',4.2);c.restore();
            }
            jewel(6,11,6);
        }else if(k===3){
            c.lineCap='round';
            for(const [x,y,w,off] of [[-50,23,5,0],[-41,32,2.4,4],[-39,11,1.8,-4]]){
                const g=c.createLinearGradient(x,y,25,-9);g.addColorStop(0,'rgba(255,255,255,0)');
                g.addColorStop(.62,'rgba(220,215,251,.55)');g.addColorStop(1,'#fff');
                c.strokeStyle=g;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(-11+off,15+off,25,-9);c.stroke();
            }
            c.translate(25,-9);bloom(0,0,28,.69);jewel(4,23,6);
        }else{
            bloom(0,0,47,.23);poly([[0,-44],[26,-4],[2,44],[-25,0]],'#f3effb');
            poly([[0,-44],[4,-3],[-25,0]],'#c4b6d1');poly([[4,-3],[26,-4],[2,44]],'#aca3bc');
            line([[0,-44],[4,-3],[2,44]],'#fff',2.8);
        }
        c.restore();
    }
    const tex=new THREE.CanvasTexture(canvas);tex.flipY=false;tex.generateMipmaps=true;
    tex.minFilter=THREE.LinearMipmapLinearFilter;tex.magFilter=THREE.LinearFilter;return tex;
}

function wanderingJewels(){
    const quantity=CONFIG.activeQuality==='high'?184:CONFIG.activeQuality==='medium'?155:125;
    const p=[],d=[],t=[],props=[],seeds=[],emphasis=[];
    // Choose a few real gaps, not simply random points over the luminous tube.
    // Inspect the projected helix from three adjacent angles once during setup.
    const views=[-.15,.24,.62], traced=views.map(yaw=>{
        const cs=Math.cos(yaw),sn=Math.sin(yaw),pts=[];
        for(let q=0;q<=300;q++){
            const [a,r,y]=spine(q/300),x=r*Math.cos(a),z=r*Math.sin(a);
            pts.push([cs*x+sn*z,y-.12*(-sn*x+cs*z)]);
        }
        return pts;
    }), occupied=[];
    function darkSocket(v,i){
        const [a,r,y]=spine(v),pitch=Math.max(.7,spine(Math.min(1,v+.085))[2]-spine(Math.max(0,v-.085))[2]);
        const nearEdge=i%2===0;
        let best=-1e9,result;
        for(let m=0;m<31;m++){
            const sign=m%2===0?1:-1;
            const az=a+(m*2.39996),rr=r*(nearEdge?1.04:.87)+Math.min(.42,r*.13);
            const x=rr*Math.cos(az),z=rr*Math.sin(az);
            const yy=Math.max(-10.95,Math.min(10.2,y+sign*pitch*(.20+.34*((m*.38197)%1))));
            let score=0;
            for(let k=0;k<views.length;k++){
                const cs=Math.cos(views[k]),sn=Math.sin(views[k]),u=cs*x+sn*z,h=yy-.12*(-sn*x+cs*z);
                let clearance=9;
                for(const [px,py] of traced[k]){
                    const dy=py-h;if(Math.abs(dy)>3.)continue;
                    clearance=Math.min(clearance,(px-u)*(px-u)+dy*dy);
                }
                score+=Math.min(3.8,clearance)*(k===1?.48:.26);
            }
            for(const q of occupied){const dx=q[0]-x,dy=q[1]-yy;score-=Math.max(0,2.4-dx*dx-dy*dy)*1.5;}
            score+=nearEdge?.36*Math.abs(x)/Math.max(.5,r):.20*z/Math.max(.5,r);
            if(score>best){best=score;result=[x,yy,z];}
        }
        occupied.push(result);return result;
    }
    for(let i=0;i<quantity;i++){
        // Half of these stars are visible on the tree. Others emerge only once
        // it opens, so TREE stays legible and SCATTER has its own composition.
        const v=.036+.903*((i*.61803398875)%1),[a,r,y]=spine(v);
        const a2=a+(random()-.5)*(i%3===0?3.4:.48),rr=r*(.70+random()*.37)+.18;
        const oldY=y+(random()-.5)*1.02;
        const accent=i<quantity*.54&&i%3===0&&i%23<17;
        p.push(...(accent?darkSocket(v,i):[Math.cos(a2)*rr,oldY,Math.sin(a2)*rr]));emphasis.push(accent?1:0);
        const lane=i%3,u=((i*.41421356237)+.18*lane)%1,at=current(u,lane);
        const halo=i%4===2?2.5:1.15,z=at[2]+gaussian()*3.8+(i%9===1?4:0);
        d.push(at[0]+gaussian()*halo,at[1]+gaussian()*halo*1.3,z);
        const s=i%23,skin=s<8?0:s<13?1:s<17?2:s<19?3:4;
        const q=random(),color=q<.12?[1.,.77,.49]:q<.41?[.94,.98,1.]:q<.62?[.75,.85,1.]:q<.80?[1.,.70,.90]:[.85,.69,1.];
        t.push(...color);
        const near=Math.max(0,Math.min(1,(z+8)/17));
        const treeSize=i<quantity*.54&&skin!==3?(.60+.70*random())*(skin===0?1.21:1.):0;
        const farSize=(.65+random()*.70+near*.50)*(skin===3?1.4:1.);
        props.push(accent?1.08+.27*((i*.38197)%1):treeSize,farSize,skin,random()*TAU);seeds.push(random()*TAU);
    }
    const g=new THREE.BufferGeometry();
    for(const [name,data,n] of [['position',p,3],['endpoint',d,3],['hue',t,3],['style',props,4],['seed',seeds,1],['sigil',emphasis,1]])
        g.setAttribute(name,new THREE.Float32BufferAttribute(data,n));
    const mat=new THREE.ShaderMaterial({
        uniforms:{...uniforms,atlas:{value:jewelleryAtlas()}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,
        vertexShader:`
            attribute vec3 endpoint,hue;attribute vec4 style;attribute float seed,sigil;
            uniform float phase,spread,projectionPx,exposure;
            varying vec3 tint;varying float light,skin,turn,flare;
            void main(){
                float wave=.5+.5*sin(phase*(1.72+seed*.21)+seed*9.+style.w);
                float glint=wave*wave*wave*wave*wave;
                vec3 endPos=endpoint;
                endPos.x+=sin(phase*.32+endpoint.y*.17+seed*.31)*.50;
                endPos.y+=cos(phase*.33+endpoint.x*.13+seed*.24)*.61;
                vec3 mid=(modelMatrix*vec4(position,1.)).xyz;
                vec3 stop=mix(endPos,(modelMatrix*vec4(endPos,1.)).xyz,.16);
                float arch=spread*(1.-spread);
                vec3 world=mix(mid,stop,spread)+vec3(sin(seed+style.w)*3.4,cos(seed)*2.4,2.8)*arch;
                vec4 mv=viewMatrix*vec4(world,1.);
                float size=mix(style.x,style.y,spread);
                float visible=style.x<.01?smoothstep(.10,.66,spread):1.;
                skin=style.z;
                turn=skin==3.?-.48+seed*.14:sin(style.w)*.30+sin(phase*.26+seed)*.12+spread*sin(seed)*.33;
                float accent=sigil*(1.-spread);
                flare=accent*glint;
                vec3 cabochon=mix(hue,vec3(1.,.80,.66),accent*.23);
                tint=mix(cabochon,vec3(1.,.97,.93),glint*.56);
                light=(.40+.82*glint+.25*spread+accent*(.30+.24*glint))*visible*exposure*exposure;
                gl_Position=projectionMatrix*mv;
                gl_PointSize=clamp(projectionPx*size*(.87+glint*.29)/max(.6,-mv.z),1.,92.);
            }`,
        fragmentShader:`
            uniform sampler2D atlas;varying vec3 tint;varying float light,skin,turn,flare;
            void main(){
                if(light<.008)discard;
                vec2 p=gl_PointCoord-vec2(.5);
                float c=cos(turn),s=sin(turn);
                vec2 uv=mat2(c,-s,s,c)*p+vec2(.5);
                if(max(abs(uv.x-.5),abs(uv.y-.5))>.499)discard;
                vec2 cell=vec2(mod(skin,4.),floor(skin*.25));
                vec4 gem=texture2D(atlas,(uv+cell)/vec2(4.,2.));
                float glimmer=0.;
                if(flare>.009){
                    vec2 axes=abs(uv-.5)*2.;
                    glimmer=(exp(-50.*axes.x-3.6*axes.y)+exp(-50.*axes.y-3.6*axes.x))*.55*flare;
                }
                float a=gem.a+glimmer;
                if(a<.012)discard;
                vec3 rgb=mix(tint*gem.rgb,vec3(1.,.96,.89),glimmer/max(.001,a));
                gl_FragColor=vec4(rgb,a*light);
            }`
    });
    const batch=new THREE.Points(g,mat);batch.frustumCulled=false;batch.renderOrder=1;mainGroup.add(batch);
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

export function createTree(){stardust();wanderingJewels();starTop();}
export function createDust(){/* Tree dust and glints share one draw call. */}
export function updateStar(){
    const now=clock.elapsedTime,dt=Math.min(.10,Math.max(0,now-oldTime));oldTime=now;
    const target=STATE.mode==='TREE'?0:1;
    morph.value=target+(morph.value-target)*Math.exp(-dt*4.3);
    dim.value+=((STATE.mode==='FOCUS'?.16:1)-dim.value)*(1-Math.exp(-dt*8));
    elapsed.value=still?.matches?0:now;
    projection.value=renderer.domElement.height*.5/Math.tan(camera.fov*Math.PI/360);
    if(crown){
        crown.lookAt(camera.position);
        crown.scale.setScalar((1-morph.value)*(1+.023*Math.sin(elapsed.value*1.2)));
        crown.visible=morph.value<.995;
    }
}
