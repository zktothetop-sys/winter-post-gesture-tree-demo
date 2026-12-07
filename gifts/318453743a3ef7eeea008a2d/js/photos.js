import {photoBlob} from './gift-lock.js';
/**
 * 照片：加载、做成珠银相框、沿树身螺旋排布。
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { mainGroup } from './scene.js';
import { Particle, particleSystem } from './particle.js';


/**
 * 黄金角。照片沿螺旋排布时只按高度算角度会退化：
 * 当照片数正好是 loops 的倍数（例如 3 张 / 3 圈），每张相差整圈，
 * 结果所有照片叠在同一条竖线上。叠加黄金角可以保证任意数量都均匀散开。
 */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

const photoMeshGroup = new THREE.Group();
const textureLoader = new THREE.TextureLoader();

// 框体几何/材质共享，每张照片只新建一个平面
const FRAME_GEO = new THREE.BoxGeometry(1.26, 1.26, 0.036);
const FRAME_MAT = new THREE.MeshStandardMaterial({
    color: 0xdccce5,
    metalness: 0.62,
    roughness: 0.32,
});

// At tree scale each memory is a two-sided silver locket. Its uncropped print
// is a separate mesh shown immediately in scatter/focus, not a second download.
const RIM = new THREE.CylinderGeometry(.58,.58,.05,40).rotateX(Math.PI/2);
function locket(texture, width, height) {
    const g = new THREE.Group(), crop = new THREE.CircleGeometry(.525,40);
    const uv=crop.getAttribute('uv'), ux=Math.min(1,height/width), vy=Math.min(1,width/height);
    for(let i=0;i<uv.count;i++) uv.setXY(i,.5+(uv.getX(i)-.5)*ux,.5+(uv.getY(i)-.5)*vy);
    const mat=new THREE.MeshBasicMaterial({map:texture, toneMapped:false});
    const front=new THREE.Mesh(crop,mat);front.position.z=.034;
    const back=front.clone();back.rotation.y=Math.PI;back.position.z=-.034;
    g.add(new THREE.Mesh(RIM,FRAME_MAT),front,back);
    return g;
}

let layoutQueued = false;

export function initPhotos() {
    mainGroup.add(photoMeshGroup);
}

export function photoCount() {
    return photoMeshGroup.children.length;
}


const EXPECTED = Array.from({length:13}, (_,i)=>String(i+1).padStart(2,'0')+'.webp');
export async function loadInitialPhotos() {
    const d=document.documentElement.dataset;
    d.albumState='loading';d.albumExpected=String(EXPECTED.length);d.albumLoaded='0';
    try{
        const res=await fetch('./images/manifest.json',{cache:'no-cache'});
        if(!res.ok)throw new Error('ALBUM_MANIFEST_HTTP');
        const names=await res.json();
        if(!Array.isArray(names)||names.length!==EXPECTED.length||names.some((n,i)=>n!==EXPECTED[i]))
            throw new Error('ALBUM_MANIFEST_INVALID');
        let next=0;
        async function worker(){
            while(next<names.length){
                const index=next++;
                let objectUrl,ok=false;
                try{objectUrl=await photoBlob(index+1);ok=await loadPhoto(objectUrl,index);}
                catch{ok=false;}finally{if(objectUrl)URL.revokeObjectURL(objectUrl);}
                d.albumLoaded=String(photoCount());
                if(!ok)d.albumState='partial';
            }
        }
        await Promise.all(Array.from({length:3},()=>worker()));
        d.albumState=photoCount()===EXPECTED.length?'ready':(photoCount()?'partial':'unavailable');
    }catch{d.albumState='unavailable';}
    if(d.albumState!=='ready')console.warn('[winter private] ALBUM_INCOMPLETE',d.albumLoaded,d.albumExpected);
}

/** 加载一张图；无论成功失败都 resolve，这样调用方可以等「全部尝试完毕」。 */
function loadPhoto(url, index) {
    return new Promise((resolve) => {
        textureLoader.load(
            url,
            (texture) => {
                texture.colorSpace = THREE.SRGBColorSpace;
                resolve(addPhotoToScene(texture,index));
            },
            undefined,
            () => {
                console.warn(`[tree] 照片加载失败：${url}`);
                resolve(false);
            }
        );
    });
}

export function addPhotoToScene(texture, index) {
    if (photoCount() >= CONFIG.photos.maxCount) {
        texture.dispose();
        return false;
    }

    // 按原图比例缩放，长边固定 1.2，避免照片被拉变形
    let width = 1.2;
    let height = 1.2;
    if (texture.image) {
        const aspect = texture.image.width / texture.image.height;
        if (aspect > 1) height = width / aspect;
        else width = height * aspect;
    }

    const frame = new THREE.Mesh(FRAME_GEO, FRAME_MAT);
    frame.scale.set(width / 1.2, height / 1.2, 1);

    const photo = new THREE.Mesh(
        new THREE.PlaneGeometry(width, height),
        new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, toneMapped:false })
    );
    photo.position.z = 0.04;

    const group = new THREE.Group(), print = new THREE.Group(), jewel = locket(texture,width,height);
    const verso=photo.clone();verso.rotation.y=Math.PI;verso.position.z=-.04;
    print.add(frame,photo,verso);print.visible=false;
    group.add(jewel,print);
    group.userData.albumIndex=index;
    group.userData.locket=jewel;group.userData.fullPrint=print;
    group.scale.setScalar(0.8);

    photoMeshGroup.add(group);
    particleSystem.push(new Particle(group, 'PHOTO'));

    queueLayout();
    return true;
}

/**
 * 沿树的锥面把照片排成螺旋。
 * 每加一张就重排一次是 O(n²)，所以合并到下一个微任务里只跑一次。
 */
function queueLayout() {
    if (layoutQueued) return;
    layoutQueued = true;
    queueMicrotask(() => {
        layoutQueued = false;
        updatePhotoLayout();
    });
}

export function updatePhotoLayout() {
    const photos = particleSystem.filter((p) => p.type === 'PHOTO').sort((a,b)=>a.mesh.userData.albumIndex-b.mesh.userData.albumIndex);
    if (!photos.length) return;

    const fullH = CONFIG.particles.treeHeight;
    const h = fullH * 0.72;
    const stepY = h / photos.length;

    photos.forEach((p, i) => {
        const y = -fullH * 0.40 + stepY * (i + 0.5);
        const normalizedH = (y + fullH / 2) / fullH;

        // 照片沿星尘树的锥面悬挂。
        const r = CONFIG.particles.treeRadius * Math.pow(1.0 - normalizedH, .89) + .26;
        const angle = normalizedH * Math.PI * 2 * CONFIG.photos.loops + i * GOLDEN_ANGLE;

        p.posTree.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
        if(!p.placed){p.mesh.position.copy(p.posTree);p.placed=true;}
    });
}

