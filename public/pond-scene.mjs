import {
  ENTRY_POND, FLOATING_LAMPS, POND_BENCHES, POND_BRIDGE, POND_CENTER, POND_DECK, SHELTER_LAMPS,
  SHELTER_PATH, pondBoundary, pondBridgeHeight, pondBridgePosition,
} from './pond-layout.mjs';
import { riverDistance } from './river-layout.mjs';

const TAU = Math.PI * 2;

export function createPonds(THREE, parent) {
  const garden = new THREE.Group();
  garden.name = '연꽃 연못과 연못 쉼터';
  parent.add(garden);
  let seed = 11889;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const material = (color, options) => new THREE.MeshStandardMaterial({ color, roughness: .92, ...options });
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const wood = material(0x513126);
  const trim = material(0x39271f);
  const stone = material(0x848377);
  const slate = material(0xffffff, { vertexColors: true });
  const time = { value: 0 };

  function box(group, paint, x, y, z, width, height, depth) {
    const mesh = new THREE.Mesh(cube, paint);
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, depth);
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  function coloredSurfacing(vertices, colors, indices, paint, name) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, paint);
    mesh.name = name;
    mesh.receiveShadow = true;
    garden.add(mesh);
  }

  const water = material(0xffffff, { vertexColors: true, roughness: .54, metalness: .08 });
  water.onBeforeCompile = (shader) => {
    shader.uniforms.pondTime = time;
    shader.vertexShader = 'varying vec2 pondPoint;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n pondPoint = position.xz;');
    shader.fragmentShader = 'varying vec2 pondPoint;\n uniform float pondTime;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float longRipples = sin(pondPoint.y * 11.0 + sin(pondPoint.x * 1.3 + pondTime) * 1.9 - pondTime * 2.1);
      float crossing = sin(pondPoint.y * 18.0 + pondPoint.x * 2.2 - pondTime * 1.2);
      float lightWave = pow(max(0.0, longRipples * crossing), 3.0);
      diffuseColor.rgb *= .96 + .13 * lightWave + .045 * longRipples;
    `);
  };

  function patch(pond) {
    const count = 128;
    const vertices = [];
    const colors = [];
    const indices = [];
    const ink = new THREE.Color();
    for (const [fraction, level, shade] of [[0, pond.height, 0x165765], [.76, pond.height, 0x206575], [1, pond.height, 0x246c78], [1.031, .002, 0x6e5440], [1.053, -.034, 0x988265]]) {
      for (let i = 0; i < count; i++) {
        const edge = pondBoundary(pond, i * TAU / count);
        vertices.push(pond.x + (edge.x - pond.x) * fraction, level, pond.z + (edge.z - pond.z) * fraction);
        ink.setHex(shade).multiplyScalar(.91 + random() * .13);
        colors.push(ink.r, ink.g, ink.b);
      }
    }
    for (let ring = 0; ring < 4; ring++) {
      for (let i = 0; i < count; i++) {
        const a = ring * count + i;
        const b = ring * count + (i + 1) % count;
        if (ring >= 2 && pond === ENTRY_POND && riverDistance(vertices[a * 3], vertices[a * 3 + 2]) < .23) continue;
        indices.push(a, b + count, a + count, a, b, b + count);
      }
    }
    coloredSurfacing(vertices, colors, indices.slice(0, count * 12), water, '연못 수면');
    coloredSurfacing(vertices, colors, indices.slice(count * 12), slate, '흙과 돌 가장자리');
  }
  patch(ENTRY_POND);
  patch(POND_CENTER);

  function circlePath() {
    const vertices = [];
    const colors = [];
    const indices = [];
    const gray = new THREE.Color();
    const stones = [0x797a70, 0x827e74, 0x6b6f65, 0x8c887c];
    const { rx, rz, width } = SHELTER_PATH;
    for (let i = 0; i < 57; i++) {
      const start = i * TAU / 57 + .0035;
      const end = (i + 1) * TAU / 57 - .0035;
      const center = (start + end) / 2;
      const offset = vertices.length / 3;
      gray.setHex(stones[i % stones.length]);
      const points = [[end, -.40], [center, -.51], [start, -.43], [start, .41], [center, .50], [end, .39]];
      for (const [angle, radius] of [[center, 0], ...points]) {
        const edge = radius * width + (random() - .5) * .11;
        vertices.push(POND_CENTER.x + (rx + edge) * Math.cos(angle), .023 + random() * .008, POND_CENTER.z + (rz + edge) * Math.sin(angle));
        const value = .94 + random() * .13;
        colors.push(gray.r * value, gray.g * value, gray.b * value);
      }
      for (let n = 0; n < points.length; n++) indices.push(offset, offset + 1 + n, offset + 1 + (n + 1) % points.length);
    }
    coloredSurfacing(vertices, colors, indices, material(0xffffff, { vertexColors: true, side: THREE.DoubleSide }), '쉼터 둘레 돌길');
  }
  circlePath();

  const rock = new THREE.IcosahedronGeometry(1, 1);
  const positions = [];
  for (const [pond, count] of [[ENTRY_POND, 54], [POND_CENTER, 32]]) {
    for (let n = 0; n < count; n++) {
      const angle = (n + random() * .55) * TAU / count;
      const edge = pondBoundary(pond, angle, .14 + random() * .23);
      if (pond === POND_CENTER && Math.abs(angle > Math.PI ? angle - TAU : angle) < .30) continue;
      if (pond === ENTRY_POND && (Math.abs(edge.x - 31.5) < 1.65 || riverDistance(edge.x, edge.z) < .6)) continue;
      positions.push(edge);
    }
  }
  const shore = new THREE.InstancedMesh(rock, material(0xffffff, { flatShading: true }), positions.length);
  const transform = new THREE.Object3D();
  const color = new THREE.Color();
  positions.forEach(({ x, z }, i) => {
    const spread = .23 + random() * .44;
    transform.position.set(x, .07, z);
    transform.rotation.set(random(), random() * TAU, random());
    transform.scale.set(spread * 1.7, spread * .58, spread);
    transform.updateMatrix();
    shore.setMatrixAt(i, transform.matrix);
    shore.setColorAt(i, color.setHex([0x5b6352, 0x737569, 0x898474, 0x69775a][i % 4]));
  });
  shore.receiveShadow = true;
  shore.castShadow = true;
  garden.add(shore);

  function bridge() {
    const { length, width, yaw } = POND_BRIDGE;
    const count = Math.ceil(length / .29);
    const deck = new THREE.InstancedMesh(cube, material(0xffffff), count);
    const pitch = length / count;
    for (let n = 0; n < count; n++) {
      const along = (n + .5) * pitch;
      const at = pondBridgePosition(along);
      const slope = (pondBridgeHeight(Math.min(length, along + .1)) - pondBridgeHeight(Math.max(0, along - .1))) / .2;
      transform.position.set(at.x, pondBridgeHeight(along) - .0425, at.z);
      transform.rotation.set(-Math.atan(slope), yaw, 0, 'YXZ');
      transform.scale.set(width, .085, pitch - .013);
      transform.updateMatrix();
      deck.setMatrixAt(n, transform.matrix);
      deck.setColorAt(n, color.setHex(0x58372a).multiplyScalar(.74 + random() * .40));
    }
    deck.receiveShadow = true;
    deck.name = '입구 연못 목교';
    garden.add(deck);
    for (const side of [-1, 1]) {
      const across = side * (width / 2 - .06);
      for (let along = .38; along < length; along += 1.85) {
        const at = pondBridgePosition(along, across);
        const post = box(garden, trim, at.x, pondBridgeHeight(along) + .43, at.z, .10, .87, .11);
        post.rotation.y = yaw;
        post.castShadow = true;
      }
      for (const lift of [.35, .84]) {
        const path = [];
        for (let n = 0; n <= 24; n++) {
          const along = .34 + (length - .68) * n / 24;
          const at = pondBridgePosition(along, across);
          path.push(new THREE.Vector3(at.x, pondBridgeHeight(along) + lift, at.z));
        }
        const rail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 40, lift > .7 ? .057 : .033, 5, false), trim);
        rail.castShadow = true;
        garden.add(rail);
      }
    }
  }
  bridge();

  for (let i = 0; i < 15; i++) {
    const z = POND_DECK.z - POND_DECK.depth / 2 + (i + .5) * POND_DECK.depth / 15;
    box(garden, i % 4 ? wood : trim, POND_DECK.x, POND_DECK.height - .06, z, POND_DECK.width, .12, POND_DECK.depth / 15 - .011);
  }
  for (const bench of POND_BENCHES) {
    const root = new THREE.Group();
    root.position.set(bench.x, 0, bench.z);
    root.rotation.y = bench.angle;
    garden.add(root);
    for (const side of [-1, 1]) {
      box(root, trim, side * 1.04, .27, 0, .083, .54, .61).castShadow = true;
      box(root, trim, side * 1.04, .67, -.34, .08, .62, .09).castShadow = true;
      box(root, trim, side * 1.04, .62, -.02, .11, .072, .70).castShadow = true;
    }
    for (let i = 0; i < 5; i++) box(root, wood, 0, .46, -.29 + i * .13, 2.3, .06, .118);
    for (let i = 0; i < 3; i++) box(root, wood, 0, .65 + i * .11, -.34, 2.29, .085, .07);
  }

  const pale = material(0xffccb2, { emissive: 0xffba68, emissiveIntensity: .25, roughness: .72 });
  const pink = material(0xd78a75, { emissive: 0xffba68, emissiveIntensity: .13 });
  const core = material(0xffe8ae, { emissive: 0xffbd72, emissiveIntensity: .45 });
  const petalGeometry = new THREE.SphereGeometry(1, 8, 6);
  const lamps = [];
  for (const [pond, lampList] of [[ENTRY_POND, FLOATING_LAMPS], [POND_CENTER, SHELTER_LAMPS]]) {
    lampList.forEach(({ x, z, size }, index) => {
      const lamp = new THREE.Group();
      lamp.position.set(x, pond.height + .022, z);
      lamp.scale.setScalar(size);
      for (const [radius, paint] of [[.68, pink], [.40, pale]]) {
        for (let n = 0; n < 7; n++) {
          const angle = (n + radius * 2) * TAU / 7;
          const petal = new THREE.Mesh(petalGeometry, paint);
          petal.position.set(Math.sin(angle) * radius, radius > .5 ? .14 : .36, Math.cos(angle) * radius);
          petal.scale.set(.24, .40, .125);
          petal.rotation.set(.55 + radius * .38, angle, 0, 'YXZ');
          lamp.add(petal);
        }
      }
      const ember = new THREE.Mesh(petalGeometry, core);
      ember.position.y = .29;
      ember.scale.set(.36, .25, .36);
      lamp.add(ember);
      lamps.push({ group: lamp, x, z, y: pond.height + .022, phase: index * 1.879 });
    });
  }
  const lampMaterials = [pink, pale, core];
  const lampLayers = lampMaterials.map((paint) => {
    const petals = lamps.flatMap(({ group }) => group.children.filter((petal) => petal.material === paint).map((petal) => {
      petal.updateMatrix();
      return { group, matrix: petal.matrix };
    }));
    const mesh = new THREE.InstancedMesh(petalGeometry, paint, petals.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    garden.add(mesh);
    return { mesh, petals };
  });

  const leaf = new THREE.Shape();
  leaf.moveTo(0, 0);
  leaf.absarc(0, 0, 1, .29, TAU - .29, false);
  leaf.lineTo(0, 0);
  const lilyGeometry = new THREE.ShapeGeometry(leaf, 12);
  lilyGeometry.rotateX(-Math.PI / 2);
  const pads = new THREE.InstancedMesh(lilyGeometry, material(0xffffff, { side: THREE.DoubleSide }), 43);
  for (let i = 0; i < pads.count; i++) {
    const pond = i < 12 ? POND_CENTER : ENTRY_POND;
    const angle = random() * TAU;
    const reach = .26 + random() * .58;
    const edge = pondBoundary(pond, angle);
    let x = pond.x + (edge.x - pond.x) * reach;
    if (pond === ENTRY_POND && Math.abs(x - 31.5) < 1.65) x -= 2.15;
    const z = pond.z + (edge.z - pond.z) * reach;
    const size = .16 + random() * .29;
    transform.position.set(x, pond.height + .017, z);
    transform.rotation.set(0, random() * TAU, 0);
    transform.scale.set(size, 1, size);
    transform.updateMatrix();
    pads.setMatrixAt(i, transform.matrix);
    pads.setColorAt(i, color.setHex([0x66964f, 0x8bab5c, 0x507d50, 0x9aac63][i % 4]));
  }
  garden.add(pads);

  const lanternLight = material(0xeadac0, { emissive: 0xd0a36e, emissiveIntensity: .24 });
  for (const angle of [1.4, 3.3, 4.8]) {
    const x = POND_CENTER.x + Math.cos(angle) * 6.8;
    const z = POND_CENTER.z + Math.sin(angle) * 6.8;
    box(garden, stone, x, .10, z, .57, .20, .55);
    box(garden, stone, x, .42, z, .24, .50, .23);
    box(garden, trim, x, .89, z, .49, .50, .45);
    box(garden, lanternLight, x, .89, z, .38, .31, .463);
    box(garden, stone, x, 1.17, z, .65, .12, .60);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(.48, .25, 4), stone);
    cap.position.set(x, 1.343, z);
    cap.rotation.y = Math.PI / 4;
    garden.add(cap);
  }

  const reedPositions = [];
  for (const pond of [ENTRY_POND, POND_CENTER]) {
    for (let clump = 0; clump < 17; clump++) {
      const at = pondBoundary(pond, random() * TAU, .24 + random() * .46);
      if (pond === ENTRY_POND && (Math.abs(at.x - 31.5) < 2 || riverDistance(at.x, at.z) < .6)) continue;
      if (pond === POND_CENTER && Math.abs(at.z - POND_DECK.z) < 1.9 && at.x > POND_CENTER.x) continue;
      for (let blade = 0; blade < 4; blade++) reedPositions.push({ x: at.x + (random() - .5) * .32, z: at.z + (random() - .5) * .34 });
    }
  }
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute([-.05, 0, 0, .05, 0, 0, .038, .57, .20], 3));
  blade.computeVertexNormals();
  const reeds = new THREE.InstancedMesh(blade, material(0xffffff, { side: THREE.DoubleSide }), reedPositions.length);
  reedPositions.forEach(({ x, z }, i) => {
    transform.position.set(x, .01, z);
    transform.rotation.set(0, random() * TAU, (random() - .5) * .8);
    transform.scale.set(1, .55 + random() * .7, .7 + random() * .4);
    transform.updateMatrix();
    reeds.setMatrixAt(i, transform.matrix);
    reeds.setColorAt(i, color.setHex([0x788758, 0x68734a, 0x8b9162][i % 3]));
  });
  garden.add(reeds);

  garden.updateWorldMatrix(true, true);
  const pondSpace = new THREE.Matrix4().copy(garden.matrixWorld).invert();
  const boxGroups = new Map();
  garden.traverse((mesh) => {
    if (mesh.geometry !== cube || mesh.isInstancedMesh) return;
    if (!boxGroups.has(mesh.material)) boxGroups.set(mesh.material, []);
    boxGroups.get(mesh.material).push(mesh);
  });
  const combined = new THREE.Matrix4();
  for (const [paint, boxes] of boxGroups) {
    const batch = new THREE.InstancedMesh(cube, paint, boxes.length);
    batch.receiveShadow = true;
    batch.castShadow = boxes.some((item) => item.castShadow);
    boxes.forEach((item, index) => {
      batch.setMatrixAt(index, combined.multiplyMatrices(pondSpace, item.matrixWorld));
      item.removeFromParent();
    });
    garden.add(batch);
  }

  function update(seconds) {
    time.value = seconds;
    for (const { group, x, z, y, phase } of lamps) {
      group.position.set(x + .075 * Math.sin(seconds * .45 + phase), y + .007 * Math.sin(seconds * 1.56 + phase) + .004 * Math.cos(seconds * .86), z + .055 * Math.cos(seconds * .52 + phase));
      group.rotation.z = .020 * Math.sin(seconds + phase);
      group.updateMatrix();
    }
    for (const { mesh, petals } of lampLayers) {
      petals.forEach(({ group, matrix }, i) => mesh.setMatrixAt(i, combined.multiplyMatrices(group.matrix, matrix)));
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  update(0);
  return { update };
}
