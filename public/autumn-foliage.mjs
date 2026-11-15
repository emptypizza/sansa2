const TAU = 2 * Math.PI;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

const PALETTES = {
  scarlet: [0x741914, 0x902719, 0xa52a1b, 0xb73720, 0xc74c2e, 0xd86239],
  amber: [0x985022, 0xae5425, 0xc56828, 0xd57e32, 0xe49237, 0xecad59],
  gold: [0xa6762b, 0xbb8f35, 0xcba449, 0xddb656, 0xe3c168, 0xecc777],
  ochre: [0x686344, 0x7b794e, 0x948851, 0xa5975e, 0xb0a363, 0xc0aa6b],
  pale: [0x988b72, 0xb4a58b, 0xc5b398, 0xd4c2a4, 0xddd0b8, 0xece0c8],
  mixed: [0x8b442b, 0xa4592b, 0xbf682e, 0xce8b3b, 0xd9a44e, 0xa29359],
};

const POINTED_LEAF = [
  [0, -0.49], [0.30, -0.29], [0.41, 0.12], [0.12, 0.60], [-0.28, 0.28], [-0.36, -0.13],
];
const LOBED_LEAF = [
  [0, -0.47], [0.21, -0.25], [0.53, -0.15], [0.27, 0.06], [0.39, 0.36], [0.11, 0.28],
  [0, 0.61], [-0.14, 0.30], [-0.42, 0.34], [-0.28, 0.04], [-0.51, -0.15], [-0.22, -0.28],
];

function randomGenerator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function leafGeometry(THREE, outline) {
  const positions = [];
  const colors = [];
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % outline.length];
    positions.push(0, 0.02, 0.105, a[0], a[1], -0.05 * Math.abs(a[0]), b[0], b[1], -0.05 * Math.abs(b[0]));
    const shade = (a[0] + b[0]) > 0 ? 0.81 : 0.95;
    colors.push(1, 1, 1, shade, shade, shade, shade, shade, shade);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function populateTree(THREE, tree, seed, branches, leaves) {
  const { x, z, y = 0, height = 7, spread = height * 0.38, density = 1 } = tree;
  const random = randomGenerator(seed ^ Math.imul(Math.round(x * 997), 73856093) ^ Math.imul(Math.round(z * 997), 19349663));
  const codes = Array.isArray(tree.palette) && tree.palette.length ? tree.palette : PALETTES[tree.palette] ?? PALETTES.mixed;
  const palette = codes.map((color) => new THREE.Color(color));
  const bark = new THREE.Color(tree.bark ?? 0x685446);
  const thickness = height * 0.030;
  const leanX = tree.lean?.x ?? (random() - 0.5) * height * 0.18;
  const leanZ = tree.lean?.z ?? (random() - 0.5) * height * 0.18;
  const turn = random() * TAU;
  const points = [0, 0.20, 0.42, 0.61, 0.79, 0.97].map((t) => new THREE.Vector3(
    x + leanX * t * t + Math.sin(t * 7 + turn) * height * 0.017 * t,
    y + height * t,
    z + leanZ * t * t + Math.cos(t * 8 + turn) * height * 0.015 * t,
  ));
  const radii = [1.17, 0.84, 0.62, 0.44, 0.28, 0.16];

  function twig(from, to, radius) {
    branches.push({ from, to, radius, color: bark.clone().multiplyScalar(0.75 + random() * 0.33) });
  }

  for (let i = 0; i < points.length - 1; i++) {
    twig(points[i], points[i + 1], thickness * radii[i]);
  }

  function cluster(center, azimuth, width, depth, count) {
    const cos = Math.cos(azimuth);
    const sin = Math.sin(azimuth);
    const tint = palette[Math.floor(random() * palette.length)];
    for (let i = 0, length = Math.round(count * density); i < length; i++) {
      const angle = random() * TAU;
      const radial = Math.sqrt(random());
      const along = Math.cos(angle) * radial * width;
      const across = Math.sin(angle) * radial * depth;
      const lift = (random() + random() - 1) * depth * 1.23;
      const size = height * (0.023 + random() * 0.030) * (1 - radial * 0.23);
      const personal = palette[Math.floor(random() * palette.length)];
      const blend = random() * 0.47;
      const shade = 0.69 + random() * 0.39 + Math.max(0, lift / depth) * 0.16;
      const shape = random() < 0.29 ? 1 : 0;
      leaves[shape].push({
        x: center.x + along * cos - across * sin,
        y: center.y + lift,
        z: center.z + along * sin + across * cos,
        pitch: (random() - 0.34) * Math.PI,
        yaw: random() * TAU,
        roll: random() * TAU,
        sx: size * (0.78 + random() * 0.52),
        sy: size * (0.92 + random() * 0.56),
        size,
        r: (tint.r + (personal.r - tint.r) * blend) * shade,
        g: (tint.g + (personal.g - tint.g) * blend) * shade,
        b: (tint.b + (personal.b - tint.b) * blend) * shade,
      });
    }
  }

  const branchCount = Math.max(6, Math.round(height * 1.18));
  for (let i = 0; i < branchCount; i++) {
    const layer = i / (branchCount - 1);
    const azimuth = turn + i * GOLDEN_ANGLE + (random() - 0.5) * 0.54;
    const outward = spread * (0.59 + random() * 0.37) * (1 - 0.43 * layer);
    const trunkSegment = 1 + layer * 3.66;
    const index = Math.floor(trunkSegment);
    const origin = points[index].clone().lerp(points[index + 1], trunkSegment - index);
    const rise = height * (0.10 + random() * 0.12) * (1 - layer * 0.36);
    const radius = thickness * (0.42 - layer * 0.25) * (0.90 + random() * 0.25);
    const elbow = origin.clone().add(new THREE.Vector3(
      Math.cos(azimuth) * outward * 0.53, rise * 0.47, Math.sin(azimuth) * outward * 0.53,
    ));
    const bend = azimuth + (random() - 0.5) * 0.51;
    const tip = elbow.clone().add(new THREE.Vector3(Math.cos(bend) * outward * 0.47, rise * 0.53, Math.sin(bend) * outward * 0.47));
    twig(origin, elbow, radius);
    twig(elbow, tip, radius * 0.62);

    const twigCount = 2 + (random() < 0.68 ? 1 : 0);
    for (let j = 0; j < twigCount; j++) {
      const side = (i + j) % 2 ? 1 : -1;
      const heading = bend + side * (0.56 + random() * 0.58);
      const branchPoint = elbow.clone().lerp(tip, 0.10 + j * 0.26);
      const length = spread * (0.14 + random() * 0.15) * (1 - 0.18 * layer);
      const twigEnd = branchPoint.clone().add(new THREE.Vector3(
        Math.cos(heading) * length, height * (0.035 + random() * 0.10), Math.sin(heading) * length,
      ));
      twig(branchPoint, twigEnd, radius * (0.25 + random() * 0.12));
      const width = spread * (0.18 + random() * 0.14);
      const depth = spread * (0.10 + random() * 0.10);
      cluster(twigEnd, heading, width, depth, 24 + random() * 15);
    }
    cluster(tip, bend, spread * 0.22, spread * 0.14, 13 + random() * 11);
  }

  const top = points.at(-1);
  cluster(top, turn, spread * 0.29, spread * 0.20, 44);
}

/** Creates procedural autumn trees. Use world units for x, y, z, height, spread, and lean. */
export function buildAutumnFoliage(THREE, trees, { seed = 1189, leafShadows = true, wind = true } = {}) {
  const group = new THREE.Group();
  group.name = 'Autumn foliage';
  if (!trees.length) return group;
  const branches = [];
  const leaves = [[], []];
  for (const tree of trees) populateTree(THREE, tree, seed, branches, leaves);
  const object = new THREE.Object3D();
  const direction = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const color = new THREE.Color();

  const barkGeometry = new THREE.CylinderGeometry(0.69, 1, 1, 7, 1);
  const barkMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, flatShading: true });
  const skeleton = new THREE.InstancedMesh(barkGeometry, barkMaterial, branches.length);
  skeleton.name = 'Trunks and branches';
  skeleton.castShadow = true;
  branches.forEach(({ from, to, radius, color: bark }, i) => {
    direction.subVectors(to, from);
    object.position.copy(from).addScaledVector(direction, 0.5);
    object.scale.set(radius, direction.length(), radius);
    object.quaternion.setFromUnitVectors(up, direction.normalize());
    object.updateMatrix();
    skeleton.setMatrixAt(i, object.matrix);
    skeleton.setColorAt(i, bark);
  });
  skeleton.computeBoundingSphere();
  group.add(skeleton);

  const leafMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide, vertexColors: true });
  const seconds = { value: 0 };
  if (wind && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    leafMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.autumnTime = seconds;
      shader.vertexShader = 'uniform float autumnTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 bladeAnchor = instanceMatrix[3].xyz;
          float bladePhase = dot(bladeAnchor, vec3(1.85, 1.35, 1.68));
          float gust = sin(autumnTime * 2.45 + bladePhase) * 0.06;
          transformed.z += gust * max(0.0, transformed.y + 0.47);
        #endif
      `);
    };
  }

  leaves.forEach((records, i) => {
    if (!records.length) return;
    const geometry = leafGeometry(THREE, i === 0 ? POINTED_LEAF : LOBED_LEAF);
    const canopy = new THREE.InstancedMesh(geometry, leafMaterial, records.length);
    canopy.name = i === 0 ? 'Pointed angular leaves' : 'Lobed angular leaves';
    canopy.castShadow = leafShadows;
    canopy.onBeforeRender = () => { seconds.value = performance.now() / 1000; };
    records.forEach(({ x, y, z, pitch, yaw, roll, sx, sy, size, r, g, b }, index) => {
      object.position.set(x, y, z);
      object.rotation.set(pitch, yaw, roll);
      object.scale.set(sx, sy, size);
      object.updateMatrix();
      canopy.setMatrixAt(index, object.matrix);
      canopy.setColorAt(index, color.setRGB(r, g, b));
    });
    canopy.computeBoundingSphere();
    group.add(canopy);
  });
  return group;
}
