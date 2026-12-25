import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { snowGrain, snowSparkle } from './textures.js';
export const scene = new THREE.Scene();
const NIGHT = 0x1b2c50, V = THREE.Vector3;
scene.fog = new THREE.FogExp2(NIGHT, .022);
scene.add(new THREE.HemisphereLight(0x8fb0f0, 0x2c3558, 1.5));
export const moon = new THREE.DirectionalLight(0xc4d8ff, 1.7);
Object.assign(moon.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, far: 80 });
moon.shadow.bias = -.0005; moon.shadow.normalBias = .04;
scene.add(moon, moon.target);

// Gentle rolling hills, calmer around the spawn point
export const LAVA = { x: 13, z: 9, r: 2.4 };
// Places the random forest must leave open: sleigh, bed, cabin, benches and snowman
export const CABIN = { x: -15, z: -13, w: 3.5, d: 3 };
const CLEAR = [[7, -3, 3.5], [7, 0, 3], [-9, 4, 3], [CABIN.x, CABIN.z, 7], [5, 11, 2.5], [-5, -8, 2.5], [-5, 13, 3.5]];
export const heightAt = (x, z) => THREE.MathUtils.smoothstep(Math.hypot(x - CABIN.x, z - CABIN.z), 5, 9) * THREE.MathUtils.smoothstep(Math.hypot(x + 9, z - 4), 2.5, 6) * THREE.MathUtils.smoothstep(Math.hypot(x - 13, z - 9), 3.5, 8) * (Math.sin(x * .11) * Math.cos(z * .09) * 1.3 + Math.sin(x * .047 + z * .063) * 1.6 + Math.sin(z * .23 - x * .17) * .25)
  * THREE.MathUtils.smoothstep(Math.hypot(x, z), 4, 16);

const colored = (g, hex) => {
  if (g.index) g = g.toNonIndexed();
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
};
const lambert = o => new THREE.MeshLambertMaterial({ vertexColors: true, ...o });

const ground = new THREE.PlaneGeometry(240, 240, 150, 150).rotateX(-Math.PI / 2);
const gp = ground.attributes.position, gc = [], a = new THREE.Color(0x8fa6cc), b = new THREE.Color(0xc3d2ea), c = new THREE.Color();
for (let i = 0; i < gp.count; i++) {
  const x = gp.getX(i), z = gp.getZ(i), y = heightAt(x, z); gp.setY(i, y);
  c.lerpColors(a, b, THREE.MathUtils.clamp(.5 + y * .18 + Math.sin(x * .7) * Math.sin(z * .53) * .18 + Math.random() * .12, 0, 1));
  gc.push(c.r, c.g, c.b);
}
ground.setAttribute('color', new THREE.Float32BufferAttribute(gc, 3)); ground.computeVertexNormals();
const land = new THREE.Mesh(ground, lambert({ map: snowGrain(), emissiveMap: snowSparkle(), emissive: 0x8899bb })); land.receiveShadow = true; scene.add(land);

let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
export const obstacles = [];
const d = new THREE.Object3D(), tint = new THREE.Color();
function scatter(geo, n, min, max, radius, sink) {
  const m = new THREE.InstancedMesh(geo, lambert({ flatShading: true }), n);
  let cx = 0, cz = 0;
  for (let i = 0; i < n; i++) {
    if (i % 5 === 0) { const q = 10 + rnd() * 82, t = rnd() * 6.283; cx = Math.cos(t) * q; cz = Math.sin(t) * q; }
    let x = cx + (rnd() - .5) * 11, z = cz + (rnd() - .5) * 11;
    if (Math.hypot(x, z) < 7) { x -= 10; z -= 8; }
    if (Math.hypot(x - LAVA.x, z - LAVA.z) < 6) x += 12;
    // Hidden instead of skipped, so the rest of the forest stays where it was
    const open = CLEAR.some(([a, b, r]) => Math.hypot(x - a, z - b) < r);
    const s = min + rnd() * (max - min);
    d.position.set(x, heightAt(x, z) - sink * s, z);
    d.scale.set(s, s * (.8 + rnd() * .5), s); d.rotation.y = rnd() * 6.283; d.updateMatrix();
    if (open) d.matrix.makeScale(0, 0, 0);
    m.setMatrixAt(i, d.matrix); m.setColorAt(i, tint.setScalar(.82 + rnd() * .18));
    if (radius && !open) obstacles.push({ x, z, r: radius * s });
  }
  m.castShadow = m.receiveShadow = true; scene.add(m);
}
const cone = (r, h, y, hex) => colored(new THREE.ConeGeometry(r, h, 9).translate(0, y, 0), hex);
const pine = tiers => {
  const parts = [colored(new THREE.CylinderGeometry(.16, .22, 1, 6).translate(0, .5, 0), 0x3a2c2a)];
  for (let i = 0; i < tiers; i++) {
    const r = 1.35 - i * (.9 / tiers), y = 1.4 + i * .72;
    parts.push(cone(r, 1.4, y, 0x1e4a4c), cone(r * .74, .9, y + .31, 0xb9cbe8));
  }
  return mergeGeometries(parts);
};
scatter(pine(3), 100, .7, 1.4, .5, .1);
scatter(pine(5), 60, .65, 1.25, .5, .1);
const blob = (r, x, y, z, hex) => colored(new THREE.IcosahedronGeometry(r, 1).scale(1, .65, 1).translate(x, y, z), hex);
scatter(mergeGeometries([blob(.8, 0, .2, 0, 0x55617c), blob(.62, 0, .48, 0, 0xb4c6e4)]), 45, .3, 1, .75, .1);
scatter(mergeGeometries([blob(.35, -.25, .15, 0, 0x2b4a4a), blob(.45, .15, .22, .1, 0x35575a), blob(.3, .1, .45, .05, 0xc0d0ea)]), 90, .5, 1, 0, .05);

// Mountains, sky and moon stay centred on the camera
export const sky = new THREE.Group(); scene.add(sky);
const flat = { fog: false, vertexColors: true };
for (let i = 0; i < 28; i++) {
  const t = i / 28 * 6.283, h = 22 + rnd() * 30, r = 24 + rnd() * 14, far = 150 + rnd() * 25;
  const body = colored(new THREE.ConeGeometry(r, h, 7), 0x233660), cap = colored(new THREE.ConeGeometry(r * .35, h * .35, 7).translate(0, h * .33, 0), 0x54709f);
  const m = new THREE.Mesh(mergeGeometries([body, cap]), new THREE.MeshBasicMaterial(flat));
  m.position.set(Math.cos(t) * far, h / 2 - 8, Math.sin(t) * far); sky.add(m);
}
sky.add(new THREE.Mesh(new THREE.SphereGeometry(230, 24, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  vertexShader: `varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `varying vec3 v; void main(){
    vec3 c = mix(vec3(.011,.025,.08), vec3(.002,.005,.028), smoothstep(0.,.6,v.y));
    float star = fract(sin(dot(floor(v*260.), vec3(12.99,78.23,37.72)))*43758.55);
    gl_FragColor = vec4(c + step(.9975,star)*smoothstep(.1,.4,v.y)*.6, 1.);
    #include <colorspace_fragment>
  }`
})));
const disc = new THREE.Mesh(new THREE.SphereGeometry(6, 24, 16), new THREE.MeshBasicMaterial({ color: 0xf1f5ff, fog: false }));
disc.position.set(-90, 85, -140); sky.add(disc);

export const snowMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { t: { value: 0 }, px: { value: 1 }, wind: { value: new THREE.Vector2() }, center: { value: new V() }, glow: { value: 0 } },
  vertexShader: `uniform float t, px, glow; uniform vec2 wind; uniform vec3 center; attribute float s; varying float o;
  void main(){ vec3 p = position;
    p.y = mod(p.y - t*(.4+s*1.1) - center.y, 18.) + center.y - 8.;
    p.xz += wind*(.5+s*.7) + sin(t*(.6+s) + position.zx)*.35;
    p.xz = mod(p.xz - center.xz + 20., 40.) - 20. + center.xz;
    vec4 v = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*v;
    gl_PointSize = px*min(11., (18.+s*s*70.)/-v.z);
    o = (.35+.6*fract(s*7.31))*smoothstep(.5,2.5,-v.z)*(1.+glow*.7); gl_PointSize *= 1.+glow*.25;
    if (abs(p.x+15.) < 3.6 && abs(p.z+13.) < 3.1 && p.y < 4.2) o = 0.; }`,
  fragmentShader: `uniform float glow; varying float o; void main(){ float d = length(gl_PointCoord-.5);
    gl_FragColor = vec4(mix(vec3(.86,.91,1.), vec3(.9,1.,.97), glow), o*smoothstep(.5,.08,d)); }`
});
const snowGeo = new THREE.BufferGeometry();
const pos = new Float32Array(18000), size = new Float32Array(6000).map(Math.random);
for (let i = 0; i < 18000; i += 3) pos.set([Math.random() * 40, Math.random() * 18, Math.random() * 40], i);
snowGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
snowGeo.setAttribute('s', new THREE.BufferAttribute(size, 1));
const snow = new THREE.Points(snowGeo, snowMat); snow.frustumCulled = false; scene.add(snow);
export const setFlakes = n => snowGeo.setDrawRange(0, n);
export function updateSnow(t, dt, cam, focus) {
  const u = snowMat.uniforms; u.t.value = t; u.center.value.copy(cam);
  u.wind.value.x += (Math.sin(t * .11) * .7 + Math.sin(t * .37) * .25) * dt; u.wind.value.y += Math.cos(t * .07) * .4 * dt;
  sky.position.set(cam.x, 0, cam.z);
  moon.position.set(focus.x - 14, 22, focus.z - 10); moon.target.position.set(focus.x, 0, focus.z);
}

// Lava: flowing molten surface with a dark crust, a rock rim, rising smoke and embers
const at = o => { o.position.set(LAVA.x, o.position.y, LAVA.z); scene.add(o); return o; };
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
