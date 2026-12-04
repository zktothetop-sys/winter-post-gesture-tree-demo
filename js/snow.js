import * as THREE from 'three';
import { scene, renderer, clock, camera } from './scene.js';
let field,motion;
export function createSnow(){
    // The sky is at far depth, not on the tree: no flakes pass in front of a photo.
    // One static buffer at three apparent distances, with a very small orbit parallax.
    const n=1180,positions=new Float32Array(n*3),seeds=new Float32Array(n*2);
    let s=197312;const rand=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
    for(let i=0;i<n;i++){
        positions[3*i]=rand()*2.-1.;positions[3*i+1]=rand()*2.-1.;positions[3*i+2]=rand();
        seeds[2*i]=rand();seeds[2*i+1]=rand();
    }
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(positions,3));geo.setAttribute('seed',new THREE.BufferAttribute(seeds,2));
    const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
        uniforms:{time:{value:0},pr:{value:1},pan:{value:new THREE.Vector2()}},
        vertexShader:`attribute vec2 seed;uniform float time,pr;uniform vec2 pan;varying vec3 tint;varying float lum,glint;
        void main(){
            vec2 xy=mod(position.xy+pan*(.012+.024*position.z)+1.,2.)-1.;
            float reserve=1.-.55*exp(-dot(xy*vec2(3.5,1.35),xy*vec2(3.5,1.35)));
            float nearStar=pow(seed.x,7.);glint=smoothstep(.94,1.,nearStar);
            gl_Position=vec4(xy,.99998,1.);gl_PointSize=pr*(1.55+.8*position.z+1.75*nearStar+2.*glint);
            lum=reserve*(.28+.54*seed.x)*(.9+.1*sin(time*.59+31.*seed.y));
            tint=mix(vec3(.70,.64,.85),vec3(1.,.95,.88),seed.y);
        }`,
        fragmentShader:`varying vec3 tint;varying float lum,glint;void main(){
            vec2 q=abs(gl_PointCoord*2.-1.);float r=length(q);if(r>1.)discard;
            float l=exp(-6.2*r*r)+.32*glint*exp(-36.*min(q.x,q.y)-3.*r);
            gl_FragColor=vec4(tint,lum*l*(1.-smoothstep(.73,1.,r)));}`});
    field=new THREE.Points(geo,mat);field.frustumCulled=false;field.renderOrder=-10;scene.add(field);
    motion=matchMedia('(prefers-reduced-motion: reduce)');
}
export function updateSnow(){
    if(!field)return;
    const u=field.material.uniforms,c=renderer.domElement;
    const count=Math.max(330,Math.min(1180,Math.round(c.clientWidth*c.clientHeight/660)));
    if(field.geometry.drawRange.count!==count)field.geometry.setDrawRange(0,count);
    u.time.value=motion.matches?0:clock.elapsedTime;u.pr.value=renderer.getPixelRatio();
    if(motion.matches)u.pan.value.set(0,0);else u.pan.value.set(Math.sin(camera.rotation.y),Math.sin(camera.rotation.x));
}
