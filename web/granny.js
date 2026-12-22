// The granny mirror, in the street shooter (shooter.js): a big gilt mirror on a façade of the rue de Saint-Jean. It is a
// real mirror (the street and the villains show in it), except that you see yourself as an old granny:
// hunched, bun, thick glasses, crocheted shawl, slippers and a cane. She does what you do: walks when you walk, turns
// and looks up or down with you, holds your weapon and fires it.
//
// How the reflection works: your eye is mirrored behind the wall and looks out through the glass. The frustum is fitted
// to the glass itself (off-axis, near plane = the glass), so the whole texture lands on the glass and nothing behind
// the wall can show. The granny is only visible during that pass. The city's ink outline is redone in the glass shader.
//
// The first version drew the whole city again for every reflection (2.6 M triangles, half of them outlines) and brought
// Seb's Mac down. Now it draws the street only: its own copy of the buildings within NEAR, no outline meshes (the glass
// shader inks the picture), nothing further than REACH, at most 30 times a second, less often if frames get slow.
//
// shooter.js passes its helpers in G and calls update() every frame.

const SPOT = [864.2, 1821.9];             // scene x/z: a south-facing façade on the rue de Saint-Jean
const W = 1.7, H = 2.3, Y0 = 0.28;        // the glass (m) and its height above the pavement
const SEE = 24, CLOSE = 9;                // m: reflection drawn within SEE, at the full rate within CLOSE
const NEAR = 260, REACH = 150;            // m from the mirror: buildings / everything else that can show in it
const LINES = ["J'AI PAS CHANGE D'UN POIL!", "SACRE COUP DE BISE!", "ET MES LUNETTES? AH, SUR MON NEZ.", "DE MON TEMPS, ON ENTENDAIT PASSER LES TRAINS!",
  "ENCORE BELLE FEMME, HEIN?", "IL ME FAUT UN RENVERSE.", "ON DIRAIT MA GRAND-MERE!", "OU EST-CE QUE J'AI MIS MON SAC?"];

export function makeGranny(G) {
  const { THREE, scene, camera, renderer, vox, toon, rnd, clamp, pl } = G;
  const TOUCH = G.touch, geos = [];
  const mk = list => { const g = vox(list); geos.push(g); return g; };

  // ------------------------------------------------------------ where: the wall edge nearest SPOT that has open ground in front
  const wall = (() => {
    let best = null;
    for (const [, , rings] of G.blocks) {
      const r = rings[0], n = r.length;
      if (Math.abs(r[0] - SPOT[0]) > 200 || Math.abs(r[1] - SPOT[1]) > 200) continue;
      for (let i = 0; i < n; i += 2) {
        const x1 = r[i], z1 = r[i + 1], x2 = r[(i + 2) % n], z2 = r[(i + 3) % n], L = Math.hypot(x2 - x1, z2 - z1);
        if (L < W + 1.5) continue;
        const x = (x1 + x2) / 2, z = (z1 + z2) / 2, d = Math.hypot(x - SPOT[0], z - SPOT[1]);
        if (best && d >= best.d) continue;
        for (const s of [1, -1]) {
          const nx = s * (z2 - z1) / L, nz = -s * (x2 - x1) / L;
          if ([1.5, 2.5, 4, 6].every(k => G.free(x + nx * k, z + nz * k)) && !G.free(x - nx * 1.5, z - nz * 1.5)) best = { x, z, nx, nz, d };
        }
      }
    }
    return best && best.d < 40 ? best : null;
  })();
  if (!wall) return { update() {}, hide() {}, dots() {}, reset() {}, dispose() {}, home: { x: SPOT[0], z: SPOT[1] }, debug: {} };
  const { nx, nz } = wall, gy = G.groundAt(wall.x + nx * 0.6, wall.z + nz * 0.6);

  // ------------------------------------------------------------ the frame and the glass
  const root = new THREE.Group(); root.position.set(wall.x, gy, wall.z); root.rotation.y = Math.atan2(nx, nz); scene.add(root);
  {
    const A = 0xd9a93a, D = 0x8a6420, L = 0xf7d968, h = W / 2, y1 = Y0 + H, F = 0.16, list = [
      [-h - F, Y0 - F, 0, h + F, y1 + F, 0.08, D],
      [-h - F, Y0 - F, 0.08, -h, y1 + F, 0.17, A], [h, Y0 - F, 0.08, h + F, y1 + F, 0.17, A],
      [-h, Y0 - F, 0.08, h, Y0, 0.17, A], [-h, y1, 0.08, h, y1 + F, 0.17, A],
      [-h - 0.05, Y0 - 0.05, 0.17, -h, y1 + 0.05, 0.19, L], [h, Y0 - 0.05, 0.17, h + 0.05, y1 + 0.05, 0.19, L],
      [-h, Y0 - 0.05, 0.17, h, Y0, 0.19, L], [-h, y1, 0.17, h, y1 + 0.05, 0.19, L]];
    for (const [w, y] of [[0.62, 0], [0.46, 0.1], [0.26, 0.2], [0.1, 0.3]]) list.push([-w, y1 + F + y, 0.02, w, y1 + F + y + 0.1, 0.16, A]);   // the crest
    list.push([-0.11, y1 + F + 0.06, 0.16, 0.11, y1 + F + 0.24, 0.2, L], [-0.06, y1 + F + 0.1, 0.2, 0.06, y1 + F + 0.2, 0.22, 0xc23a22]);
    for (const sx of [-1, 1]) for (const y of [Y0 - F, y1 + F]) list.push([sx * (h + F / 2) - 0.12, y - 0.12, 0.05, sx * (h + F / 2) + 0.12, y + 0.12, 0.21, L]);   // corner blocks
    const m = new THREE.Mesh(mk(list), toon({ emissive: 0x606060 })); m.castShadow = true; root.add(m);
  }
  const RW = TOUCH ? 384 : 720, RH = Math.round(RW * H / W);
  const rt = new THREE.WebGLRenderTarget(RW, RH, { type: THREE.HalfFloatType, samples: 0 });
  rt.depthTexture = new THREE.DepthTexture(RW, RH);
  const glassMat = new THREE.ShaderMaterial({
    uniforms: { tCol: { value: rt.texture }, tDep: { value: rt.depthTexture }, near: { value: 1 }, far: { value: 1000 }, on: { value: 0 },
      px: { value: new THREE.Vector2(1 / RW, 1 / RH) } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
      #include <packing>
      uniform sampler2D tCol, tDep; uniform float near, far, on; uniform vec2 px; varying vec2 vUv;
      float iz(vec2 uv) { return 1.0 / -perspectiveDepthToViewZ(texture2D(tDep, uv).x, near, far); }
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec2 uv = vec2(1.0 - vUv.x, vUv.y);                       // seen from the other side of the glass
        vec3 col = texture2D(tCol, uv).rgb;
        float c = iz(uv), lap = iz(uv + vec2(px.x, 0.0)) + iz(uv - vec2(px.x, 0.0)) + iz(uv + vec2(0.0, px.y)) + iz(uv - vec2(0.0, px.y)) - 4.0 * c;
        col = mix(col, vec3(0.002, 0.014, 0.022), 0.92 * smoothstep(0.004, 0.012, abs(lap) / c));   // the ink outline
        col = col * vec3(0.93, 0.96, 0.92) + vec3(0.012, 0.014, 0.012);                            // old silver
        vec3 idle = mix(vec3(0.16, 0.24, 0.27), vec3(0.42, 0.52, 0.54), vUv.y);                     // too far to see anything in it
        col = mix(idle, col, on);
        vec2 e = min(vUv, 1.0 - vUv) * vec2(${W.toFixed(2)}, ${H.toFixed(2)});                      // metres from the frame
        vec2 g = floor(vUv * vec2(${(W * 40).toFixed(1)}, ${(H * 40).toFixed(1)}));                 // foxing: brown specks near the edge
        col = mix(col, vec3(0.10, 0.07, 0.04), 0.55 * step(0.90 + 1.3 * min(e.x, e.y), hash(g)));
        float d = vUv.x * ${W.toFixed(2)} + vUv.y * ${H.toFixed(2)} * 0.7;                          // two slanted glints
        col += 0.045 * (step(abs(d - 1.0), 0.09) + step(abs(d - 1.28), 0.035));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(W, H), glassMat); geos.push(glass.geometry);
  const GZ = 0.1;                         // the glass stands this far out from the wall
  glass.position.set(0, Y0 + H / 2, GZ); root.add(glass);
  const cx = wall.x + nx * GZ, cz = wall.z + nz * GZ, cy = gy + Y0 + H / 2;

  // ------------------------------------------------------------ the granny (front = +z, feet at y 0; her right hand is at -x)
  const SK = 0xeec3a4, SKD = 0xcf9a7c, WR = 0xb98468, HAIR = 0xe6e6ea, HAIRD = 0xc2c3cb, SKIRT = 0x5b4a7a, KNIT = 0x7f9a6a, KNITD = 0x647d52,
    SH = 0xb8475a, SHL = 0xe9c9b8, K = 0x15181a, GOLD = 0xd9a93a, WH = 0xf4f1e8, STOCK = 0xc9a184, SLIP = 0xe07a9a, WOOD = 0x6a4524;
  const mat = toon({ emissive: 0x8c8c8c }), granny = new THREE.Group(); granny.scale.setScalar(0.94); granny.visible = false; scene.add(granny);
  const part = (list, x, y, z, par) => { const o = new THREE.Mesh(mk(list), mat); o.position.set(x, y, z); par.add(o); return o; };
  const skirt = [[-0.23, 0.6, -0.17, 0.23, 0.86, 0.17, SKIRT], [-0.26, 0.26, -0.2, 0.26, 0.62, 0.2, SKIRT], [-0.265, 0.26, -0.205, 0.265, 0.3, 0.205, WH],
    [-0.17, 0.36, 0.17, 0.17, 0.84, 0.21, WH], [-0.1, 0.5, 0.21, 0.1, 0.62, 0.218, SHL]];              // long skirt, apron with a pocket
  for (let k = 0; k < 16; k++) { const f = k % 2 ? 1 : -1, x = -0.24 + (k * 0.137) % 0.46, y = 0.34 + (k * 0.093) % 0.25; skirt.push([x, y, f > 0 ? 0.2 : -0.208, x + 0.03, y + 0.03, f > 0 ? 0.207 : -0.2, k % 3 ? 0xe8c23a : SLIP]); }   // little flowers
  part(skirt, 0, 0, 0, granny);
  const legL = [[-0.05, -0.3, -0.05, 0.05, 0.02, 0.05, STOCK], [-0.06, -0.22, -0.06, 0.06, -0.17, 0.06, WR], [-0.075, -0.34, -0.09, 0.075, -0.26, 0.17, SLIP], [-0.035, -0.26, 0.09, 0.035, -0.2, 0.15, WH]];   // sagging stockings, slippers with a pompom
  const lA = part(legL, 0.11, 0.34, 0, granny), lB = part(legL, -0.11, 0.34, 0, granny);
  const up = new THREE.Group(); up.position.set(0, 0.8, -0.02); granny.add(up);                        // the hunched upper body pivots at the hips
  const torso = [[-0.22, 0, -0.14, 0.22, 0.54, 0.14, KNIT], [-0.16, 0.26, -0.24, 0.16, 0.56, -0.12, KNIT],   // cardigan, the hump
    [-0.055, 0.02, 0.14, 0.055, 0.5, 0.146, WH], [-0.06, 0.5, -0.05, 0.06, 0.64, 0.07, SK]];
  for (const y of [0.08, 0.2, 0.32]) torso.push([0.065, y, 0.14, 0.095, y + 0.03, 0.155, GOLD]);
  for (let k = 0; k < 5; k++) torso.push([-0.23 - k * 0.012, 0.5 - k * 0.055, -0.26, 0.23 + k * 0.012, 0.56 - k * 0.055, 0.155 + (k < 3 ? 0.012 : 0), k % 2 ? SHL : SH]);   // crocheted shawl, in rows
  for (let k = 0; k < 9; k++) torso.push([-0.26 + k * 0.062, 0.21, 0.15, -0.24 + k * 0.062, 0.28, 0.162, k % 2 ? SHL : SH]);   // its fringe
  for (let k = 0; k < 7; k++) { const x = -0.105 + k * 0.035, y = 0.5 - (3 - Math.abs(k - 3)) * 0.022; torso.push([x - 0.014, y - 0.014, 0.165, x + 0.014, y + 0.014, 0.19, WH]); }   // pearls
  part(torso, 0, 0, 0, up);
  const head = new THREE.Group(); head.position.set(0, 0.6, 0.03); up.add(head);
  part([[-0.135, 0.02, -0.13, 0.135, 0.31, 0.13, SK],
    [-0.15, 0.24, -0.15, 0.15, 0.345, 0.135, HAIR], [-0.15, 0.06, -0.15, 0.15, 0.3, -0.1, HAIR], [-0.155, 0.14, -0.12, -0.13, 0.3, 0.09, HAIR], [0.13, 0.14, -0.12, 0.155, 0.3, 0.09, HAIR],
    [-0.12, 0.27, 0.13, -0.03, 0.32, 0.15, HAIR], [0.03, 0.27, 0.13, 0.12, 0.32, 0.15, HAIR], [-0.012, 0.3, -0.1, 0.012, 0.35, 0.137, HAIRD],
    [-0.09, 0.34, -0.12, 0.09, 0.47, 0.05, HAIR], [-0.092, 0.39, -0.122, 0.092, 0.405, 0.052, HAIRD], [-0.16, 0.42, -0.05, 0.16, 0.435, -0.03, SH],   // bun and a knitting needle
    [-0.1, 0.235, 0.13, -0.03, 0.25, 0.138, SKD], [0.03, 0.235, 0.13, 0.1, 0.25, 0.138, SKD], [-0.08, 0.262, 0.13, 0.08, 0.268, 0.134, WR],   // brow lines
    [-0.095, 0.135, 0.13, -0.035, 0.2, 0.134, WH], [0.035, 0.135, 0.13, 0.095, 0.2, 0.134, WH],        // eyes, large behind the lenses
    [-0.08, 0.145, 0.134, -0.05, 0.185, 0.138, K], [0.05, 0.145, 0.134, 0.08, 0.185, 0.138, K],
    [-0.024, 0.09, 0.13, 0.024, 0.15, 0.18, SKD],
    [-0.125, 0.085, 0.13, -0.06, 0.12, 0.134, 0xe89a8c], [0.06, 0.085, 0.13, 0.125, 0.12, 0.134, 0xe89a8c],   // rosy cheeks
    [-0.07, 0.05, 0.13, -0.06, 0.09, 0.136, WR], [0.06, 0.05, 0.13, 0.07, 0.09, 0.136, WR],
    [-0.16, 0.08, -0.03, -0.135, 0.17, 0.03, SKD], [0.135, 0.08, -0.03, 0.16, 0.17, 0.03, SKD], [-0.162, 0.05, -0.012, -0.142, 0.08, 0.012, GOLD], [0.142, 0.05, -0.012, 0.162, 0.08, 0.012, GOLD],
  ], 0, 0, 0, head);
  // round glasses: rims only, so the eyes stay visible; the chain hangs down both sides
  const gl = [[-0.022, 0.165, 0.15, 0.022, 0.178, 0.16, K]];
  for (const s of [-1, 1]) {
    const x = s * 0.067, r = 0.05;
    gl.push([x - r, 0.115, 0.15, x + r, 0.128, 0.16, K], [x - r, 0.205, 0.15, x + r, 0.218, 0.16, K], [x - r - 0.012, 0.125, 0.15, x - r, 0.208, 0.16, K], [x + r, 0.125, 0.15, x + r + 0.012, 0.208, 0.16, K],
      [s * 0.14 - 0.008, 0.16, -0.02, s * 0.14 + 0.008, 0.175, 0.155, K]);
    for (let k = 0; k < 6; k++) gl.push([s * 0.15 - 0.006, 0.12 - k * 0.035, 0.01 + k * 0.012, s * 0.15 + 0.006, 0.14 - k * 0.035, 0.022 + k * 0.012, GOLD]);
  }
  part(gl, 0, 0, 0, head);
  const lids = part([[-0.097, 0.133, 0.139, -0.033, 0.202, 0.142, SKD], [0.033, 0.133, 0.139, 0.097, 0.202, 0.142, SKD]], 0, 0, 0, head); lids.visible = false;
  const jaw = part([[-0.075, -0.015, -0.02, 0.075, 0.035, 0.13, SK], [-0.045, 0.035, 0.05, 0.045, 0.052, 0.137, 0xa8323a], [-0.012, 0.0, 0.13, 0.012, 0.012, 0.137, WR]], 0, 0, 0, head);   // chin and lips: she chews on nothing
  const armList = [[-0.06, -0.42, -0.06, 0.06, 0.03, 0.06, KNIT], [-0.065, -0.44, -0.065, 0.065, -0.4, 0.065, KNITD], [-0.045, -0.53, -0.045, 0.045, -0.43, 0.045, SK]];
  const bag = [[-0.03, -0.2, -0.012, 0.075, -0.18, 0.012, K], [0.06, -0.42, -0.012, 0.08, -0.18, 0.012, K], [0.03, -0.62, -0.14, 0.13, -0.42, 0.14, 0x6e1f2b], [0.025, -0.5, -0.03, 0.135, -0.46, 0.03, GOLD]];
  const armL = part(armList, 0.27, 0.48, 0.02, up), sac = part(bag, 0, 0, 0, armL), armR = part(armList, -0.27, 0.48, 0.02, up);
  const cane = part([[-0.016, 0, -0.016, 0.016, 0.82, 0.016, WOOD], [-0.018, 0.8, -0.1, 0.018, 0.835, 0.03, WOOD], [-0.02, 0, -0.02, 0.02, 0.05, 0.02, K]], 0.27, 0, 0.36, granny);
  // your weapon in her right hand: the same model as in the first-person view (it points to -z there, down the arm here)
  const gun = new THREE.Mesh(G.vm.geometry, G.vm.material); gun.position.set(0, -0.46, 0.05); gun.rotation.set(-Math.PI / 2, 0, Math.PI); gun.scale.setScalar(1.25); armR.add(gun);
  // the Les Paul is too small there: she wears it across the apron instead, neck to her left, and lets go of the cane to play
  const axe = new THREE.Mesh(mk(G.lesPaul), mat); axe.geometry.computeBoundingBox();
  { const b = axe.geometry.boundingBox, k = 0.95 / (b.max.y - b.min.y); axe.geometry.translate(-(b.min.x + b.max.x) / 2, -b.min.y - (b.max.y - b.min.y) * 0.3, -b.min.z); axe.scale.setScalar(k); }
  axe.position.set(-0.05, 0.12, 0.2); axe.rotation.set(-0.3, 0, -1.15); up.add(axe);

  let walk = 0, blinkT = 2, kick = 0;
  function pose(dt, now) {                 // she stands where you stand and does what you do
    const yaw = G.yaw(), pitch = G.pitch(), t = now / 1000;
    granny.position.set(pl.x, G.surfaceAt(pl.x, pl.z), pl.z); granny.rotation.y = Math.PI - yaw;
    walk += ((pl.moving ? 1 : 0) - walk) * Math.min(1, dt * 8);
    const s = Math.sin(pl.bob * 1.1) * walk;                                    // a shuffle, not a stride
    lA.rotation.x = s * 0.55; lB.rotation.x = -s * 0.55;
    up.rotation.x = 0.36 + Math.sin(t * 1.4) * 0.012 - pitch * 0.12; up.rotation.z = s * 0.06; up.position.y = 0.8 - Math.abs(s) * 0.015;
    head.rotation.x = -0.36 - pitch * 0.75; head.rotation.z = Math.sin(t * 0.7) * 0.04; head.rotation.y = Math.sin(t * 9) * 0.012;
    kick = Math.max(kick - dt * 5, clamp(G.recoil(), 0, 1), G.swing());
    armR.rotation.x = -1.72 - pitch * 0.9 - kick * 0.45 + Math.sin(t * 11) * 0.012;           // a slight tremble
    armR.rotation.z = 0.12;
    armL.rotation.x = -1.02 - s * 0.12;
    cane.position.z = 0.42 + s * 0.05; cane.position.y = Math.max(0, Math.cos(pl.bob * 1.1)) * 0.05 * walk;
    const rock = G.vm.geometry === G.guitar;
    axe.visible = rock; gun.visible = cane.visible = sac.visible = !rock; gun.geometry = G.vm.geometry;
    if (rock) { armR.rotation.x = -0.85 + kick * 0.5 + s * 0.1; armR.rotation.z = 0.3; armL.rotation.x = -1.3; }
    jaw.position.y = -0.006 + Math.max(0, Math.sin(t * 5)) * (Math.sin(t * 0.45) > 0 ? -0.012 : 0);
    if ((blinkT -= dt) < 0) blinkT = rnd(1.8, 4.5);
    lids.visible = blinkT < 0.12;
  }

  // ------------------------------------------------------------ the reflection
  const cam = new THREE.PerspectiveCamera(), R = new THREE.Vector3(nz * -1, 0, nx), up3 = new THREE.Vector3(0, 1, 0), back = new THREE.Vector3(-nx, 0, -nz);   // R = n x up
  cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(R, up3, back));
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), ball = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), Math.hypot(W, H) / 2);
  // what the reflection leaves out: outline meshes, the whole-city meshes, and whatever is out of reach of the mirror
  let local = null, skip = [], skipT = 0;
  if (G.prisms) {
    const near = ([, , rr]) => { const o = rr[0]; for (let k = 0; k < o.length; k += 2) if (Math.hypot(o[k] - wall.x, o[k + 1] - wall.z) < NEAR) return true; return false; };
    local = G.prisms(G.blocks.filter(near), new THREE.Color(...G.wallCol));
    local.e.removeFromParent(); local.m.visible = false; local.m.castShadow = false;
  }
  const box = new THREE.Box3(), sp = new THREE.Sphere(), here = new THREE.Vector3(cx, cy, cz);
  function listSkips() {
    skip = [];
    scene.traverse(o => {
      if (o === local?.m) return;
      if (o.isLineSegments2) { skip.push(o); return; }
      if (!o.isMesh || !o.geometry || !o.frustumCulled) return;                 // the sky and the like follow the camera
      if (o.isInstancedMesh) {
        if (!o.boundingSphere) o.computeBoundingSphere();
        if (sp.copy(o.boundingSphere).applyMatrix4(o.matrixWorld).distanceToPoint(here) > REACH) skip.push(o);
        return;
      }
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      if (box.distanceToPoint(here) > REACH || (local && G.isCity(o))) skip.push(o);
    });
  }
  function reflect() {
    const E = camera.position, d = (E.x - cx) * nx + (E.z - cz) * nz;            // eye to glass
    cam.position.set(E.x - 2 * d * nx, E.y, E.z - 2 * d * nz);
    const u = (cx - cam.position.x) * R.x + (cz - cam.position.z) * R.z, v = cy - E.y, near = Math.max(0.1, d), far = camera.far;
    cam.near = near; cam.far = far;
    cam.projectionMatrix.makePerspective(u - W / 2, u + W / 2, v + H / 2, v - H / 2, near, far); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    cam.updateMatrixWorld();
    glassMat.uniforms.near.value = near; glassMat.uniforms.far.value = far;
    const t = performance.now(); if (t > skipT) { listSkips(); skipT = t + 2000; }
    const hid = [G.vm, G.flashMesh, root, ...skip].map(o => [o, o.visible]), sh = renderer.shadowMap.autoUpdate, tgt = renderer.getRenderTarget();
    for (const [o] of hid) o.visible = false;
    granny.visible = true; if (local) local.m.visible = true;
    renderer.shadowMap.autoUpdate = false;                                       // the shadows of the last frame are fine
    try { renderer.setRenderTarget(rt); renderer.render(scene, cam); }
    finally {                                                                    // whatever happens, the game gets its scene back
      renderer.setRenderTarget(tgt); renderer.shadowMap.autoUpdate = sh;
      granny.visible = false; if (local) local.m.visible = false;
      for (const [o, v0] of hid) o.visible = v0;
    }
  }

  let lastR = 0, lastF = 0, avg = 16, gap = 33, broken = false, lookT = 0, said = 0, quietT = 0, shown = false;
  const croak = () => { const f = rnd(300, 360); for (let k = 0; k < 4; k++) G.tone(f * [1, 1.25, 0.9, 1.1][k], 0.13, 0.05, "sawtooth", k * 0.14, 0, f * [1.15, 1.05, 1, 0.75][k]); };   // a quavering old voice
  return {
    home: { x: wall.x + nx * 2.2, z: wall.z + nz * 2.2 },
    dots(dot) { if (Math.hypot(wall.x - pl.x, wall.z - pl.z) < 200) dot(wall.x + nx, wall.z + nz, "#e6e6ea", 3); },
    update(dt, now) {
      root.visible = true;
      const ex = camera.position.x - cx, ez = camera.position.z - cz, d = ex * nx + ez * nz, far = Math.hypot(ex, ez);
      pm.multiplyMatrices(camera.projectionMatrix, pm.copy(camera.matrixWorld).invert()); fr.setFromProjectionMatrix(pm);
      const see = d > 0.05 && far < SEE && fr.intersectsSphere(ball);
      glassMat.uniforms.on.value = d > 0.05 ? clamp((SEE - far) / 6, 0, 1) : 0;
      quietT -= dt;
      if (!see) { shown = false; lookT = 0; return; }
      pose(dt, now);
      // the pace: 30 a second close up, 10 from afar; twice as slow each time the game runs under ~25 frames a second
      const el = now - lastF; lastF = now;
      if (shown && el > 0) { avg += (Math.min(el, 400) - avg) * 0.08; if (avg > 40 && gap < 500) { gap *= 2; avg = 25; } }
      if (!broken && (!shown || now - lastR >= gap * (far < CLOSE ? 1 : 3) - 4)) {
        lastR = now;
        try { reflect(); shown = true; } catch (e) { broken = true; console.warn("mirror:", e); }
      }
      if (broken) glassMat.uniforms.on.value = 0;
      // standing in front of it and looking at yourself
      const a = G.yaw(), facing = Math.sin(a) * -nx - Math.cos(a) * -nz;
      if (G.mode() !== "play" || far > 4.5 || facing < 0.8) { lookT = 0; return; }
      lookT += dt;
      if (lookT > 0.9 && quietT <= 0) {
        G.pop(said === 0 ? "C'EST QUI, CETTE MAMIE?" : said === 1 ? "MAIS... C'EST MOI?!" : LINES[(said - 2) % LINES.length], said < 2 ? "big" : "small");
        croak(); quietT = said++ === 0 ? 2.6 : 7;
      }
    },
    hide() { root.visible = granny.visible = false; },
    reset() { said = 0; lookT = 0; quietT = 0; gap = 33; avg = 16; },
    dispose() { scene.remove(root, granny); local?.dispose(); for (const g of geos) g.dispose(); glassMat.dispose(); rt.depthTexture.dispose(); rt.dispose(); },
    debug: { renderer, skips: () => skip, pace: () => ({ gap, avg, broken }), wall, granny, reflect, pose, rt, teleport(d = 2.2, side = 0) { G.place(wall.x + nx * d + R.x * side, wall.z + nz * d + R.z * side, Math.atan2(-nx - R.x * side / d, nz + R.z * side / d)); } },
  };
}
