import * as THREE from 'three';
import { CONFIG } from './config.js';
import { scene, renderer, clock } from './scene.js';
let snow;
export function createSnow(){
    const n=CONFIG.particles.snowCount,pos=new Float32Array(n*3),seeds=new Float32Array(n);
    for(let i=0;i<n;i++){pos[3*i]=(Math.random()-.5)*69;pos[3*i+1]=(Math.random()-.5)*56;pos[3*i+2]=-8-Math.random()*54;seeds[i]=Math.random();}
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setAttribute('seed',new THREE.BufferAttribute(seeds,1));
    const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{t:{value:0},pr:{value:1}},
        vertexShader:'attribute float seed;uniform float t,pr;varying float lum;void main(){vec3 p=position;p.y=mod(p.y+28.-t*(.17+.28*seed),56.)-28.;p.x+=sin(t*.16+seed*44.)*.42;vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=pr*(2.+seed*2.8);lum=.18+.3*seed;}',
        fragmentShader:'varying float lum;void main(){float r=length(gl_PointCoord*2.-1.);float a=exp(-6.*r*r)*(1.-smoothstep(.64,1.,r));gl_FragColor=vec4(.86,.91,1.,lum*a);}'});
    snow=new THREE.Points(geo,mat);snow.frustumCulled=false;snow.renderOrder=-1;scene.add(snow);
}
export function updateSnow(){if(snow){snow.material.uniforms.t.value=clock.elapsedTime;snow.material.uniforms.pr.value=renderer.getPixelRatio();}}