import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { snowGrain } from './textures.js';
export const scene = new THREE.Scene();
const NIGHT = 0x465a82, V = THREE.Vector3;
scene.fog = new THREE.FogExp2(NIGHT, .022);
const hemi = new THREE.HemisphereLight(0x7f9fdc, 0x39344a, 1.7); scene.add(hemi);
const blue = new THREE.Color(0x7f9fdc), green = new THREE.Color(0x66c4b4);
export const moon = new THREE.DirectionalLight(0xccdcff, 2.5);
Object.assign(moon.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, far: 80 });
moon.shadow.bias = -.0005; moon.shadow.normalBias = .04;
scene.add(moon, moon.target);

// Gentle rolling hills, calmer around the spawn point
export const LAVA = { x: 13, z: 9, r: 2.4 };
const level = (x, z) => [[6, 10], [-11, -9], [-5, 13]].reduce((k, [a, b]) => k * THREE.MathUtils.smoothstep(Math.hypot(x - a, z - b), 2.6, 6), 1);
export const HOUSES = [[-60, -28], [56, -44], [6, -70], [-105, 45], [95, 65], [-35, 112]];
export const HALLS = [['church', 0, -135, 14, 22], ['church', 165, -60, 12, 18], ['mansion', -160, -75, 22, 16], ['mansion', 150, 130, 20, 16], ['lodge', 30, 170, 18, 14], ['lodge', -175, 110, 16, 14]].map(([kind, x, z, w, d]) => ({ kind, x, z, w, d }));
const yard = (x, z) => HALLS.reduce((k, h) => k * THREE.MathUtils.smoothstep(Math.hypot(x - h.x, z - h.z), h.d * .8, h.d * .8 + 8),
  HOUSES.reduce((k, [a, b]) => k * THREE.MathUtils.smoothstep(Math.hypot(x - a, z - b), 7, 13), 1));
export const heightAt = (x, z) => yard(x, z) * level(x, z) * THREE.MathUtils.smoothstep(Math.hypot(x + 9, z - 4), 2.5, 6) * THREE.MathUtils.smoothstep(Math.hypot(x - 13, z - 9), 3.5, 8) * (Math.sin(x * .11) * Math.cos(z * .09) * 1.3 + Math.sin(x * .047 + z * .063) * 1.6 + Math.sin(z * .23 - x * .17) * .25)
  * THREE.MathUtils.smoothstep(Math.hypot(x, z), 4, 16);

const colored = (g, hex) => {
  if (g.index) g = g.toNonIndexed();
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
};
const lambert = o => new THREE.MeshLambertMaterial({ vertexColors: true, ...o });

const a = new THREE.Color(0x8fa6cc), b = new THREE.Color(0xc3d2ea), c = new THREE.Color();
function tile(cx, cz) {
  const g = new THREE.PlaneGeometry(50, 50, 28, 28).rotateX(-Math.PI / 2).translate(cx, 0, cz);
  const p = g.attributes.position, nm = g.attributes.normal, uv = g.attributes.uv, col = new Float32Array(p.count * 3), n = new V(), e = .9;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = heightAt(x, z), grain = Math.abs(Math.sin(x * 12.99 + z * 78.23) * 43758.5) % 1;
    p.setY(i, y); uv.setXY(i, x / 500 + .5, .5 - z / 500);
    n.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize(); nm.setXYZ(i, n.x, n.y, n.z);
    c.lerpColors(a, b, THREE.MathUtils.clamp(.5 + y * .18 + Math.sin(x * .7) * Math.sin(z * .53) * .18 + grain * .12, 0, 1)).toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
export const snowFine = { value: 1 };
const snowLand = lambert({ map: snowGrain() });
snowLand.onBeforeCompile = sh => {
  sh.uniforms.fine = snowFine;
  sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;');
  sh.fragmentShader = `uniform float fine; varying vec3 vW;
  float hs(vec2 i){ return fract(sin(dot(i,vec2(127.1,311.7)))*43758.5); }
  float ns(vec2 v){ vec2 i=floor(v), f=fract(v); f=f*f*(3.-2.*f);
    return mix(mix(hs(i),hs(i+vec2(1,0)),f.x), mix(hs(i+vec2(0,1)),hs(i+1.),f.x), f.y); }
  float drift(vec2 p){ return ns(p*1.3)*.1 + ns(p*vec2(3.,8.))*.018; }\n` + sh.fragmentShader
  .replace('#include <color_fragment>', `#include <color_fragment>
    diffuseColor.rgb *= mix(vec3(.8,.85,.97), vec3(1.07), ns(vW.xz*.09)*.7 + ns(vW.xz*.55)*.3);`)
  .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    float near = fine*smoothstep(45.,8.,length(vViewPosition));
    if (near > 0.) { float h0 = drift(vW.xz);
      vec2 g = vec2(drift(vW.xz+vec2(.1,0.))-h0, drift(vW.xz+vec2(0.,.1))-h0)*10.;
      normal = normalize(normal - mat3(viewMatrix)*vec3(g.x,0.,g.y)*near*2.); }`)
  .replace('#include <opaque_fragment>', `outgoingLight += vec3(.5,.65,1.)*near*step(.975,hs(floor(vW.xz*24.)))*pow(ns(vW.xz*24.+cameraPosition.xz*5.),8.)*1.4;
    #include <opaque_fragment>`);
};
for (let x = -225; x < 250; x += 50) for (let z = -225; z < 250; z += 50) {
  const land = new THREE.Mesh(tile(x, z), snowLand); land.receiveShadow = true; land.userData.cull = true; scene.add(land);
}

let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
export const obstacles = [];
const d = new THREE.Object3D(), tint = new THREE.Color();
const h0 = (x, z) => Math.max(...HALLS.filter(h => Math.hypot(x - h.x, z - h.z) < h.d).map(h => h.d));
const time = { value: 0 };
const bark = lambert({ flatShading: true, side: THREE.DoubleSide });
bark.onBeforeCompile = sh => {
  sh.uniforms.t = time;
  sh.vertexShader = 'uniform float t;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    transformed.x += sin(t*.9 + instanceMatrix[3].x*.3 + instanceMatrix[3].z*.2)*position.y*position.y*.004;`);
};
const soft = document.createElement('canvas'); soft.width = soft.height = 64;
const sg = soft.getContext('2d'), grad = sg.createRadialGradient(32, 32, 0, 32, 32, 32);
grad.addColorStop(0, 'rgba(8,16,42,.55)'); grad.addColorStop(1, 'rgba(8,16,42,0)'); sg.fillStyle = grad; sg.fillRect(0, 0, 64, 64);
const disk = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const under = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(soft), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
const UP = new V(0, 1, 0), slope = new V();
function scatter(geo, n, min, max, radius, sink, far) {
  const m = new THREE.InstancedMesh(geo, far ? bark : lambert({ flatShading: true }), n);
  let cx = 0, cz = 0;
  for (let i = 0; i < n; i++) {
    if (i % 5 === 0) { const q = 10 + rnd() * 205, t = rnd() * 6.283; cx = Math.cos(t) * q; cz = Math.sin(t) * q; }
    let x = cx + (rnd() - .5) * 11, z = cz + (rnd() - .5) * 11;
    if (Math.hypot(x, z) < 7) { x -= 10; z -= 8; }
    if (Math.hypot(x - LAVA.x, z - LAVA.z) < 6) x += 12;
    if (Math.hypot(x - 7, z) < 8) x += 16;
    const s = min + rnd() * (max - min);
    const out = 21 / Math.max(.1, Math.hypot(x, z));
    if (out > 1) { x *= out; z *= out; }
    if (HOUSES.some(([a, b]) => Math.hypot(x - a, z - b) < 10)) x += 20;
    if (HALLS.some(h => Math.hypot(x - h.x, z - h.z) < h.d)) x += 2.2 * h0(x, z);
    d.position.set(x, heightAt(x, z) - sink * s, z);
    d.scale.set(s, s * (.8 + rnd() * .5), s); d.rotation.y = rnd() * 6.283; d.updateMatrix();
    m.setMatrixAt(i, d.matrix); m.setColorAt(i, tint.setScalar(.82 + rnd() * .18));
    if (radius) obstacles.push({ x, z, r: radius * s });
  }
  const cells = {}, mx = new THREE.Matrix4(), v = new V();
  for (let i = 0; i < n; i++) { m.getMatrixAt(i, mx); v.setFromMatrixPosition(mx); (cells[Math.floor(v.x / 36) + ',' + Math.floor(v.z / 36)] ||= []).push(i); }
  for (const list of Object.values(cells)) {
    const part = new THREE.InstancedMesh(geo, m.material, list.length);
    list.forEach((i, k) => { m.getMatrixAt(i, mx); part.setMatrixAt(k, mx); m.getColorAt(i, tint); part.setColorAt(k, tint); });
    part.castShadow = part.receiveShadow = true; part.userData.cull = true; scene.add(part);
    if (far) {
      const low = new THREE.InstancedMesh(far, m.material, list.length);
      low.instanceMatrix = part.instanceMatrix; low.instanceColor = part.instanceColor;
      part.userData.lod = 'near'; low.userData.lod = 'far'; low.userData.cull = true; scene.add(low);
    }
    const shade = new THREE.InstancedMesh(disk, under, list.length);
    list.forEach((i, k) => {
      m.getMatrixAt(i, mx); mx.decompose(d.position, d.quaternion, d.scale);
      const { x, z } = d.position, r = d.scale.x * (far ? 3.4 : 2.2);
      slope.set(heightAt(x - .5, z) - heightAt(x + .5, z), 1, heightAt(x, z - .5) - heightAt(x, z + .5)).normalize();
      d.quaternion.setFromUnitVectors(UP, slope); d.position.y = heightAt(x, z) + .04; d.scale.set(r, 1, r); d.updateMatrix(); shade.setMatrixAt(k, d.matrix);
    });
    d.quaternion.identity(); shade.userData.cull = true; scene.add(shade);
  }
}
// Jagged, drooping boughs: alternate rim points reach out and hang lower
const bough = (r, h, y, hex, turn) => {
  const g = new THREE.ConeGeometry(r, h, 14, 1, true), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) {
    const tip = Math.round(Math.atan2(p.getX(i), p.getZ(i)) / 6.283 * 14) & 1;
    p.setXYZ(i, p.getX(i) * (tip ? .66 : 1.08), p.getY(i) + h * (tip ? .2 : -.08), p.getZ(i) * (tip ? .66 : 1.08));
  }
  return colored(g.rotateY(turn).translate(0, y, 0), hex);
};
const pine = (tiers, far) => {
  const parts = [colored(new THREE.CylinderGeometry(.1, .24, 1.6, 6).translate(0, .8, 0), 0x3b2a26)];
  for (let i = 0; i < tiers; i++) {
    const r = 1.35 - i * (.95 / tiers), y = 1.4 + i * .72, leaf = i % 2 ? 0x1d4642 : 0x17393b;
    if (far) parts.push(colored(new THREE.ConeGeometry(r, 1.4, 6).translate(0, y, 0), leaf), colored(new THREE.ConeGeometry(r * .7, .9, 6).translate(0, y + .32, 0), 0xaabfdf));
    else parts.push(bough(r, 1.35, y, leaf, i * 1.3), bough(r * .8, 1, y + .26, 0xc2d3ee, i * 1.3));
  }
  return mergeGeometries(parts);
};
scatter(pine(4), 450, .7, 1.4, .85, .1, pine(3, true));
scatter(pine(6), 280, .65, 1.25, .85, .1, pine(4, true));
const blob = (r, x, y, z, hex) => colored(new THREE.IcosahedronGeometry(r, 1).scale(1, .65, 1).translate(x, y, z), hex);
scatter(mergeGeometries([blob(.8, 0, .2, 0, 0x55617c), blob(.62, 0, .48, 0, 0xb4c6e4)]), 100, .3, 1, .75, .1);
scatter(mergeGeometries([blob(.35, -.25, .15, 0, 0x2b4a4a), blob(.45, .15, .22, .1, 0x35575a), blob(.3, .1, .45, .05, 0xc0d0ea)]), 200, .5, 1, 0, .05);

// Mountains, sky and moon stay centred on the camera
export const sky = new THREE.Group(); scene.add(sky);
const flat = { fog: false, vertexColors: true };
const pin = (mesh, depth, order) => {
  mesh.renderOrder = order; mesh.frustumCulled = false;
  mesh.material.onBeforeCompile = sh => sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\ngl_Position.z = gl_Position.w*${depth};`);
  mesh.material.customProgramCacheKey = () => depth;
  sky.add(mesh);
};
export const skyU = { haze: { value: scene.fog.color }, t: { value: 0 }, q: { value: 1 } };
const dome = new THREE.Mesh(new THREE.SphereGeometry(230, 32, 20), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, uniforms: skyU,
  vertexShader: `varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z = gl_Position.w*.99999; }`,
  fragmentShader: `uniform vec3 haze; uniform float t, q; varying vec3 v;
  float hs(vec3 p){ return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.55); }
  float ns(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hs(vec3(i,0)),hs(vec3(i+vec2(1,0),0)),f.x), mix(hs(vec3(i+vec2(0,1),0)),hs(vec3(i+1.,0)),f.x), f.y); }
  vec3 stars(vec3 d, float n, float cut){ vec3 p=d*n, i=floor(p); float h=hs(i);
    float s = step(cut,h)*smoothstep(.45,.05,length(fract(p)-.5))*(.6+.4*sin(t*(1.+h*3.)+h*900.));
    return mix(vec3(.7,.8,1.), vec3(1.,.85,.65), hs(i+7.))*s; }
  void main(){ vec3 d = normalize(v); float up = smoothstep(.02,.3,d.y);
    vec3 c = mix(haze, vec3(.002,.004,.024), smoothstep(.02,.55,d.y));
    float band = exp(-pow(dot(d, normalize(vec3(.7,.35,.62)))*4.,2.));
    c += vec3(.035,.04,.085)*band*(.3+ns(d.xz*14.+d.y*9.))*up*q;
    c += (stars(d,170.,.975)*.9 + stars(d,330.,.985-.025*band)*.5)*up;
    if (q > .5 && d.y > .05) for (float k = 0.; k < 2.; k++) {
      vec2 a = d.xz/(d.y+.55);
      float base = .2 + k*.17 + .22*ns(a*1.6 + vec2(t*.025 + k*9., k*4.));
      float h = d.y - base;
      float curtain = smoothstep(-.025,.015,h)*exp(-max(h,0.)*(7.-k*2.));
      float rays = .35 + .65*ns(normalize(d.xz)*(34.+k*13.) + vec2(t*.18, -t*.11));
      float patchy = smoothstep(.25,.75,ns(a*1.1 - vec2(t*.04, k*3.)));
      c += mix(vec3(.02,.55,.25), vec3(.22,.05,.42), smoothstep(0.,.2,h))*curtain*rays*patchy*(.85-k*.3);
    }
    vec2 r = normalize(d.xz);
    for (float k = 0.; k < 2.; k++) { // two soft ridges behind the fog
      float top = .05 + k*.05 + ns(r*(3.5+k*2.)+k*7.)*.13 + ns(r*14.+k*3.)*.035 + ns(r*40.)*.008;
      if (d.y < top && (k < 1. || d.y > .05 + ns(r*3.5)*.13 + ns(r*14.)*.035 + ns(r*40.)*.008)) {
        vec3 rock = mix(vec3(.017,.034,.085), vec3(.075,.12,.22), smoothstep(top-.035, top-.012, d.y));
        c = mix(haze, rock*1.4, smoothstep(0., .16, d.y)*(.8 - k*.35)); } }
    float m = max(dot(d, normalize(vec3(-90.,85.,-140.))), 0.);
    c += vec3(.09,.13,.24)*pow(m,24.) + vec3(.25,.3,.42)*pow(m,400.);
    float slot = floor(t/7.), u = fract(t/7.)*7.; // shooting star
    if (u < .9 && q > .5) { vec3 a = normalize(vec3(hs(vec3(slot))-.5, .45, hs(vec3(slot+3.))-.5)), dir = normalize(cross(a, vec3(0,1,0)) - vec3(0,.3,0));
      float along = clamp(dot(d-a, dir), u*.35-.09, u*.35);
      c += vec3(.8,.9,1.)*smoothstep(.0028,0.,length(d-a-dir*along))*sin(u/.9*3.14159); }
    gl_FragColor = vec4(c, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`
}));
dome.renderOrder = 12; dome.frustumCulled = false; sky.add(dome);
const disc = new THREE.Mesh(new THREE.SphereGeometry(6, 24, 16), new THREE.MeshBasicMaterial({ color: 0xf1f5ff, fog: false }));
disc.position.set(-90, 85, -140); pin(disc, '.99998', 11);

export const snowMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { t: time, px: { value: 1 }, wind: { value: new THREE.Vector2() }, center: { value: new V() }, room: { value: new THREE.Vector4() } },
  vertexShader: `uniform float t, px; uniform vec2 wind; uniform vec3 center; uniform vec4 room; attribute float s; varying float o, spin, big;
  void main(){ vec3 p = position;
    p.y = mod(p.y - t*(.4+s*1.1) - center.y, 18.) + center.y - 8.;
    p.xz += wind*(.5+s*.7) + sin(t*(.6+s) + position.zx)*.35 + vec2(sin(t*2.3+s*40.), cos(t*1.9+s*63.))*.12;
    p.x += sin(t*.23 + position.z*.15)*s*.9;
    p.xz = mod(p.xz - center.xz + 20., 40.) - 20. + center.xz;
    vec4 v = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*v;
    gl_PointSize = px*min(11., (18.+s*s*70.)/-v.z);
    o = (.35+.6*fract(s*7.31))*smoothstep(.5,2.5,-v.z)*(1.-.75*smoothstep(10.,24.,-v.z));
    if (abs(p.x-room.x) < room.z && abs(p.z-room.y) < room.w && p.y < 5.) o = 0.;
    spin = t*(s-.5)*3. + s*20.; big = smoothstep(5.,10.,gl_PointSize/px); }`,
  fragmentShader: `varying float o, spin, big; void main(){ vec2 c = gl_PointCoord-.5; float d = length(c);
    float arms = .7 + .3*cos(6.*(atan(c.y,c.x)+spin));
    gl_FragColor = vec4(.88,.93,1., o*smoothstep(.5,.08,mix(d, d/arms, big))); }`
});
const snowGeo = new THREE.BufferGeometry();
const pos = new Float32Array(30000), size = new Float32Array(10000).map(Math.random);
for (let i = 0; i < 30000; i += 3) pos.set([Math.random() * 40, Math.random() * 18, Math.random() * 40], i);
snowGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
snowGeo.setAttribute('s', new THREE.BufferAttribute(size, 1));
const snow = new THREE.Points(snowGeo, snowMat); snow.frustumCulled = false; scene.add(snow);
export const setFlakes = n => snowGeo.setDrawRange(0, n);
const OFF = new V(-14, 22, -10), snap = new V();
const fromLight = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(OFF, new V(), new V(0, 1, 0))), toLight = fromLight.clone().invert();
export function updateSnow(t, dt, cam, focus) {
  const u = snowMat.uniforms; u.t.value = t; u.center.value.copy(cam);
  u.wind.value.x += (Math.sin(t * .11) * .7 + Math.sin(t * .37) * .25) * dt; u.wind.value.y += Math.cos(t * .07) * .4 * dt;
  sky.position.set(cam.x, 0, cam.z); skyU.t.value = t; hemi.color.lerpColors(blue, green, skyU.q.value * (.3 + .3 * Math.sin(t * .13)));
  const texel = 36 / moon.shadow.mapSize.x;
  snap.set(focus.x, 0, focus.z).applyQuaternion(toLight);
  snap.x = Math.round(snap.x / texel) * texel; snap.y = Math.round(snap.y / texel) * texel;
  moon.target.position.copy(snap.applyQuaternion(fromLight)); moon.position.copy(moon.target.position).add(OFF);
}

// Lava: flowing molten surface with a dark crust, a rock rim, rising smoke and embers
const at = o => { o.userData.cull = true; o.position.set(LAVA.x, o.position.y, LAVA.z); scene.add(o); return o; };
const lava = at(new THREE.Mesh(new THREE.CircleGeometry(LAVA.r + .1, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
  uniforms: { t: snowMat.uniforms.t },
  vertexShader: `varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform float t; varying vec2 p;
  float h(vec2 i){ return fract(sin(dot(i,vec2(127.1,311.7)))*43758.5); }
  float n(vec2 v){ vec2 i=floor(v), f=fract(v); f=f*f*(3.-2.*f);
    return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+1.),f.x), f.y); }
  void main(){ vec2 q = p*1.5 + vec2(n(p+t*.15), n(p-t*.12))*1.6;
    float v = n(q+t*.08)*.65 + n(q*2.7-t*.2)*.35, crack = 1.-smoothstep(0.,.16,abs(v-.5));
    vec3 c = mix(vec3(.09,.015,.01), vec3(.55,.05,0.), smoothstep(.3,.7,v));
    c = mix(c, vec3(1.,.32,.02), crack) + vec3(1.,.7,.15)*pow(crack,4.);
    gl_FragColor = vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }` })));
lava.position.y = .08;
const rim = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.45), new THREE.MeshLambertMaterial({ color: 0x241c22, emissive: 0x2a0800, flatShading: true }), 30);
for (let i = 0; i < 30; i++) {
  const a = i / 30 * 6.283;
  d.position.set(Math.cos(a) * (LAVA.r + .3), .08, Math.sin(a) * (LAVA.r + .3));
  d.scale.set(1, .5 + Math.random() * .7, 1); d.rotation.set(Math.random(), Math.random() * 6, 0); d.updateMatrix(); rim.setMatrixAt(i, d.matrix);
}
at(rim);
function plume(count, color, rise, speed, size, alpha, blending) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { const a = Math.random() * 6.283, q = Math.sqrt(Math.random()) * LAVA.r * .8; p.set([Math.cos(a) * q, Math.random(), Math.sin(a) * q], i * 3); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const o = at(new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending,
    uniforms: { t: snowMat.uniforms.t, px: snowMat.uniforms.px, color: { value: new THREE.Color(color) } },
    vertexShader: `uniform float t, px; varying float a; void main(){ float life = fract(position.y + t*${speed.toFixed(2)});
      vec3 q = vec3(position.x + sin(t+position.y*9.)*life*.5 + life*life*.8, .2 + life*${rise.toFixed(1)}, position.z + cos(t*.7+position.y*7.)*life*.4);
      vec4 v = modelViewMatrix*vec4(q,1.); gl_Position = projectionMatrix*v;
      gl_PointSize = min(180., px*${size.toFixed(1)}*(.4+life)/-v.z); a = sin(life*3.14159)*${alpha.toFixed(2)}; }`,
    fragmentShader: `uniform vec3 color; varying float a; void main(){ gl_FragColor = vec4(color, a*smoothstep(.5,.1,length(gl_PointCoord-.5))); }` })));
  o.frustumCulled = false;
}
plume(45, 0x6d6670, 5, .14, 700, .32, THREE.NormalBlending);
plume(40, 0xff8a2a, 2.4, .4, 45, .9, THREE.AdditiveBlending);
const heat = new THREE.PointLight(0xff5a14, 25, 12); heat.position.set(0, 1.2, 0); heat.position.y = 1.2; at(heat);
