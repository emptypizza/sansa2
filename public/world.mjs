import * as THREE from 'three';
import { BOW_ACTION_DURATION, BOW_CYCLE_DURATION, CUSHION_COLUMNS, CUSHION_ROWS, CUSHIONS, INCENSE_APPROACH, INCENSE_EXIT, INCENSE_SEQUENCE_DURATION, INCENSE_BURN_DURATION } from './hall-layout.mjs';
import { WORK_HAT, WORK_PICKUP, WORK_DROP } from './work-layout.mjs';
import { BELL_PAVILION, BELL_APPROACH, BELL_REACH, PAGODA, PAGODA_APPROACH, PAGODA_BOW_DURATION } from './outdoor-rituals.mjs';
import { buildAutumnFoliage } from './autumn-foliage.mjs';
import { POND_BENCHES, POND_CENTER, POND_DESTINATION, pondAllowsWalking, pondBenchForSeat, pondSeatById, pondFloorHeight, nearPondWater } from './pond-layout.mjs';
import { createPonds } from './pond-scene.mjs';
import { VILLAGE_LAYOUT_OFFSET, RIVER_START_Z, RIVER_END_Z, RIVER_BANK_WIDTH, RIVER_BRIDGES, RIVER_APPROACH, riverSection, riverDistance, isRiverBlocked, riverTerrainHeight, riverBridgeHeight, riverWalkHeight, riverCrossingWaypoints } from './river-layout.mjs';

const TAU = Math.PI * 2;
const BOW_PREPARE_END = 550 / BOW_ACTION_DURATION;
const BOW_DESCENT_END = 2250 / BOW_ACTION_DURATION;
const BOW_HOLD_END = 2900 / BOW_ACTION_DURATION;
const TORSO_PIVOT = 0.43;
const RED = 0x873d30;
const GREEN = 0x386254;
const GOLD = 0xd99c43;
const clamp = THREE.MathUtils.clamp;
const UP = new THREE.Vector3(0, 1, 0);
const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
const roundGeometry = new THREE.SphereGeometry(1, 24, 16);
const lowSphere = new THREE.IcosahedronGeometry(1, 1);
const cylinderGeometry = new THREE.CylinderGeometry(1, 1, 1, 20);
const coffeeCupGeometry = new THREE.CylinderGeometry(1, 0.76, 1, 16);
const helmetGeometry = new THREE.SphereGeometry(1, 20, 12, 0, TAU, 0, Math.PI / 2);

const workTileProfile = new THREE.Shape();
workTileProfile.moveTo(-0.25, 0.015);
workTileProfile.quadraticCurveTo(0, 0.18, 0.25, 0.015);
workTileProfile.lineTo(0.25, -0.021);
workTileProfile.quadraticCurveTo(0, 0.127, -0.25, -0.021);
workTileProfile.closePath();
const workTileGeometry = new THREE.ExtrudeGeometry(workTileProfile, {
  depth: 0.575, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.009, bevelSegments: 1, curveSegments: 9,
});
workTileGeometry.translate(0, 0, -0.2875);

function material(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.82, ...extra });
}

function randomGenerator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function texture(renderer, width, height, paint, repeatX = 1, repeatY = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  paint(ctx, width, height);
  const output = new THREE.CanvasTexture(canvas);
  output.colorSpace = THREE.SRGBColorSpace;
  output.wrapS = output.wrapT = THREE.RepeatWrapping;
  output.repeat.set(repeatX, repeatY);
  output.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return output;
}

function woodTexture(renderer) {
  return texture(renderer, 1024, 1024, (ctx, width, height) => {
    const random = randomGenerator(915);
    for (let row = 0; row < 13; row++) {
      const start = row * height / 13;
      const plank = height / 13;
      const tint = 78 + Math.round(random() * 43);
      ctx.fillStyle = `rgb(${tint + 44}, ${tint + 14}, ${tint - 4})`;
      ctx.fillRect(0, start, width, plank);
      ctx.fillStyle = '#482f25';
      ctx.fillRect(0, start, width, 2);
      ctx.fillStyle = '#c79260';
      ctx.fillRect(0, start + 2, width, 1);
      const seam = (row * 201 + 148) % width;
      ctx.fillStyle = '#785039';
      ctx.fillRect(seam, start, 2, plank);
      for (let i = 0; i < 70; i++) {
        const x = random() * width;
        const y = start + random() * plank;
        const length = 18 + random() * 250;
        ctx.strokeStyle = random() < 0.45 ? '#5c382822' : '#ffd1a328';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + length * 0.55, y + (random() - 0.5) * 7, x + length, y + (random() - 0.5) * 5);
        ctx.stroke();
      }
    }
  }, 2, 2);
}

function dancheongTexture(renderer) {
  return texture(renderer, 256, 128, (ctx, width, height) => {
    ctx.fillStyle = '#426b58';
    ctx.fillRect(0, 0, width, height);
    const stripes = ['#321d27', '#cc6945', '#e9c46d', '#3d6c62', '#eee0a2', '#a34c39'];
    stripes.forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, 4 + i * 4, width, 3);
      ctx.fillRect(0, height - 7 - i * 4, width, 3);
    });
    for (let x = 0; x <= width; x += 64) {
      ctx.save();
      ctx.translate(x, height / 2);
      ctx.strokeStyle = '#ead394';
      ctx.lineWidth = 2;
      ctx.fillStyle = '#7c423b';
      ctx.beginPath();
      ctx.moveTo(0, -30);
      ctx.quadraticCurveTo(39, -18, 27, 0);
      ctx.quadraticCurveTo(37, 17, 0, 29);
      ctx.quadraticCurveTo(-39, 17, -27, 0);
      ctx.quadraticCurveTo(-38, -17, 0, -30);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#5d8f79';
      for (let petal = 0; petal < 6; petal++) {
        ctx.rotate(TAU / 6);
        ctx.beginPath();
        ctx.ellipse(0, -11, 5, 9, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#d9ab63';
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  });
}

function hallPaper(renderer) {
  return texture(renderer, 256, 512, (ctx, width, height) => {
    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, '#e1d7ae');
    gradient.addColorStop(0.48, '#f3e9cb');
    gradient.addColorStop(1, '#cabe94');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    const random = randomGenerator(9811);
    ctx.fillStyle = '#73664722';
    for (let i = 0; i < 1400; i++) {
      ctx.fillRect(random() * width, random() * height, random() * 11 + 0.8, random() * 2 + 0.6);
    }
    for (let x = 0; x <= 6; x++) {
      const start = Math.round(x * width / 6);
      ctx.fillStyle = '#554933';
      ctx.fillRect(start - 3, 0, 6, height);
      ctx.fillStyle = '#a08655';
      ctx.fillRect(start + 2, 0, 2, height);
    }
    for (let y = 0; y <= 11; y++) {
      const start = Math.round(y * height / 11);
      ctx.fillStyle = y === 4 || y === 8 ? '#554730' : '#625137';
      ctx.fillRect(0, start - 2, width, y === 4 || y === 8 ? 7 : 5);
      ctx.fillStyle = '#bea576';
      ctx.fillRect(0, start + 2, width, 1);
    }
  });
}

function altarMural(renderer) {
  return texture(renderer, 512, 512, (ctx, width, height) => {
    const edge = ctx.createRadialGradient(width / 2, height * 0.43, 20, width / 2, height * 0.43, width * 0.7);
    edge.addColorStop(0, '#704728');
    edge.addColorStop(0.49, '#5b3829');
    edge.addColorStop(1, '#432521');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#b88a4b';
    ctx.lineWidth = 3;
    ctx.strokeRect(19, 16, width - 38, height - 34);
    ctx.strokeRect(27, 25, width - 54, height - 50);
    const centerX = width / 2;
    const centerY = height * 0.40;
    for (let ring = 0; ring < 4; ring++) {
      ctx.strokeStyle = ['#c09a58', '#a57143', '#a28d59', '#c3a36c'][ring];
      ctx.beginPath();
      ctx.ellipse(centerX, centerY, 70 + ring * 14, 100 + ring * 14, 0, 0, TAU);
      ctx.stroke();
    }
    for (let i = 0; i < 34; i++) {
      const angle = i * TAU / 34;
      const rx = Math.cos(angle);
      const ry = Math.sin(angle);
      ctx.fillStyle = i % 2 ? '#aa7550' : '#bb9a61';
      ctx.beginPath();
      ctx.ellipse(centerX + rx * 111, centerY + ry * 140, 3.6, 8.8, angle + Math.PI / 2, 0, TAU);
      ctx.fill();
    }
    const random = randomGenerator(514);
    for (let i = 0; i < 56; i++) {
      const x = 37 + random() * (width - 74);
      const y = 34 + random() * (height - 68);
      if (withinEllipse(x, y, centerX, centerY, 117, 140)) continue;
      const broad = 7 + random() * 16;
      ctx.strokeStyle = ['#b08c505e', '#86907391', '#b7a19a3f', '#b76f4b82'][i % 4];
      ctx.beginPath();
      ctx.moveTo(x - broad, y);
      ctx.bezierCurveTo(x - broad * 0.2, y, x - broad * 0.5, y - broad * 0.85, x + broad * 0.18, y - broad * 0.6);
      ctx.bezierCurveTo(x + broad * 1.2, y - broad * 0.4, x + broad * 0.44, y + broad * 0.55, x + broad * 1.44, y + broad * 0.27);
      ctx.stroke();
    }
    for (let y = 48; y < height - 33; y += 28) {
      for (const x of [39, width - 39]) {
        ctx.fillStyle = '#ad784d';
        ctx.beginPath();
        ctx.moveTo(x, y - 7);
        ctx.lineTo(x + 5, y);
        ctx.lineTo(x, y + 7);
        ctx.lineTo(x - 5, y);
        ctx.closePath();
        ctx.fill();
      }
    }
  });
}

function gradientSky(renderer) {
  const map = texture(renderer, 1024, 288, (ctx, width, height) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, '#426587');
    gradient.addColorStop(0.30, '#6083a5');
    gradient.addColorStop(0.34, '#7da5ba');
    gradient.addColorStop(0.48, '#adc3c7');
    gradient.addColorStop(0.52, '#d3d4c5');
    gradient.addColorStop(0.70, '#b7c5c4');
    gradient.addColorStop(1, '#c7c8aa');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    for (const [u, v, across, deep, angle, opacity] of [[0.69, 0.403, 0.064, 0.013, -0.06, 0.20], [0.737, 0.369, 0.063, 0.009, 0.052, 0.17], [0.768, 0.388, 0.036, 0.008, -0.08, 0.22], [0.811, 0.414, 0.050, 0.012, -0.055, 0.18]]) {
      ctx.save();
      ctx.translate(u * width, v * height);
      ctx.rotate(angle);
      ctx.scale(across * width, deep * height);
      const veil = ctx.createRadialGradient(-0.17, 0.05, 0, 0, 0, 1);
      veil.addColorStop(0, `rgba(237,234,219,${opacity})`);
      veil.addColorStop(0.45, `rgba(233,231,213,${opacity * 0.58})`);
      veil.addColorStop(1, 'rgba(223,225,211,0)');
      ctx.fillStyle = veil;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
  });
  return new THREE.Mesh(new THREE.SphereGeometry(146, 38, 24), new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }));
}

function mesh(parent, geometry, mat, x, y, z, sx, sy, sz) {
  const object = new THREE.Mesh(geometry, mat);
  object.position.set(x, y, z);
  object.scale.set(sx, sy, sz);
  parent.add(object);
  return object;
}

function box(parent, mat, x, y, z, sx, sy, sz) {
  return mesh(parent, boxGeometry, mat, x, y, z, sx, sy, sz);
}

function sphere(parent, mat, x, y, z, sx, sy, sz) {
  return mesh(parent, roundGeometry, mat, x, y, z, sx, sy, sz);
}

function cylinder(parent, mat, x, y, z, sx, sy, sz = sx) {
  return mesh(parent, cylinderGeometry, mat, x, y, z, sx, sy, sz);
}

function beamBetween(parent, mat, from, to, radius, geometry = cylinderGeometry) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const direction = b.clone().sub(a);
  const center = a.addScaledVector(direction, 0.5);
  const piece = mesh(parent, geometry, mat, center.x, center.y, center.z, radius, direction.length(), radius);
  piece.quaternion.setFromUnitVectors(UP, direction.normalize());
  return piece;
}

function tube(parent, mat, points, radius, segments = 20, sides = 8) {
  const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)));
  return mesh(parent, new THREE.TubeGeometry(curve, segments, radius, sides, false), mat, 0, 0, 0, 1, 1, 1);
}

function batch(parent, geometry, mat, records, shadow = false) {
  if (!records.length) return;
  const instances = new THREE.InstancedMesh(geometry, mat, records.length);
  const transform = new THREE.Object3D();
  records.forEach(([x, y, z, sx, sy, sz, ry = 0, rz = 0, color], index) => {
    transform.position.set(x, y, z);
    transform.rotation.set(0, ry, rz);
    transform.scale.set(sx, sy, sz);
    transform.updateMatrix();
    instances.setMatrixAt(index, transform.matrix);
    if (color) instances.setColorAt(index, new THREE.Color(color));
  });
  instances.castShadow = shadow;
  instances.receiveShadow = shadow;
  parent.add(instances);
  return instances;
}

function roof(parent, mats, centerZ) {
  const halfWidth = 13.2;
  const halfDepth = 8.95;
  const height = (u, v) => 7.15 + 2.25 * Math.pow(1 - v, 1.42) + 0.58 * Math.pow(Math.abs(u), 6) * Math.pow(v, 3);
  const ridge = (u, v, sign) => [u * (halfWidth - (1 - v) * 0.95), height(u, v), centerZ + sign * v * halfDepth];
  const roofTiles = [];
  const roofFaces = [];
  for (const sign of [-1, 1]) {
    const vertices = [];
    const indices = [];
    for (let i = 0; i <= 52; i++) {
      const u = (i / 52) * 2 - 1;
      for (let j = 0; j <= 12; j++) {
        const [x, y, z] = ridge(u, j / 12, sign);
        vertices.push(x, y, z);
        if (i && j) {
          const end = i * 13 + j;
          indices.push(end - 14, end - 13, end, end - 14, end, end - 1);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const surface = mesh(parent, geo, mats.tiles, 0, 0, 0, 1, 1, 1);
    surface.castShadow = true;
    surface.receiveShadow = true;
    for (let i = 0; i <= 83; i++) {
      const u = (i / 83) * 2 - 1;
      const profile = Array.from({ length: 7 }, (_, j) => {
        const point = ridge(u, j / 6, sign);
        point[1] += 0.075;
        return point;
      });
      const geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(profile.map(point => new THREE.Vector3(...point))), 13, i % 3 === 0 ? 0.087 : 0.068, 5, false);
      roofTiles.push(geometry);
      const [x, y, z] = profile[6];
      roofFaces.push([x, y, z + sign * 0.014, 0.095, 0.034, 0.095]);
    }
    const eaveLine = Array.from({ length: 13 }, (_, j) => ridge((j / 12) * 2 - 1, 1, sign));
    tube(parent, mats.tilesDark, eaveLine.map(([x, y, z]) => [x, y - 0.11, z - sign * 0.08]), 0.19, 30);
    for (const u of [-1, 1]) {
      const edge = Array.from({ length: 9 }, (_, j) => ridge(u, j / 8, sign));
      tube(parent, mats.tilesDark, edge.map(([x, y, z]) => [x, y + 0.09, z]), 0.17, 20);
    }
  }
  mergeMesh(parent, roofTiles, mats.tilesStroke);
  const faces = batch(parent, cylinderGeometry, mats.tilesDark, roofFaces);
  if (faces) {
    const matrix = new THREE.Matrix4();
    const instance = new THREE.Object3D();
    for (let i = 0; i < faces.count; i++) {
      faces.getMatrixAt(i, matrix);
      matrix.decompose(instance.position, instance.quaternion, instance.scale);
      instance.rotation.x = Math.PI / 2;
      instance.updateMatrix();
      faces.setMatrixAt(i, instance.matrix);
    }
    faces.instanceMatrix.needsUpdate = true;
  }
  tube(parent, mats.tilesDark, [[-12.5, 9.63, centerZ], [-10.4, 9.51, centerZ], [0, 9.42, centerZ], [10.4, 9.51, centerZ], [12.5, 9.63, centerZ]], 0.23, 30);
  for (const side of [-1, 1]) {
    tube(parent, mats.tilesDark, [[side * 11.8, 9.57, centerZ], [side * 12.45, 9.73, centerZ], [side * 12.64, 10.08, centerZ]], 0.17, 10);
  }
}

function mergeMesh(parent, geometries, mat) {
  const vertices = [];
  const normals = [];
  const indices = [];
  let offset = 0;
  for (const geo of geometries) {
    vertices.push(...geo.attributes.position.array);
    normals.push(...geo.attributes.normal.array);
    for (const index of geo.index.array) indices.push(offset + index);
    offset += geo.attributes.position.count;
    geo.dispose();
  }
  const combined = new THREE.BufferGeometry();
  combined.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  combined.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  combined.setIndex(indices);
  return mesh(parent, combined, mat, 0, 0, 0, 1, 1, 1);
}

function createHall(scene, renderer) {
  const temple = new THREE.Group();
  scene.add(temple);
  const wood = woodTexture(renderer);
  const ornament = dancheongTexture(renderer);
  const mats = {
    red: material(RED), deepRed: material(0x633930), green: material(GREEN), jade: material(0x6d8460),
    ivory: material(0xdace99), dark: material(0x47372d), gold: material(GOLD),
    stone: material(0x7f8272), lowerStone: material(0x6d7266),
    tiles: material(0x354341, { side: THREE.DoubleSide }), tilesStroke: material(0x555d51), tilesDark: material(0x242d2b),
    wood: material(0xffffff, { map: wood, roughness: 0.9 }), pattern: material(0xe7dbac, { map: ornament, side: THREE.DoubleSide }),
    ceiling: material(0x403b30), panel: material(0x79533d)
  };
  const walnutFloor = material(0x8c7669, { map: wood, roughness: 0.94 });
  const walnut = material(0x553e31);
  const ceiling = material(0x393029);
  const plaster = material(0xc2b9a5);
  const centerZ = -4.3;
  box(temple, mats.lowerStone, 0, 0.13, centerZ, 24.2, 0.36, 17.45).receiveShadow = true;
  box(temple, mats.stone, 0, 0.28, centerZ, 23.8, 0.16, 17.15).receiveShadow = true;
  box(temple, walnutFloor, 0, 0.38, centerZ, 23.6, 0.13, 16.93).receiveShadow = true;
  box(temple, mats.stone, 0, 0.11, 4.61, 24.0, 0.24, 0.6).receiveShadow = true;
  box(temple, mats.lowerStone, 0, 0.04, 5.01, 24.2, 0.12, 0.32).receiveShadow = true;
  box(temple, mats.deepRed, 0, 0.29, 4.18, 23.6, 0.16, 0.13);
  const cols = [-11.1, -7.35, -3.66, 3.66, 7.35, 11.1];
  const columnLocations = [
    ...cols.map(x => [x, 3.8]), ...cols.map(x => [x, -11.19]),
    ...[-7.45, -3.72, 0.02].flatMap(z => [[-11.1, z], [11.1, z]])
  ];
  const columnGeometry = new THREE.CylinderGeometry(0.86, 1, 1, 20);
  const columnTransforms = columnLocations.map(([x, z]) => [x, 3.13, z, 0.29, 5.25, 0.29]);
  batch(temple, columnGeometry, mats.red, columnTransforms.filter(row => row[2] === 3.8), true);
  batch(temple, columnGeometry, walnut, columnTransforms.filter(row => row[2] !== 3.8), true);
  const brackets = [];
  const cores = [];
  for (const [x, z] of columnLocations) {
    cylinder(temple, mats.stone, x, 0.53, z, 0.40, 0.2);
    cylinder(temple, mats.deepRed, x, 0.66, z, 0.30, 0.14);
    cylinder(temple, mats.jade, x, 5.41, z, 0.27, 0.27);
    for (const sign of [-1, 1]) {
      for (let course = 0; course < 3; course++) {
        const spread = 0.26 + course * 0.15;
        const y = 5.68 + course * 0.22;
        brackets.push([x + sign * spread, y, z, 0.60, 0.15, 0.48]);
        brackets.push([x, y, z + sign * spread, 0.47, 0.16, 0.59]);
        cores.push([x + sign * spread, y, z, 0.26, 0.19, 0.55]);
        cores.push([x, y, z + sign * spread, 0.55, 0.19, 0.25]);
      }
    }
  }
  batch(temple, boxGeometry, mats.green, brackets);
  batch(temple, boxGeometry, mats.jade, cores);
  for (const z of [3.8, -11.19]) {
    box(temple, mats.deepRed, 0, 5.99, z, 23.15, 0.58, 0.51);
    box(temple, mats.green, 0, 6.45, z, 24.50, 0.52, 0.48);
    for (let x = -10.8; x <= 11; x += 1.8) {
      box(temple, mats.pattern, x, 6.42, z + 0.254, 1.77, 0.35, 0.025);
      box(temple, mats.pattern, x, 6.42, z - 0.254, 1.77, 0.35, 0.025);
    }
    box(temple, mats.red, 0, 6.78, z, 25.2, 0.13, 0.61);
  }
  for (const x of [-11.1, 11.1]) {
    box(temple, mats.red, x, 5.99, -3.7, 0.51, 0.58, 15.0);
    box(temple, mats.green, x, 6.43, -3.7, 0.49, 0.54, 16.1);
    for (let z = -10.5; z <= 3.9; z += 1.8) {
      const panel = box(temple, mats.pattern, x, 6.43, z, 1.76, 0.35, 0.53);
      panel.rotation.y = Math.PI / 2;
    }
    box(temple, plaster, x, 4.56, -3.72, 0.15, 2.34, 14.85).receiveShadow = true;
    box(temple, walnut, x, 3.35, -3.72, 0.23, 0.16, 14.95);
    box(temple, walnut, x, 0.56, -3.72, 0.22, 0.14, 14.95);
  }
  box(temple, ceiling, 0, 6.97, -3.8, 24.1, 0.16, 16.55);
  const rafters = [];
  const tips = [];
  for (let x = -12.5; x <= 12.5; x += 0.31) {
    rafters.push([x, 6.87, -4.1, 0.135, 0.15, 17.7]);
    tips.push([x, 6.88, 4.77, 0.115, 0.09, 0.1], [x, 6.88, -13.0, 0.115, 0.09, 0.1]);
  }
  batch(temple, boxGeometry, walnut, rafters);
  batch(temple, boxGeometry, mats.ivory, tips);
  roof(temple, mats, centerZ);
  for (const z of [-9.8, -5.6, -1.45, 2.55]) {
    box(temple, walnut, 0, 6.73, z, 22.6, 0.22, 0.24);
    box(temple, ceiling, 0, 6.56, z, 22.55, 0.15, 0.55);
  }
  for (const x of [-10.25, -8.35, -6.4, -4.5, 4.5, 6.4, 8.35, 10.25]) {
    lattice(temple, mats, x, -11.17);
  }
  box(temple, mats.dark, 0, 5.97, 4.19, 3.58, 1.06, .17);
  box(temple, templeSign(renderer, '청연당'), 0, 5.97, 4.29, 3.45, .96, .036);
  const mural = hallFacade(temple, mats, renderer);
  return { temple, mats, mural };
}

function hallFacade(temple, mats, renderer) {
  const timber = material(0x604431);
  const base = material(0x44463f);
  const paper = material(0xffffff, { map: hallPaper(renderer), roughness: 0.95 });
  const shade = material(0x8c7150);
  const backingMap = altarMural(renderer);
  const backing = material(0xffffff, { map: backingMap, emissive: 0x76543a, emissiveIntensity: 0.32, emissiveMap: backingMap });
  const panes = [];
  const panels = [];
  const bars = [];
  const borders = [];
  for (const side of [-1, 1]) {
    const center = side * 7.40;
    box(temple, timber, center, 3.07, 3.83, 7.12, 5.25, 0.24).castShadow = true;
    box(temple, base, center, 0.38, 4.11, 7.31, 0.31, 0.23).receiveShadow = true;
    box(temple, mats.deepRed, center, 0.61, 4.02, 7.13, 0.23, 0.22);
    box(temple, mats.green, center, 5.57, 4.01, 7.11, 0.18, 0.22);
    box(temple, mats.pattern, center, 5.35, 3.988, 7.06, 0.22, 0.068);
    for (const dx of [-2.65, -0.885, 0.885, 2.65]) {
      const x = center + dx;
      for (const z of [3.69, 3.972]) {
        panes.push([x, 3.30, z, 1.53, 3.26, 0.026]);
        panels.push([x, 1.14, z, 1.53, 0.82, 0.041]);
        bars.push([x, 1.61, z, 1.76, 0.11, 0.085], [x, 4.99, z, 1.76, 0.11, 0.085]);
        for (const offset of [-0.82, 0.82]) borders.push([x + offset, 2.86, z, 0.122, 4.47, 0.09]);
      }
    }
  }
  batch(temple, boxGeometry, paper, panes);
  batch(temple, boxGeometry, shade, panels);
  batch(temple, boxGeometry, mats.deepRed, bars);
  batch(temple, boxGeometry, timber, borders);
  box(temple, mats.dark, 0, 3.48, -10.73, 14.62, 6.19, 0.18);
  box(temple, backing, 0, 3.48, -10.626, 14.4, 6.0, 0.035);
  return backing;
}

function lattice(parent, mats, x, z) {
  box(parent, mats.deepRed, x, 2.49, z, 1.8, 4.0, 0.16);
  box(parent, mats.panel, x, 2.52, z + 0.088, 1.60, 3.76, 0.025);
  box(parent, mats.ivory, x, 3.2, z + 0.105, 1.48, 2.15, 0.02);
  for (let i = -3; i <= 3; i++) box(parent, mats.green, x + i * 0.214, 3.2, z + 0.138, 0.041, 2.19, 0.041);
  for (let i = -5; i <= 5; i++) box(parent, mats.green, x, 3.2 + i * 0.188, z + 0.138, 1.52, 0.036, 0.039);
  box(parent, mats.gold, x, 2.05, z + 0.16, 1.55, 0.056, 0.036);
  box(parent, mats.deepRed, x, 1.42, z + 0.14, 1.38, 0.84, 0.06);
}

function cushionGeometry() {
  const geometry = new THREE.BoxGeometry(1, 1, 1, 8, 4, 8);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const y = positions.getY(i);
    const z = positions.getZ(i);
    const corner = Math.pow(Math.abs(x) * 2, 5) * Math.pow(Math.abs(z) * 2, 5);
    const pillow = 0.78 + 0.27 * (1 - Math.pow(Math.max(Math.abs(x), Math.abs(z)) * 2, 2));
    positions.setXYZ(i, x * (1 - corner * 0.13), y * pillow, z * (1 - corner * 0.13));
  }
  geometry.computeVertexNormals();
  return geometry;
}

const HALL_ENTRANCE = { x: 0, z: 4.98 };
const INCENSE_STAND_Z = -4.8;
const INCENSE_BOWL = { x: 0.23, y: 0.715, z: INCENSE_STAND_Z + 0.2065 };
const INCENSE_DISPLAY_LIMIT = Math.ceil(INCENSE_BURN_DURATION / INCENSE_SEQUENCE_DURATION);
const OFFERTORY = { x: 2.65, z: -6.88 };
const CAFE_ORIGIN = { x: 14.55, z: 13.86, yaw: -0.26 };
const CAFE_DECK_HEIGHT = 0.30;
const CAFE_PICKUP = { x: 14.03, z: 15.82, angle: Math.PI - 0.26 };
const CAFE_BENCHES = [
  { x: 11.49, z: 16.81, angle: 0.23 },
  { x: 16.98, z: 16.58, angle: -0.26 }
];
const WORK_BLOCK = { x: WORK_DROP.x, z: -32.1 };

function cafeSightlineX(x, z) {
  const offsetX = x - CAFE_PICKUP.x;
  const offsetZ = z - CAFE_PICKUP.z;
  return offsetX > -4 && offsetX < 4.6 && offsetZ > -1.8 && offsetZ < 15 ? x + 9.1 : x;
}

function constructionTreeX(x, z) {
  if (z > -14 || z < -39 || x < -12.2 || x > 7.4) return x;
  return x < WORK_BLOCK.x ? x - 11.5 : x + 12.3;
}

function inRitualYard(x, z) {
  return Math.hypot(x - PAGODA.x, z - PAGODA.z) < PAGODA.radius + PAGODA.width / 2 + 0.48 ||
    withinRect(x, z, BELL_PAVILION.x - 5.35, PAGODA.x - 4.6, BELL_PAVILION.z - 4.55, BELL_APPROACH.z + 9.3);
}

function onPagodaPaving(x, z) {
  return Math.abs(Math.hypot(x - PAGODA.x, z - PAGODA.z) - PAGODA.radius) < PAGODA.width / 2 + 0.15;
}

function inCafeApron(x, z) {
  return Math.hypot(x - CAFE_PICKUP.x, z - CAFE_PICKUP.z) < 4.25 || CAFE_BENCHES.some(bench => Math.hypot(x - bench.x, z - bench.z) < 2.3);
}

function cafeDeckHeight(x, z) {
  const dx = x - CAFE_ORIGIN.x;
  const dz = z - CAFE_ORIGIN.z;
  const across = dx * Math.cos(CAFE_ORIGIN.yaw) - dz * Math.sin(CAFE_ORIGIN.yaw);
  const depth = dx * Math.sin(CAFE_ORIGIN.yaw) + dz * Math.cos(CAFE_ORIGIN.yaw);
  if (Math.abs(across) < 2.28 && depth > -1.81 && depth < 2.85) return CAFE_DECK_HEIGHT;
  if (Math.abs(across) < 2.27 && depth >= 2.85 && depth < 3.16) return 0.15;
  return 0;
}

const GATE_X = 2.8;
const GATE_Z = 22.0;
const GATE_POST_SPAN = 2.6;
const ENTRY = { x: 2.35, z: 17.65 };
const GUIDE = Object.freeze({
  id: 'guide', name: '도담 동자승', x: .22, z: 11.55, reach: 2.75, labelHeight: 2.14,
  approach: Object.freeze({ x: 1.75, z: 12.95 }),
});
const EXTERIOR_BOUNDS = { minX: -63.8, maxX: 66.2, minZ: -82.95, maxZ: 37.05 };
const HALL_BOUNDS = { minX: -10.4, maxX: 10.4, minZ: -6.07, maxZ: 9.4 };
const DESTINATIONS = {
  entrance: ENTRY,
  hall: { x: 1.65, z: 2.85 },
  cafe: { x: CAFE_PICKUP.x, z: CAFE_PICKUP.z },
  trail: { x: -15 + VILLAGE_LAYOUT_OFFSET.x, z: -52 + VILLAGE_LAYOUT_OFFSET.z },
  pond: POND_DESTINATION,
  river: RIVER_APPROACH,
  bamboo: { x: -18.7, z: -8.3 },
  persimmon: { x: 17.35, z: -1.3 },
  bell: { x: BELL_APPROACH.x, z: BELL_APPROACH.z },
  pagoda: { x: PAGODA_APPROACH.x, z: PAGODA_APPROACH.z },
  works: { x: WORK_DROP.x, z: WORK_DROP.z },
};

const FIXED_POSTS = [
  ...[-11.1, -7.35, -3.66, 3.66, 7.35, 11.1].flatMap(x => [[x, 3.8], [x, -11.19]]),
  ...[-7.45, -3.72, 0.02].flatMap(z => [[-11.1, z], [11.1, z]]),
  [GATE_X - GATE_POST_SPAN, GATE_Z], [GATE_X + GATE_POST_SPAN, GATE_Z],
  ...[-2.13, 2.13].flatMap(x => [-1.69, 1.69].map(z => [BELL_PAVILION.x + x, BELL_PAVILION.z + z])),
  [9.1, -1.6], [9, 3.4], [15.2, -1.7], [15.2, 3.5]
];

function withinEllipse(x, z, cx, cz, width, depth) {
  return Math.pow((x - cx) / width, 2) + Math.pow((z - cz) / depth, 2) < 1;
}

function withinRect(x, z, minX, maxX, minZ, maxZ) {
  return x > minX && x < maxX && z > minZ && z < maxZ;
}

function isWalkable(x, z, bounds) {
  if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) return false;
  if (withinRect(x, z, PAGODA.x - 2.47, PAGODA.x + 2.47, PAGODA.z - 2.47, PAGODA.z + 2.47)) return false;
  if (withinEllipse(x, z, BELL_PAVILION.x - 0.46, BELL_PAVILION.z - 0.12, 0.91, 0.91)) return false;
  if (withinRect(x, z, -4.19, 4.19, -10.08, -6.95)) return false;
  if (withinRect(x, z, -1.27, 1.27, INCENSE_STAND_Z - 0.41, INCENSE_STAND_Z + 0.40)) return false;
  if (withinRect(Math.abs(x), z, 3.67, 11.10, 3.48, 4.19)) return false;
  if (withinRect(Math.abs(x), z, 3.51, 11.37, -11.49, -10.85)) return false;
  if (withinRect(x, z, 12.38, 16.58, 13.87, 15.16)) return false;
  if (withinRect(x, z, 11.11, 13.06, -0.16, 1.69)) return false;
  if (withinRect(x, z, WORK_BLOCK.x - 7.43, WORK_BLOCK.x + 7.43, -27.74, -27.02)) return false;
  if (withinRect(x, z, WORK_BLOCK.x - 4.85, WORK_BLOCK.x + 4.85, -35.0, -28.85)) return false;
  if (!pondAllowsWalking(x, z) || isRiverBlocked(x, z)) return false;
  return !FIXED_POSTS.some(([px, pz]) => Math.pow(px - x, 2) + Math.pow(pz - z, 2) < 0.52 * 0.52);
}

function clearWalkLine(from, to, bounds) {
  const count = Math.ceil(Math.hypot(from.x - to.x, from.z - to.z) / 0.19);
  for (let i = 1; i <= count; i++) {
    const t = i / count;
    if (!isWalkable(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t, bounds)) return false;
  }
  return true;
}

function chooseRouteTarget(from, destination, bounds) {
  const goal = { x: clamp(destination.x, bounds.minX, bounds.maxX), z: clamp(destination.z, bounds.minZ, bounds.maxZ) };
  if (isWalkable(goal.x, goal.z, bounds)) return goal;
  const heading = Math.atan2(from.z - goal.z, from.x - goal.x);
  for (const radius of [0.23, 0.47, 0.7, 0.98, 1.38, 1.85, 2.4, 3.0, 4.0, 5.1]) {
    for (let i = 0; i < 16; i++) {
      const angle = heading + i * TAU / 16;
      const x = goal.x + Math.cos(angle) * radius;
      const z = goal.z + Math.sin(angle) * radius;
      if (isWalkable(x, z, bounds)) return { x, z };
    }
  }
  return null;
}

function plotRoute(from, destination, bounds) {
  const goal = chooseRouteTarget(from, destination, bounds);
  if (!goal) return [];
  if (clearWalkLine(from, goal, bounds)) return [goal];
  const cell = 0.52;
  const columns = Math.floor((bounds.maxX - bounds.minX) / cell) + 1;
  const rows = Math.floor((bounds.maxZ - bounds.minZ) / cell) + 1;
  const count = columns * rows;
  const weights = new Float32Array(count).fill(Infinity);
  const estimate = new Float32Array(count);
  const parent = new Int32Array(count).fill(-1);
  const state = new Uint8Array(count);
  const frontier = [];
  const offset = (column, row) => row * columns + column;
  const point = index => ({ x: bounds.minX + (index % columns) * cell, z: bounds.minZ + Math.floor(index / columns) * cell });
  const validCell = (column, row) => column >= 0 && column < columns && row >= 0 && row < rows;
  const anchors = p => {
    const cx = Math.round((p.x - bounds.minX) / cell);
    const cz = Math.round((p.z - bounds.minZ) / cell);
    const nearby = [];
    for (let dx = -3; dx <= 3; dx++) {
      for (let dz = -3; dz <= 3; dz++) {
        if (!validCell(cx + dx, cz + dz)) continue;
        const i = offset(cx + dx, cz + dz);
        const candidate = point(i);
        if (isWalkable(candidate.x, candidate.z, bounds) && clearWalkLine(candidate, p, bounds)) {
          nearby.push([i, Math.hypot(candidate.x - p.x, candidate.z - p.z)]);
        }
      }
    }
    return nearby.sort((a, b) => a[1] - b[1]).slice(0, 4);
  };
  const start = anchors(from);
  const end = new Set(anchors(goal).map(([index]) => index));
  if (!start.length || !end.size) return [];
  for (const [index, cost] of start) {
    const p = point(index);
    weights[index] = cost;
    estimate[index] = cost + Math.hypot(goal.x - p.x, goal.z - p.z);
    state[index] = 1;
    frontier.push(index);
  }

  let found = -1;
  while (frontier.length) {
    let best = 0;
    for (let i = 1; i < frontier.length; i++) {
      if (estimate[frontier[i]] < estimate[frontier[best]]) best = i;
    }
    const current = frontier[best];
    const last = frontier.pop();
    if (best < frontier.length) frontier[best] = last;
    if (end.has(current)) { found = current; break; }
    state[current] = 2;
    const cx = current % columns;
    const cz = Math.floor(current / columns);
    const here = point(current);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if ((!dx && !dz) || !validCell(cx + dx, cz + dz)) continue;
        const index = offset(cx + dx, cz + dz);
        const cost = weights[current] + (dx && dz ? Math.SQRT2 : 1) * cell;
        if (state[index] === 2 || weights[index] <= cost) continue;
        const next = point(index);
        if (!isWalkable(next.x, next.z, bounds) || !clearWalkLine(here, next, bounds)) continue;
        weights[index] = cost;
        estimate[index] = cost + Math.hypot(goal.x - next.x, goal.z - next.z);
        parent[index] = current;
        if (!state[index]) { state[index] = 1; frontier.push(index); }
      }
    }
  }
  if (found < 0) return [];
  const chain = [];
  for (let next = found; next !== -1; next = parent[next]) chain.push(point(next));
  chain.reverse().push(goal);
  const route = [];
  let position = from;
  for (let i = 0; i < chain.length; i++) {
    let farthest = i;
    while (farthest + 1 < chain.length && clearWalkLine(position, chain[farthest + 1], bounds)) farthest++;
    position = chain[farthest];
    route.push(position);
    i = farthest;
  }
  return route;
}

function plotOutdoorRoute(from, destination, bounds) {
  const goal = chooseRouteTarget(from, destination, bounds);
  if (!goal) return [];
  if (clearWalkLine(from, goal, bounds)) return [goal];
  const crossings = riverCrossingWaypoints(from, goal);
  if (!crossings.length) return plotRoute(from, goal, bounds);
  const waypoints = [];
  let start = from;
  for (const point of [...crossings, goal]) {
    const leg = plotRoute(start, point, bounds);
    if (!leg.length) return plotRoute(from, goal, bounds);
    waypoints.push(...leg);
    start = leg.at(-1);
  }
  return waypoints;
}

function createCushions(temple) {
  const random = randomGenerator(554);
  const cushions = [];
  const seams = [];
  const colors = [0x87877b, 0x7b7b6f, 0x828377, 0x74776c, 0x898b7f, 0x797d72];
  for (const { x, z } of CUSHIONS) {
    const tilt = (random() - 0.5) * 0.025;
    cushions.push([x, 0.535, z, 1.28, 0.19, 0.99, tilt, 0, colors[Math.floor(random() * colors.length)]]);
    seams.push([x, 0.495, z, 1.29, 0.035, 1.0, tilt]);
  }
  batch(temple, cushionGeometry(), material(0xffffff), cushions, true);
  batch(temple, cushionGeometry(), material(0x585b50), seams);
}

function createAltar(temple, mats) {
  const plinth = new THREE.Group();
  plinth.position.set(0, 0.44, -8.55);
  temple.add(plinth);
  box(plinth, mats.deepRed, 0, 0.32, 0, 7.65, 0.64, 2.7);
  box(plinth, mats.dark, 0, 0.12, 0.02, 7.89, 0.24, 2.74);
  box(plinth, mats.ivory, 0, 0.65, 0.01, 7.78, 0.11, 2.8);
  box(plinth, mats.red, 0, 0.7, 0.02, 7.81, 0.10, 2.8);
  for (let x = -3.33; x < 3.6; x += 0.74) {
    box(plinth, mats.pattern, x, 0.40, 1.37, 0.62, 0.28, 0.05);
    box(plinth, mats.gold, x, 0.25, 1.38, 0.62, 0.032, 0.05);
  }

  const gold = material(0xdb9b40, { metalness: 0.54, roughness: 0.43 });
  const bright = material(0xf2bd61, { metalness: 0.49, roughness: 0.48 });
  const dark = material(0x9c692e, { metalness: 0.46 });
  const hair = material(0x594d38, { metalness: 0.55 });
  const ink = material(0x64401f);
  const lotus = material(0x856439, { metalness: 0.48 });
  const statue = new THREE.Group();
  plinth.add(statue);
  cylinder(statue, dark, 0, 0.9, 0, 1.65, 0.31, 0.99);
  cylinder(statue, lotus, 0, 1.07, 0, 1.51, 0.23, 0.96);
  const petals = [];
  for (let i = 0; i < 24; i++) {
    const angle = i * TAU / 24;
    petals.push([Math.cos(angle) * 1.40, 1.12, Math.sin(angle) * 0.88, 0.23, 0.22, 0.14, -angle]);
  }
  batch(statue, roundGeometry, bright, petals);
  const leftKnee = sphere(statue, gold, -0.64, 1.43, 0.18, 0.91, 0.27, 0.65);
  leftKnee.rotation.y = 0.22;
  const rightKnee = sphere(statue, gold, 0.66, 1.43, 0.18, 0.89, 0.27, 0.65);
  rightKnee.rotation.y = -0.23;
  sphere(statue, bright, -0.32, 1.43, 0.66, 0.43, 0.115, 0.23);
  sphere(statue, gold, 0.31, 1.43, 0.65, 0.44, 0.12, 0.23);
  sphere(statue, gold, 0, 2.12, 0, 0.78, 0.83, 0.47);
  sphere(statue, bright, -0.09, 2.31, 0.11, 0.60, 0.58, 0.38);
  sphere(statue, gold, 0, 2.83, 0.05, 0.22, 0.24, 0.24);
  sphere(statue, gold, 0, 3.18, 0.07, 0.39, 0.45, 0.36);
  sphere(statue, bright, 0, 3.16, 0.24, 0.33, 0.34, 0.25);
  sphere(statue, hair, 0, 3.48, 0.01, 0.395, 0.24, 0.36);
  sphere(statue, hair, 0, 3.68, -0.04, 0.16, 0.16, 0.17);
  const curls = [];
  for (let ring = 0; ring < 7; ring++) {
    const y = 3.43 + ring * 0.041;
    const radius = 0.378 * Math.sqrt(1 - Math.pow(ring / 8, 2));
    for (let i = 0; i < 20 - ring; i++) {
      const angle = TAU * i / (20 - ring) + ring * 0.37;
      curls.push([Math.cos(angle) * radius, y, Math.sin(angle) * radius * 0.91, 0.051, 0.049, 0.050]);
    }
  }
  batch(statue, lowSphere, hair, curls);
  for (const sign of [-1, 1]) {
    const ear = sphere(statue, gold, sign * 0.348, 3.08, 0.074, 0.086, 0.19, 0.075);
    ear.rotation.z = sign * 0.18;
    tube(statue, ink, [[sign * 0.046, 3.203, 0.458], [sign * 0.124, 3.179, 0.464], [sign * 0.223, 3.197, 0.421]], 0.011, 8);
    tube(statue, dark, [[sign * 0.067, 3.242, 0.465], [sign * 0.137, 3.263, 0.459], [sign * 0.231, 3.241, 0.424]], 0.012, 8);
  }
  sphere(statue, bright, 0, 3.135, 0.466, 0.057, 0.069, 0.052);
  tube(statue, ink, [[-0.076, 3.048, 0.449], [0, 3.036, 0.464], [0.076, 3.048, 0.449]], 0.009, 8);
  sphere(statue, dark, 0, 3.295, 0.457, 0.025, 0.025, 0.012);
  tube(statue, gold, [[-0.55, 2.65, 0.04], [-0.71, 2.27, 0.19], [-0.58, 1.88, 0.46], [-0.38, 1.68, 0.61]], 0.165);
  tube(statue, gold, [[0.56, 2.65, 0.03], [0.76, 2.24, 0.04], [0.80, 2.08, 0.33], [0.72, 2.39, 0.47]], 0.161);
  sphere(statue, bright, -0.27, 1.67, 0.65, 0.25, 0.10, 0.14);
  sphere(statue, bright, 0.74, 2.56, 0.46, 0.13, 0.26, 0.089);
  for (let i = 0; i < 4; i++) {
    sphere(statue, bright, 0.655 + i * 0.051, 2.72 + (i === 2 ? 0.031 : 0), 0.479, 0.031, 0.13, 0.036);
  }
  for (let i = 0; i < 4; i++) {
    const offset = i * 0.10;
    tube(statue, dark, [[-0.48 - offset * 0.2, 2.69 - offset, 0.28], [-0.21, 2.50 - offset, 0.499], [0.32 + offset * 0.4, 2.19 - offset, 0.415], [0.54, 1.87 - offset * 0.58, 0.40]], 0.019, 16);
  }
  const halo = mesh(statue, new THREE.TorusGeometry(1.33, 0.064, 9, 80), bright, 0, 2.94, -0.43, 1, 1.19, 1);
  halo.material = material(0xe2ac53, { metalness: 0.38, roughness: 0.56, emissive: 0x654516, emissiveIntensity: 0.2 });
  mesh(statue, new THREE.TorusGeometry(1.42, 0.025, 6, 80), gold, 0, 2.94, -0.42, 1, 1.19, 1);

  const companions = [-1, 1].map(side => altarCompanion(plinth, side, gold, bright, dark));
  for (const x of [-3.14, -1.95, 1.95, 3.14]) {
    const height = Math.abs(x) > 3 ? 0.61 : 0.48;
    cylinder(plinth, gold, x, 0.78, 0.99, 0.10, 0.08);
    cylinder(plinth, mats.ivory, x, 0.79 + height / 2, 0.99, 0.038, height);
    sphere(plinth, material(0xffc06d, { emissive: 0xff9c39, emissiveIntensity: 0.7 }), x, 0.82 + height, 0.99, 0.039, 0.092, 0.033);
  }
  for (const side of [-1, 1]) {
    const group = new THREE.Group();
    group.position.set(side * 4.45, 0, 0.35);
    plinth.add(group);
    box(group, mats.dark, 0, 0.19, 0, 0.93, 0.38, 0.87);
    sphere(group, material(0x644b37, { metalness: 0.17 }), 0, 0.62, 0, 0.31, 0.27, 0.27);
    cylinder(group, mats.gold, 0, 0.82, 0, 0.15, 0.11);
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.132;
      const y = 1.38 + Math.sin(i * 2) * 0.15;
      const z = Math.sin(i * 4) * 0.20;
      beamBetween(group, mats.green, [0, 0.82, 0], [x, y, z], 0.025);
      for (let j = 0; j < 7; j++) {
        const angle = j * TAU / 7;
        sphere(group, material(i % 2 ? 0xd99083 : 0xe4ac85), x + Math.cos(angle) * 0.07, y, z + Math.sin(angle) * 0.07, 0.072, 0.052, 0.070);
      }
      sphere(group, mats.gold, x, y + 0.035, z, 0.061, 0.052, 0.061);
    }
  }
  return { plinth, statue, companions };
}

function incensePalette() {
  return {
    bamboo: material(0xa58059), coating: material(0x5f5141), ash: material(0xa5a198),
    ember: material(0xef8a44, { emissive: 0xe36427, emissiveIntensity: 1.85 }),
  };
}

function incenseStick(parent, mats) {
  const stick = new THREE.Group();
  parent.add(stick);
  cylinder(stick, mats.bamboo, 0, 0.066, 0, 0.0048, 0.132);
  cylinder(stick, mats.coating, 0, 0.223, 0, 0.0052, 0.188);
  cylinder(stick, mats.ash, 0, 0.322, 0, 0.0050, 0.014);
  sphere(stick, mats.ember, 0, 0.33, 0, 0.0055, 0.0055, 0.0055);
  return stick;
}

function incenseSmoke(parent, seed, strength = 1) {
  const particles = new THREE.BufferGeometry();
  const positions = [];
  for (let i = 0; i < 14; i++) positions.push((i * 7 + seed) % 17 / 17, i / 14, (i * 11 + seed * 3) % 19 / 19);
  particles.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const smoke = new THREE.Points(particles, new THREE.ShaderMaterial({
    uniforms: { clock: { value: 0 }, strength: { value: strength } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float clock;
      varying float fade;
      void main() {
        float progress = fract(clock * 0.27 + position.y);
        float curl = 9.0 * progress + 1.5 * clock + position.x * 4.0;
        float spread = 0.009 + 0.100 * progress * progress;
        vec3 trail = vec3(sin(curl) * spread, progress * 0.58, cos(curl + position.z) * 0.68 * spread);
        vec4 view = modelViewMatrix * vec4(trail, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp((2.3 + 16.0 * progress) * 6.0 / -view.z, 1.0, 22.0);
        fade = smoothstep(0.0, 0.12, progress) * (1.0 - smoothstep(0.45, 1.0, progress));
      }
    `,
    fragmentShader: `
      uniform float strength;
      varying float fade;
      void main() {
        float edge = max(0.0, 1.0 - length(gl_PointCoord - vec2(0.5)) * 2.0);
        gl_FragColor = vec4(0.82, 0.81, 0.77, edge * edge * fade * strength * 0.28);
      }
    `,
  }));
  smoke.position.y = 0.336;
  smoke.frustumCulled = false;
  parent.add(smoke);
  return smoke;
}

function incenseStation(temple, renderer) {
  const walnut = material(0x4b3426);
  const edge = material(0x6c533a);
  const support = material(0x6a695b);
  const bronze = material(0x65513a, { metalness: 0.48, roughness: 0.57 });
  const brass = material(0x92805a, { metalness: 0.32, roughness: 0.69 });
  const ash = material(0xa39d89, { roughness: 1 });
  box(temple, walnut, 0, 0.553, INCENSE_STAND_Z, 2.45, 0.054, 0.72).receiveShadow = true;
  box(temple, edge, 0, 0.574, INCENSE_STAND_Z, 2.45, 0.016, 0.729);
  box(temple, support, 0, 0.482, INCENSE_STAND_Z, 2.14, 0.080, 0.28);
  for (const x of [-1.03, 1.03]) box(temple, walnut, x, 0.486, INCENSE_STAND_Z, 0.12, 0.083, 0.56);
  const bowlProfile = [[0.026, 0], [0.072, 0], [0.074, 0.013], [0.112, 0.031], [0.140, 0.081], [0.147, 0.126], [0.152, 0.134], [0.147, 0.144], [0.134, 0.144], [0.129, 0.118], [0.115, 0.103]];
  const urnGeometry = new THREE.LatheGeometry(bowlProfile.map(([x, y]) => new THREE.Vector2(x, y)), 36);
  const urn = mesh(temple, urnGeometry, bronze, INCENSE_BOWL.x, 0.58, INCENSE_BOWL.z, 1, 1, 1);
  urn.castShadow = true;
  urn.receiveShadow = true;
  const rim = mesh(temple, new THREE.TorusGeometry(0.145, 0.009, 8, 40), brass, INCENSE_BOWL.x, 0.718, INCENSE_BOWL.z, 1, 1, 1);
  rim.rotation.x = Math.PI / 2;
  cylinder(temple, ash, INCENSE_BOWL.x, INCENSE_BOWL.y, INCENSE_BOWL.z, 0.130, 0.007);
  const grains = [];
  const random = randomGenerator(629);
  for (let i = 0; i < 86; i++) {
    const angle = random() * TAU;
    const d = Math.sqrt(random()) * 0.125;
    grains.push([INCENSE_BOWL.x + Math.cos(angle) * d, INCENSE_BOWL.y + 0.004, INCENSE_BOWL.z + Math.sin(angle) * d, 0.0025, 0.0018, 0.0028, 0, 0, [0x6e6657, 0xb5ab96, 0x8c8372][i % 3]]);
  }
  batch(temple, lowSphere, material(0xffffff), grains);
  for (const [x, z, height] of [[-0.056, -0.027, 0.073], [0.047, 0.031, 0.105], [0.033, -0.065, 0.055]]) {
    cylinder(temple, bronze, INCENSE_BOWL.x + x, INCENSE_BOWL.y + height / 2, INCENSE_BOWL.z + z, 0.0042, height);
  }
  box(temple, walnut, -0.53, 0.606, INCENSE_STAND_Z - 0.075, 0.59, 0.045, 0.27);
  box(temple, brass, -0.53, 0.63, INCENSE_STAND_Z - 0.075, 0.417, 0.009, 0.175);
  const offered = [];
  const palette = incensePalette();
  for (let i = 0; i < INCENSE_DISPLAY_LIMIT; i++) {
    const angle = i * 2.399963;
    const radius = 0.076 * Math.sqrt((i + 0.6) / INCENSE_DISPLAY_LIMIT);
    const stick = incenseStick(temple, palette);
    stick.position.set(INCENSE_BOWL.x + Math.cos(angle) * radius, INCENSE_BOWL.y - 0.01, INCENSE_BOWL.z + Math.sin(angle) * radius);
    stick.rotation.z = 0.024 * Math.sin(angle);
    stick.visible = false;
    const smoke = incenseSmoke(stick, i, 0.60);
    offered.push({ stick, smoke });
  }

  const { x, z } = OFFERTORY;
  box(temple, support, x, 0.468, z, 0.78, 0.071, 0.68);
  box(temple, walnut, x, 0.738, z, 0.66, 0.51, 0.57).castShadow = true;
  box(temple, edge, x, 0.999, z, 0.72, 0.052, 0.61);
  box(temple, bronze, x, 1.028, z, 0.28, 0.009, 0.075);
  box(temple, material(0x221a15), x, 1.034, z, 0.228, 0.005, 0.040);
  for (const dx of [-0.278, 0.278]) box(temple, bronze, x + dx, 0.72, z + 0.293, 0.03, 0.42, 0.024);
  const inscription = texture(renderer, 256, 112, (ctx, width, height) => {
    ctx.fillStyle = '#493529';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#9b8054';
    ctx.strokeRect(10, 9, width - 20, height - 18);
    ctx.fillStyle = '#c1a474';
    ctx.font = '700 48px "Malgun Gothic", "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('복전함', width / 2, height / 2);
  });
  box(temple, material(0xffffff, { map: inscription }), x, 0.78, z + 0.299, 0.405, 0.205, 0.012);
  return offered;
}

function altarCompanion(plinth, side, gold, bright, dark) {
  const base = new THREE.Group();
  base.position.set(side * 2.45, 0.75, -0.21);
  base.rotation.y = -side * 0.15;
  plinth.add(base);
  cylinder(base, dark, 0, 0.105, 0, 0.62, 0.21, 0.53);
  cylinder(base, gold, 0, 0.225, 0, 0.54, 0.09, 0.46);
  const petals = [];
  for (let i = 0; i < 12; i++) {
    const angle = i * TAU / 12;
    petals.push([Math.cos(angle) * 0.50, 0.205, Math.sin(angle) * 0.42, 0.13, 0.115, 0.065, -angle]);
  }
  batch(base, roundGeometry, bright, petals);

  const figure = new THREE.Group();
  figure.position.y = 0.27;
  base.add(figure);
  const fallback = new THREE.Group();
  figure.add(fallback);
  mesh(fallback, new THREE.CylinderGeometry(0.286, 0.43, 1.17, 20), gold, 0, 0.66, 0, 1, 1, 0.68);
  sphere(fallback, gold, 0, 1.32, 0.01, 0.31, 0.47, 0.19);
  sphere(fallback, bright, 0, 1.79, 0.03, 0.198, 0.238, 0.193);
  for (const sign of [-1, 1]) {
    sphere(fallback, gold, sign * 0.16, 1.77, 0.016, 0.041, 0.111, 0.055);
    const arms = sign === side ? [[sign * 0.24, 1.51, -0.01], [sign * 0.33, 1.18, 0.02], [sign * 0.14, 1.02, 0.21]] : [[sign * 0.23, 1.51, 0.01], [sign * 0.26, 1.26, 0.14], [sign * 0.25, 1.56, 0.24]];
    tube(fallback, gold, arms, 0.081, 13);
    sphere(fallback, bright, ...arms.at(-1), 0.057, 0.097, 0.069);
  }
  mesh(fallback, new THREE.CylinderGeometry(0.132, 0.195, 0.37, 8), dark, 0, 2.115, 0.018, 1, 1, 0.84);
  sphere(fallback, bright, 0, 2.263, 0.03, 0.092, 0.105, 0.084);
  tube(fallback, dark, [[-0.18, 1.56, 0.12], [0.04, 1.32, 0.20], [0.23, 1.18, 0.17], [-0.24, 0.83, 0.23], [-0.13, 0.36, 0.29]], 0.025, 16);
  return { figure, fallback };
}

function createLanterns(temple, mats) {
  const paper = material(0xefb272, { emissive: 0xc76c37, emissiveIntensity: 0.25 });
  const redPaper = material(0xba5040, { emissive: 0xa7442b, emissiveIntensity: 0.2 });
  const thread = material(0x4e3227);
  for (const x of [-9.15, -5.66, -2.0, 2.0, 5.66, 9.15]) {
    for (const z of [2.68, -6.77]) {
      cylinder(temple, thread, x, 6.08, z, 0.014, 0.97);
      sphere(temple, Math.abs(x) < 4 && z > 0 ? redPaper : paper, x, 5.48, z, 0.31, 0.31, 0.31);
      cylinder(temple, mats.gold, x, 5.77, z, 0.125, 0.054);
      cylinder(temple, mats.gold, x, 5.20, z, 0.116, 0.051);
      cylinder(temple, mats.deepRed, x, 5.075, z, 0.033, 0.21);
    }
  }
}

const APPROACH_PROFILE = [
  [4.12, -7.15, 7.2], [6.8, -6.78, 7.20], [10.6, -5.18, 7.27], [14.45, -3.48, 7.37],
  [18.10, -1.96, 7.86], [21.95, -1.34, 8.16], [25.30, -0.72, 8.58], [30.60, -0.26, 9.05],
  [36.30, 0.13, 9.64], [42.4, 0.46, 10.46],
];

function approachEdges(z) {
  const first = APPROACH_PROFILE[0];
  const last = APPROACH_PROFILE.at(-1);
  if (z <= first[0]) return first.slice(1);
  if (z >= last[0]) return last.slice(1);
  const next = APPROACH_PROFILE.findIndex(row => row[0] >= z);
  const [nearZ, nearLeft, nearRight] = APPROACH_PROFILE[next - 1];
  const [farZ, farLeft, farRight] = APPROACH_PROFILE[next];
  const blend = (z - nearZ) / (farZ - nearZ);
  return [THREE.MathUtils.lerp(nearLeft, farLeft, blend), THREE.MathUtils.lerp(nearRight, farRight, blend)];
}

function dustyVerge(scene, renderer) {
  const dust = speckledStone(renderer, '#a88755', ['#be9e6a52', '#765b3948', '#c8a66f38', '#99583e35']);
  dust.repeat.set(1.25, 1.1);
  const positions = [];
  const colors = [];
  const uv = [];
  const indices = [];
  const rows = 34;
  for (let i = 0; i <= rows; i++) {
    const z = 12.5 + i * 0.87;
    const [left, right] = approachEdges(z);
    const swale = Math.sin(z * 0.67) * 0.38 + Math.sin(z * 1.81) * 0.18;
    const visible = THREE.MathUtils.smoothstep(z, 12.5, 22.5) * (1 - THREE.MathUtils.smoothstep(z, 37.0, 42.08));
    for (const [x, opacity] of [[left - 5.9 + swale, 0], [left - 3.25 + swale, 0.52], [left - 0.65, 0.89], [right + 1.5, 0]]) {
      positions.push(x, -0.035, z);
      colors.push(1, 1, 1, opacity * visible);
      uv.push(x / 3.0, z / 3.25);
    }
    if (i === 0) continue;
    for (let n = 0; n < 3; n++) {
      const a = i * 4 + n;
      indices.push(a - 4, a, a - 3, a - 3, a, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const ground = mesh(scene, geo, material(0xffffff, { map: dust, transparent: true, vertexColors: true, depthWrite: false }), 0, 0, 0, 1, 1, 1);
  ground.receiveShadow = true;
}

function entryFlagstones(scene, renderer) {
  const slabTexture = speckledStone(renderer, '#a8aaa2', ['#393e3860', '#d2c9ae50', '#a0a6943d', '#615f5433', '#d4d6c529']);
  const rock = material(0xffffff, { map: slabTexture, vertexColors: true });
  const seams = { positions: [], indices: [] };
  APPROACH_PROFILE.forEach(([z, left, right], i) => {
    seams.positions.push(left, -0.018, z, right, -0.018, z);
    if (i > 0) seams.indices.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
  });
  const substrate = new THREE.BufferGeometry();
  substrate.setAttribute('position', new THREE.Float32BufferAttribute(seams.positions, 3));
  substrate.setIndex(seams.indices);
  substrate.computeVertexNormals();
  mesh(scene, substrate, material(0x4b4b40), 0, 0, 0, 1, 1, 1).receiveShadow = true;

  const positions = [];
  const colors = [];
  const uv = [];
  const indices = [];
  const slateColor = [0xc5c4b7, 0xb6b7ab, 0xcecbbf, 0xa8aea4, 0xb2b0a3, 0x9fa49b, 0xc1bbae];
  const random = randomGenerator(1837239);
  const stopZ = APPROACH_PROFILE.at(-1)[0];
  let row = 0;
  for (let z = APPROACH_PROFILE[0][0]; z + 0.20 < stopZ; row++) {
    const nextZ = Math.min(stopZ, z + 0.94 + random() * 0.56);
    const [left0, right0] = approachEdges(z);
    const [left1, right1] = approachEdges(nextZ);
    let x = Math.floor(Math.min(left0, left1) / 1.7) * 1.7 - 0.67 + (row % 2) * 0.81 - random() * 0.25;
    const end = Math.max(right0, right1);
    while (x < end) {
      const nextX = x + 1.12 + random() * 0.98;
      const lo0 = Math.max(x, left0) + 0.012;
      const lo1 = Math.max(x, left1) + 0.012;
      const hi0 = Math.min(nextX, right0) - 0.013;
      const hi1 = Math.min(nextX, right1) - 0.013;
      x = nextX;
      if (Math.min(hi0 - lo0, hi1 - lo1) < 0.11) continue;
      const s0 = z + 0.013;
      const s1 = nextZ - 0.014;
      const corners = [[lo0, s0], [hi0, s0], [hi1, s1], [lo1, s1]];
      const edge = corners.flatMap(([cx, cz], j) => {
        const past = corners[(j + 3) % 4];
        const next = corners[(j + 1) % 4];
        return [past, next].map(([tx, tz]) => {
          const inset = Math.min(0.061, Math.hypot(tx - cx, tz - cz) * 0.34) * (0.50 + random() * 0.60);
          const scale = inset / Math.hypot(tx - cx, tz - cz);
          return [cx + (tx - cx) * scale, cz + (tz - cz) * scale];
        });
      });
      const center = [((lo0 + hi0 + lo1 + hi1) / 4), (s0 + s1) * 0.5];
      const color = new THREE.Color(slateColor[Math.floor(random() * slateColor.length)]);
      const top = 0.004 + random() * 0.009;
      const a = positions.length / 3;
      positions.push(center[0], top, center[1]);
      colors.push(color.r, color.g, color.b);
      uv.push(0.5, 0.5);
      const minX = Math.min(lo0, lo1);
      const width = Math.max(hi0, hi1) - minX;
      edge.forEach(([px, pz], i) => {
        positions.push(px, top - 0.003 - random() * 0.003, pz);
        colors.push(color.r * 0.94, color.g * 0.94, color.b * 0.94);
        uv.push((px - minX) / width, (pz - s0) / (s1 - s0));
        indices.push(a, a + 1 + (i + 1) % edge.length, a + 1 + i);
      });
    }
    z = nextZ;
  }
  const flags = new THREE.BufferGeometry();
  flags.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  flags.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  flags.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  flags.setIndex(indices);
  flags.computeVertexNormals();
  const road = mesh(scene, flags, rock, 0, 0, 0, 1, 1, 1);
  road.name = '산문 돌길';
  road.receiveShadow = true;
}

function outdoorGroundHeight(x, z, base = 0) {
  const height = riverTerrainHeight(x, z, base);
  // Keep the low confluence banks below the continuous pond surface.
  if (height > base && nearPondWater(x, z, 1.85)) return base;
  const north = RIVER_BRIDGES[0];
  const approach = Math.abs(x - north.x) - north.halfLength;
  const edge = Math.abs(z - north.z) - north.halfWidth;
  if (approach >= 0.80 || edge >= 0.76) return height;
  const grade = 1 - Math.max(THREE.MathUtils.smoothstep(approach, 0.12, 0.80), THREE.MathUtils.smoothstep(edge, 0.20, 0.76));
  const deck = riverBridgeHeight(north, x, z);
  return height - Math.max(0, height - deck + 0.035) * grade;
}

// The navigable rectangle stays inland. Each river section ends in a low,
// curving shore beyond the walk bounds instead of a straight terrain edge.
function islandEdges(z) {
  const north = THREE.MathUtils.smoothstep(-z, 84, 108);
  const south = THREE.MathUtils.smoothstep(z, 38, 64);
  const taper = Math.max(north, south);
  return [
    -73 - 3.8 * Math.cos(z * .059) - 1.5 * Math.sin(z * .19) + 34 * taper,
    76 + 3.8 * Math.sin(z * .069 + 1.2) + 1.7 * Math.cos(z * .16) - 24 * taper,
  ];
}

function landscapeTerrain() {
  const positions = [];
  const uv = [];
  const indices = [];
  const stations = [-109, -107, -103, -99, RIVER_START_Z - 0.015];
  const intervals = Math.ceil((RIVER_END_Z - RIVER_START_Z) / 0.31);
  for (let i = 0; i <= intervals; i++) stations.push(THREE.MathUtils.lerp(RIVER_START_Z, RIVER_END_Z, i / intervals));
  for (let z = RIVER_END_Z + .015; z <= 64; z += 1.2) stations.push(z);
  const outerBank = Array.from({ length: 23 }, (_, i) => THREE.MathUtils.lerp(-9.2, -1.65, i / 22));
  const bankOffsets = [...outerBank, -1.30, -0.99, -0.77, -0.54, -0.32, -0.12, 0.04, 0.33, 0.63];
  const rowWidth = bankOffsets.length * 2 + 9;
  stations.forEach((z, row) => {
    const section = riverSection(z);
    const left = bankOffsets.map(offset => section.x - section.halfWidth + offset);
    const right = bankOffsets.map(offset => section.x + section.halfWidth - offset).reverse();
    const [west, east] = islandEdges(z);
    const points = [west - 2, west, west + 1.7, west + 4, ...left, section.x, ...right, east - 4, east - 1.7, east, east + 2];
    points.forEach((x, col) => {
      const shoreDistance = Math.min(x - west, east - x, (z + 107) - 1.4 * Math.sin(x * .10), (62 - z) - 2.1 * Math.cos(x * .084));
      const coastY = THREE.MathUtils.lerp(-1.45, 0, THREE.MathUtils.smoothstep(shoreDistance, -2.1, 3.6));
      positions.push(x, outdoorGroundHeight(x, z) - .045 + coastY, z);
      uv.push((x + 75) / 150, (75 - z) / 150);
      if (!(row && col)) return;
      const a = row * rowWidth + col;
      indices.push(a - rowWidth - 1, a - 1, a - rowWidth, a - rowWidth, a - 1, a);
    });
  });
  const ground = new THREE.BufferGeometry();
  ground.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  ground.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  ground.setIndex(indices);
  ground.computeVertexNormals();
  return ground;
}

function clearWaterScenery(x, z, margin) {
  return nearPondWater(x, z, margin) || riverDistance(x, z) < RIVER_BANK_WIDTH + margin;
}

function nearShelterCanopy(x, z) {
  return withinEllipse(x, z, POND_CENTER.x, POND_CENTER.z, 12.1, 11.75);
}

function outerWaters(scene) {
  const sea = new THREE.PlaneGeometry(490, 405);
  sea.rotateX(-Math.PI / 2);
  mesh(scene, sea, material(0x71a9ae, { roughness: .77 }), 0, -.68, -22, 1, 1, 1);
  const random = randomGenerator(92117);
  const islands = [], trees = [], glints = [];
  for (const [x, z, width, height, depth] of [
    [112, -11, 16, 4.4, 9], [131, -39, 22, 5.8, 10], [111, 54, 13, 2.9, 6],
    [-105, -22, 21, 4.5, 8], [-119, 12, 11, 2.9, 5], [-51, 85, 15, 3.3, 7],
    [73, 91, 22, 3.1, 7], [-57, -127, 14, 3.8, 6],
  ]) {
    // An asymmetric line of overlapping hills leaves a few low saddles
    // and headlands in the sea silhouette.
    const ink = 0x657e76;
    islands.push([x, -1.9, z, width, height, depth, .31, 0, ink]);
    islands.push([x + width * .32, -.95, z - depth * .58, width * .73, height * 1.18, depth * .65, .35, -.09, ink]);
    for (let i = 0; i < 10; i++) {
      const t = (i - 4.5) / 5;
      const size = .55 + random() * 1.15;
      trees.push([x + t * width * .85, -1.9 + height * Math.sqrt(1 - t*t), z + random() * 1.6,
        size * .77, size * 1.5, size * .83, random() * TAU, 0, i % 2 ? 0x4c6d63 : 0x617c6f]);
    }
  }
  for (let i = 0; i < 520; i++) {
    const x = random() * 300 - 150, z = random() * 231 - 121;
    const [west, east] = islandEdges(z);
    if (x > west - 2 && x < east + 2 && z > -109 && z < 64) continue;
    glints.push([x, -.675, z, .3 + random() ** 2 * 3.9, .006, .025 + random() * .052, .1, 0]);
  }
  batch(scene, lowSphere, material(0xffffff, {flatShading:true}), islands);
  batch(scene, new THREE.ConeGeometry(1, 1, 6), material(0xffffff), trees);
  batch(scene, lowSphere, material(0xb2ccc6), glints);
}

function landscape(scene, renderer, blockers) {
  const terrainRandom = randomGenerator(1307);
  const groundMap = texture(renderer, 256, 256, (ctx, width, height) => {
    ctx.fillStyle = '#9a8463';
    ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < 5800; i++) {
      const tones = ['#a99b7166', '#715e4971', '#bca77a76', '#6f754f55', '#c6ab7e77'];
      ctx.fillStyle = tones[i % tones.length];
      ctx.fillRect(terrainRandom() * width, terrainRandom() * height, 1 + terrainRandom() * 7, 1 + terrainRandom() * 3);
    }
  }, 40, 40);
  const floor = mesh(scene, landscapeTerrain(), material(0xffffff, { map: groundMap }), 0, 0, 0, 1, 1, 1);
  floor.name = '산사 지형';
  floor.receiveShadow = true;
  outerWaters(scene);
  dustyVerge(scene, renderer);
  entryFlagstones(scene, renderer);

  const random = randomGenerator(3212029370);
  const rockColors = [0x7d7e70, 0x8c8e7f, 0x72776b, 0x9c9d88, 0x6c7465];
  const rocks = [];
  const shrubs = [];
  const grasses = [];
  const trunks = [];
  const crowns = [];
  const crownColors = [0x546b45, 0x7c7843, 0x556942, 0x8e854f, 0xca934a, 0x647a4d, 0x496b51, 0x9c7745];
  const grassColors = [0x758358, 0x8d975e, 0x6b7b50, 0xa6a477];
  for (let i = 0; i < 135; i++) {
    const woodlandX = i < 62 ? (i % 2 ? 1 : -1) * (13.7 + random() * 24) : (random() - 0.5) * 98;
    const z = i < 62 ? -12 + random() * 46 : -59 + random() * 44;
    const outerX = constructionTreeX(cafeSightlineX(woodlandX, z), z);
    const x = inRitualYard(outerX, z) ? Math.min(-30.5, outerX - 7.2) : outerX;
    const crownStart = crowns.length;
    const keepTree = !clearWaterScenery(x, z, 1.4) && !nearShelterCanopy(x, z);
    const h = 3.5 + random() * 7.5;
    const color = crownColors[i % crownColors.length];
    trunks.push([x, h * 0.43, z, 0.09 + h * 0.017, h * 0.86, 0.09 + h * 0.017, random() * TAU, (random() - 0.5) * 0.23, i % 3 ? 0x594d3c : 0x72644d]);
    if (i % 3 === 1) {
      for (let layer = 0; layer < 4; layer++) {
        const width = (1.0 - layer * 0.19) * h * 0.27;
        crowns.push([x + (random() - 0.5) * 0.45, h * (0.48 + layer * 0.145), z, width * 1.22, width * 0.87, width, random() * TAU, (random() - 0.5) * 0.25, color]);
      }
    } else {
      for (let layer = 0; layer < 6; layer++) {
        const angle = (layer + random() * 0.25) * TAU / 6;
        const spread = layer < 5 ? h * (0.10 + random() * 0.15) : 0;
        const width = h * (0.18 + random() * 0.08);
        crowns.push([x + Math.cos(angle) * spread, h * (0.68 + layer * 0.054), z + Math.sin(angle) * spread, width * 1.20, width * (0.65 + random() * 0.51), width, random() * TAU, (random() - 0.5) * 0.65, layer % 3 ? color : crownColors[(i + 1) % crownColors.length]]);
      }
    }
    if (!keepTree) {
      trunks.pop();
      crowns.length = crownStart;
    } else {
      blockers.tree(x, z, h, h * .22);
    }
  }
  for (let i = 0; i < 260; i++) {
    const x = (i % 2 ? 1 : -1) * (12.8 + random() * 29);
    const z = -31 + random() * 58;
    const width = 0.15 + random() * 1.08;
    const stone = i % 5 === 0 ? [x, width * 0.22, z, width, width * 0.48, width * 0.77, random() * TAU, (random() - 0.5) * 0.52, rockColors[i % rockColors.length]] : null;
    const shrub = [x, width * 0.27, z, width, width * (0.42 + random() * 0.50), width * 0.84, random() * TAU, (random() - 0.5) * 0.35, crownColors[i % crownColors.length]];
    if (inCafeApron(x, z) || inRitualYard(x, z) || nearShelterCanopy(x, z) || clearWaterScenery(x, z, 0.65)) continue;
    if (stone) rocks.push(stone);
    shrubs.push(shrub);
  }
  for (let i = 0; i < 470; i++) {
    const x = (i % 2 ? 1 : -1) * (12.62 + random() * 9.7);
    const z = -17 + random() * 39;
    const height = 0.055 + random() * 0.28;
    for (let blade = -1; blade <= 1; blade++) {
      const tuft = [x + blade * 0.05, height * 0.47, z + random() * 0.075, 0.022 + random() * 0.025, height, 0.028, random() * TAU, blade * 0.30, grassColors[i % grassColors.length]];
      if (!inCafeApron(x, z) && !inRitualYard(x, z) && !clearWaterScenery(tuft[0], tuft[2], 0.37)) grasses.push(tuft);
    }
  }
  // Clumps of wind-combed grass follow the outside bank, with gaps to
  // keep the distant water and islands visible from the bridge landing.
  for (let i = 0; i < 640; i++) {
    const z = -78 + random() * 110;
    const [west, east] = islandEdges(z);
    const sign = i % 3 ? 1 : -1;
    const margin = 1.5 + random() * 16;
    const x = sign > 0 ? east - margin : west + margin;
    if (riverDistance(x, z) < 3) continue;
    const tint = grassColors[i % grassColors.length];
    const h = .21 + random() * .41;
    for (let blade = -2; blade <= 2; blade++) {
      grasses.push([x + blade * .047, h * .41, z, .046, h, .037, .37, blade * .17 - .15, tint]);
    }
    if (i % 13 === 0) shrubs.push([x, .19, z, .8 + random(), .64, .75, random() * TAU, .08, 0x849368]);
    if (i % 17 === 0) rocks.push([x + .5, .14, z + .65, 1.1, .37, .89, random() * TAU, .11, 0x9b9882]);
  }
  batch(scene, new THREE.CylinderGeometry(0.37, 1, 1, 7), material(0xffffff), trunks);
  batch(scene, lowSphere, material(0xffffff, { flatShading: true }), crowns);
  batch(scene, lowSphere, material(0xffffff, { flatShading: true }), shrubs);
  batch(scene, lowSphere, material(0xffffff, { flatShading: true }), rocks);
  batch(scene, new THREE.ConeGeometry(1, 1, 4), material(0xffffff), grasses);

  const stacks = [];
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 13; i++) {
      const z = -4.0 + i * 1.78;
      const x = sign * (12.9 + Math.sin(i * 0.64) * 0.23);
      if (inCafeApron(x, z) || inRitualYard(x, z) || clearWaterScenery(x, z, 0.50)) continue;
      stacks.push([x, 0.22, z, 0.48, 0.29, 0.81, i * 0.2, 0.11, rockColors[i % rockColors.length]]);
    }
  }
  batch(scene, lowSphere, material(0xffffff), stacks);
  return floor;
}

function riverRibbon(parent, rows, profile, surface, label) {
  const positions = [];
  const colors = [];
  const uv = [];
  const triangles = [];
  let columns = 0;
  rows.forEach(({ z, section }, row) => {
    const band = profile(section, z);
    columns = band.length;
    band.forEach(({ x, y, z: depth = z, tint, opacity, across, along = (z - RIVER_START_Z) / 3.85 }, col) => {
      positions.push(x, y, depth);
      colors.push(tint.r, tint.g, tint.b, opacity);
      uv.push(across, along);
      if (!(row && col)) return;
      const i = row * columns + col;
      triangles.push(i - columns - 1, i - 1, i - columns, i - columns, i - 1, i);
    });
  });
  const ribbon = new THREE.BufferGeometry();
  ribbon.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  ribbon.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  ribbon.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  ribbon.setIndex(triangles);
  ribbon.computeVertexNormals();
  const layer = mesh(parent, ribbon, surface, 0, 0, 0, 1, 1, 1);
  layer.name = label;
  layer.receiveShadow = true;
  return layer;
}

function flowingRiverMap(renderer) {
  return texture(renderer, 256, 512, (ctx, width, height) => {
    const random = randomGenerator(38173);
    ctx.fillStyle = '#91b3af';
    ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < 410; i++) {
      const x = random() * width;
      const y = random() * height;
      const long = 5 + random() * 38;
      const narrow = 0.45 + random() * 1.35;
      ctx.lineWidth = narrow;
      ctx.strokeStyle = ['#d5e5db4f', '#51777551', '#c0cebc50', '#698e8770', '#f0e9d243'][i % 5];
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x - narrow * 0.77, y + long * 0.29, x + narrow * 1.64, y + long * 0.72, x + narrow * 0.56, y + long);
      ctx.stroke();
    }
  });
}

function riverBridge(parent, crossing, materials) {
  const bridge = new THREE.Group();
  bridge.name = `강변 나무다리 ${crossing.id}`;
  parent.add(bridge);
  const start = crossing.x - crossing.halfLength;
  const end = crossing.x + crossing.halfLength;
  const width = crossing.halfWidth + 0.055;
  const lowZ = crossing.z - width;
  const highZ = crossing.z + width;
  const positions = [];
  const uv = [];
  const colors = [];
  const indices = [];
  const boards = Math.ceil((end - start) / 0.29);
  const stride = (end - start) / boards;
  const grain = new THREE.Color();
  const timber = [0xb3a494, 0xa69a86, 0xbdaf9b, 0xa39887, 0xb5a793];
  const depth = 0.115;
  const faces = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 1, 2, 6, 1, 6, 5, 3, 0, 4, 3, 4, 7];
  const nearEdge = [0, 1, 5, 0, 5, 4];
  const farEdge = [2, 3, 7, 2, 7, 6];
  const crosscuts = 8;
  for (let i = 0; i < boards; i++) {
    const a = start + i * stride + (i ? 0.006 : 0);
    const b = start + (i + 1) * stride - (i < boards - 1 ? 0.006 : 0);
    grain.setHex(timber[(i * 13 + Math.floor(i / 9)) % timber.length]);
    for (let slice = 0; slice < crosscuts; slice++) {
      const v0 = slice / crosscuts;
      const v1 = (slice + 1) / crosscuts;
      const z0 = THREE.MathUtils.lerp(lowZ, highZ, v0);
      const z1 = THREE.MathUtils.lerp(lowZ, highZ, v1);
      const corners = [[a, z0, 0, v0], [b, z0, 1, v0], [b, z1, 1, v1], [a, z1, 0, v1]];
      const first = positions.length / 3;
      for (const thickness of [0, depth]) {
        for (const [x, z, u, v] of corners) {
          positions.push(x, riverBridgeHeight(crossing, x, z) - thickness, z);
          uv.push(u, v * 1.32 + ((i * 0.17) % 1));
          colors.push(grain.r, grain.g, grain.b);
        }
      }
      indices.push(...faces.map(index => first + index));
      if (!slice) indices.push(...nearEdge.map(index => first + index));
      if (slice === crosscuts - 1) indices.push(...farEdge.map(index => first + index));
    }
  }
  const deckGeometry = new THREE.BufferGeometry();
  deckGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  deckGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  deckGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  deckGeometry.setIndex(indices);
  deckGeometry.computeVertexNormals();
  const deck = mesh(bridge, deckGeometry, materials.planks, 0, 0, 0, 1, 1, 1);
  deck.name = '나무다리 발판';
  deck.receiveShadow = deck.castShadow = true;

  const startRail = start + 0.52;
  const endRail = end - 0.52;
  for (const side of [-1, 1]) {
    const z = crossing.z + side * (crossing.halfWidth - 0.012);
    for (let i = 0; i < 7; i++) {
      const x = THREE.MathUtils.lerp(startRail, endRail, i / 6);
      const height = riverBridgeHeight(crossing, x, z);
      box(bridge, materials.uprights, x, height + 0.395, z, 0.105, 1.04, 0.105).castShadow = true;
      box(bridge, materials.trim, x, height + 0.92, z, 0.13, 0.042, 0.13);
    }
    for (const [height, radius] of [[0.83, 0.077], [0.39, 0.044], [-0.14, 0.105]]) {
      const field = Array.from({ length: 17 }, (_, i) => {
        const x = THREE.MathUtils.lerp(startRail - 0.19, endRail + 0.19, i / 16);
        return [x, riverBridgeHeight(crossing, x, z) + height, z];
      });
      tube(bridge, height < 0 ? materials.braces : materials.uprights, field, radius, 26, 6).castShadow = true;
    }
  }
  for (const direction of [-1, 1]) {
    const x = (direction === -1 ? start : end) - direction * 0.24;
    const floorY = riverBridgeHeight(crossing, x, crossing.z);
    box(bridge, materials.footing, x, floorY - 0.145, crossing.z, 0.435, 0.23, width * 2.13).receiveShadow = true;
    box(bridge, materials.footing, x - direction * 0.18, floorY - 0.223, crossing.z, 0.47, 0.105, width * 2.25);
  }
  return deck;
}

function createRiver(parent, renderer, mats) {
  const grove = new THREE.Group();
  grove.name = '동쪽 강변';
  parent.add(grove);
  const samples = Math.ceil((RIVER_END_Z - RIVER_START_Z) / 0.39);
  const rows = Array.from({ length: samples + 1 }, (_, i) => {
    const z = THREE.MathUtils.lerp(RIVER_START_Z, RIVER_END_Z, i / samples);
    return { z, section: riverSection(z) };
  });
  const waterMap = flowingRiverMap(renderer);
  const edgeColor = new THREE.Color(0x829f94);
  const coreColor = new THREE.Color(0xb6d6d0);
  riverRibbon(grove, rows, (section, z) => Array.from({ length: 11 }, (_, i) => {
    const side = i / 5 - 1;
    const width = section.halfWidth + 0.735;
    const tint = coreColor.clone().lerp(edgeColor, Math.pow(Math.abs(side), 2.9));
    return { x: section.x + side * width, y: section.waterY, tint, across: i / 10, opacity: 1 };
  }), material(0x397f87, { map: waterMap, vertexColors: true, roughness: 0.30, metalness: 0.04, side: THREE.DoubleSide }), '청색 강물');

  const bandMap = speckledStone(renderer, '#827a60', ['#38362d4a', '#aca07d46', '#777f6841', '#6e63434b']);
  const bandTone = new THREE.Color(0xa8a58f);
  const pathMap = speckledStone(renderer, '#ad9270', ['#c3a68143', '#775a444b', '#c5b19558', '#97775441']);
  const pathTone = new THREE.Color(0xbfb298);
  const shore = material(0xffffff, { vertexColors: true, map: bandMap, transparent: true, depthWrite: false });
  const stroll = material(0xffffff, { vertexColors: true, map: pathMap, transparent: true, depthWrite: false });
  for (const side of [-1, 1]) {
    riverRibbon(grove, rows, (section, z) => {
      const offsets = [[0.67, 0.84], [0.82, 1], [1.16, 0.90], [1.56, 0.72], [2.10, 0.33], [2.54, 0]];
      if (side < 0) offsets.reverse();
      return offsets.map(([outset, opacity], i) => {
        const x = section.x + side * (section.halfWidth + outset);
        const alpha = nearPondWater(x, z, 0.18) ? 0 : opacity;
        return { x, y: outdoorGroundHeight(x, z) - 0.034, tint: bandTone, across: i / (offsets.length - 1), opacity: alpha };
      });
    }, shore, '강 어귀 흙둑');
    riverRibbon(grove, rows, (section, z) => {
      const half = 0.98 + Math.sin(z * 0.22 + side) * 0.18;
      const offset = 3.12 + Math.sin(z * 0.104) * 0.31;
      const x0 = section.x + side * (section.halfWidth + offset);
      const softEnd = THREE.MathUtils.smoothstep(z, RIVER_START_Z + 4, RIVER_START_Z + 13) *
        (1 - THREE.MathUtils.smoothstep(z, RIVER_END_Z - 5, RIVER_END_Z));
      return [[-1.30, 0], [-0.80, 0.81], [0, 0.93], [0.80, 0.80], [1.30, 0]].map(([d, opacity], i) => {
        const x = x0 + d * half;
        const alpha = nearPondWater(x, z, 0.28) ? 0 : softEnd * opacity;
        return { x, y: outdoorGroundHeight(x, z) - 0.027, tint: pathTone, across: i / 4, opacity: alpha };
      });
    }, stroll, '강변 산책길');
  }

  const stones = [];
  const reedStems = [];
  const fadedGranite = [0x6e736a, 0x868679, 0x8b8c7c, 0x6d765e, 0x657051, 0x9b9886];
  const random = randomGenerator(1671);
  const nearBridge = (x, z) => RIVER_BRIDGES.some(bridge => Math.abs(z - bridge.z) < bridge.halfWidth + 0.40 && Math.abs(x - bridge.x) < bridge.halfLength + 0.60);
  for (let i = 3; i < rows.length - 4; i++) {
    const { z, section } = rows[i];
    for (const side of [-1, 1]) {
      const x = section.x + side * (section.halfWidth + 0.78 + Math.pow(random(), 1.6) * 1.02);
      const stoneSize = 0.155 + random() * 0.365;
      if (nearPondWater(x, z, 0.31) || nearBridge(x, z)) continue;
      const bankY = riverTerrainHeight(x, z);
      if (random() < 0.63) stones.push([x, bankY - 0.045 + stoneSize * 0.15, z, stoneSize, stoneSize * 0.43, stoneSize * 0.77, random() * TAU, (random() - 0.50) * 0.46, fadedGranite[(i + (side > 0 ? 2 : 0)) % fadedGranite.length]]);
      if (i % 17 === (side === 1 ? 2 : 4)) {
        for (let frond = -2; frond <= 2; frond++) {
          const h = 0.16 + random() * 0.45;
          const xx = x + side * (0.19 + frond * 0.06);
          reedStems.push([xx, riverTerrainHeight(xx, z) - 0.045 + h / 2, z + frond * 0.075, 0.023, h, 0.028, random() * TAU, frond * 0.15, 0x6c7651]);
        }
      }
    }
  }
  batch(grove, lowSphere, material(0xffffff, { flatShading: true }), stones);
  batch(grove, new THREE.ConeGeometry(1, 1, 5), material(0xffffff), reedStems);

  const materials = {
    planks: material(0x5b4033, { vertexColors: true, map: mats.wood.map, roughness: 0.92 }),
    uprights: material(0x473229), trim: material(0x634639), braces: material(0x3d3027), footing: material(0x7f7e71, { map: bandMap }),
  };
  const decks = RIVER_BRIDGES.map(bridge => riverBridge(grove, bridge, materials));

  const northernBridge = RIVER_BRIDGES[0].west;
  const forestTrail = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-26 + VILLAGE_LAYOUT_OFFSET.x, 0, -46 + VILLAGE_LAYOUT_OFFSET.z),
    new THREE.Vector3(DESTINATIONS.trail.x, 0, DESTINATIONS.trail.z),
    new THREE.Vector3(-6.2, 0, northernBridge.z), new THREE.Vector3(northernBridge.x, 0, northernBridge.z),
  ]);
  const forestRows = Array.from({ length: 115 }, (_, index) => {
    const t = index / 114;
    const point = forestTrail.getPointAt(t);
    return { z: point.z, section: { point, tangent: forestTrail.getTangentAt(t), t } };
  });
  riverRibbon(grove, forestRows, ({ point, tangent, t }) => [-1.325, -.93, 0, .93, 1.325].map((offset, index) => {
    const x = point.x + offset * tangent.z;
    const z = point.z - offset * tangent.x;
    return { x, z, y: outdoorGroundHeight(x, z) - .027, tint: pathTone, across: index / 4, along: t * 7,
      opacity: index === 0 || index === 4 ? 0 : .89 };
  }), stroll, '북쪽 숲길');

  const trees = [];
  const colors = ['scarlet', 'amber', 'gold', 'mixed', 'ochre', 'scarlet'];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 15; i++) {
      const z = -81.0 + i * 6.72 + (random() - 0.5) * 3.75;
      const section = riverSection(z);
      const x = section.x + side * (section.halfWidth + 6.2 + random() * 4.6);
      if (nearPondWater(x, z, 2.4) || nearShelterCanopy(x, z) || RIVER_BRIDGES.some(crossing => Math.abs(z - crossing.z) < 3.2)) continue;
      trees.push({ x, z, y: riverTerrainHeight(x, z) - 0.025, height: 5.4 + random() * 4, spread: 2.1 + random() * 1.3, lean: { x: (random() - 0.5) * 0.83, z: (random() - 0.5) * 0.49 }, palette: colors[i % colors.length], density: 0.57 });
    }
    for (let i = 0; i < 9; i++) {
      const t = (.07 + i * .095) + random() * .055;
      const at = forestTrail.getPointAt(t);
      const tangent = forestTrail.getTangentAt(t);
      const offset = side * (3.8 + random() * 3.6);
      const x = at.x + tangent.z * offset;
      const z = at.z - tangent.x * offset;
      if (riverDistance(x, z) < 4.7) continue;
      trees.push({ x, z, y: outdoorGroundHeight(x, z) - .02, height: 5.3 + random() * 3.2,
        spread: 2.3 + random(), palette: colors[(i + 2) % colors.length], density: .76 });
    }
  }
  grove.add(buildAutumnFoliage(THREE, trees, { seed: 291617, leafShadows: false }));
  return { decks, update(time) { waterMap.offset.y = -(time * 0.027 % 1); } };
}

function mountains(parent) {
  const paint = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: true, toneMapped: false, fog: false });
  const ridges = [
    { z: -92, height: 23, tone: 0xa49c8e, waves: [0.25, 0.48, 0.55, 0.44, 0.57, 0.76, 0.70, 0.46, 0.34, 0.22, 0.25, 0.39, 0.49, 0.61, 0.65, 0.43, 0.41, 0.48, 0.22] },
    { z: -68, height: 17, tone: 0x969084, waves: [0.45, 0.62, 0.46, 0.60, 0.70, 0.61, 0.45, 0.31, 0.22, 0.15, 0.22, 0.49, 0.55, 0.45, 0.62, 0.68, 0.39, 0.32, 0.40] },
    { z: -54, height: 12, tone: 0x848274, waves: [0.26, 0.45, 0.36, 0.53, 0.57, 0.49, 0.30, 0.22, 0.21, 0.17, 0.24, 0.25, 0.37, 0.56, 0.46, 0.34, 0.32, 0.37, 0.29] },
  ];
  const slopes = [[22, 0.02], [16, 0.23], [10, 0.47], [6, 0.68], [2, 0.87], [0, 1], [-10, 0.67], [-18, 0.13]];
  for (const { z, waves, tone, height } of ridges) {
    // Move the skyline behind the extended playable valley while holding its entry-view silhouette.
    const entryDepth = 31;
    const distantZ = z < -80 ? -177 : z < -60 ? -157 : -145;
    const scale = (entryDepth - distantZ) / (entryDepth - z);
    const outline = new THREE.CatmullRomCurve3(waves.map((wave, i) => new THREE.Vector3((i - 9) * 10.7, 2.2 + wave * height, z)));
    const vertices = [];
    const indices = [];
    const colors = [];
    const ink = new THREE.Color(tone);
    for (let i = 0; i <= 135; i++) {
      const p = outline.getPoint(i / 135);
      const run = Math.sin(i * 0.12 + z * 0.19) * 2.65 + Math.sin(i * 0.23) * 1.30;
      slopes.forEach(([depth, lift], j) => {
        const cut = (Math.sin(i * 0.28 + j * 0.54) + Math.sin(i * 0.53 - j * 0.35) * 0.52) * (1 - lift) * 0.49;
        const shade = 0.79 + 0.24 * lift + Math.sin(i * 0.23 + z) * 0.050 + Math.cos(i * 0.41 + j) * 0.027;
        vertices.push(-1.4 + (p.x + 1.4) * scale, 3.1 + (p.y * lift + cut - 3.1) * scale,
          entryDepth + (p.z + depth + run * (1 - lift * 0.58) - entryDepth) * scale);
        colors.push(ink.r * shade, ink.g * shade, ink.b * shade);
        if (!(i && j)) return;
        const a = i * slopes.length + j;
        indices.push(a - slopes.length - 1, a, a - 1, a - slopes.length - 1, a - slopes.length, a);
      });
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    mesh(parent, geometry, paint, 0, 0, 0, 1, 1, 1);
  }
}

function templeSign(renderer, title) {
  return material(0xffffff, { map: texture(renderer, 512, 160, (ctx, width, height) => {
    ctx.fillStyle = '#37493c';
    ctx.fillRect(0, 0, width, height);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#9d9876';
    ctx.strokeRect(12, 11, width - 24, height - 22);
    ctx.fillStyle = '#dccaa3';
    ctx.font = title === '산사' ? 'bold 107px system-ui, sans-serif' : 'bold 103px "Nanum Myeongjo", "AppleMyungjo", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, width * 0.5, height * 0.51);
  }) });
}

function createGate(parent, renderer, mats) {
  const gate = new THREE.Group();
  gate.name = '산문';
  parent.add(gate);
  gate.position.set(GATE_X, 0, GATE_Z);
  const top = new THREE.Group();
  top.scale.set(0.3144, 0.267, 0.1395);
  top.position.y = 1.967;
  gate.add(top);
  roof(top, mats, 0);
  const timber = material(0x4b372b);
  const grain = material(0x5e4936);
  const apron = material(0x37352d);
  for (const x of [-GATE_POST_SPAN, GATE_POST_SPAN]) {
    box(gate, mats.lowerStone, x, 0.032, 0, 0.79, 0.065, 0.78).receiveShadow = true;
    box(gate, mats.stone, x, 0.15, 0, 0.76, 0.177, 0.76).receiveShadow = true;
    const post = mesh(gate, new THREE.CylinderGeometry(0.90, 1, 1, 24), timber, x, 1.88, 0, 0.17, 3.29, 0.17);
    post.castShadow = true;
    box(gate, grain, x, 3.39, 0, 0.48, 0.15, 0.51);
    box(gate, timber, x, 3.59, 0, 0.72, 0.17, 0.63);
    box(gate, grain, x, 3.73, 0, 0.87, 0.10, 0.66);
  }
  box(gate, timber, 0, 3.52, 0, 6.55, 0.30, 0.68);
  box(gate, grain, 0, 3.715, 0, 7.27, 0.11, 0.64);
  box(gate, apron, 0, 3.824, 0, 7.86, 0.10, 2.39);
  const gateRafters = [];
  for (let i = -16; i <= 16; i++) gateRafters.push([i * 0.233, 3.754, 0, 0.054, 0.072, 2.43]);
  batch(gate, boxGeometry, grain, gateRafters);
  box(gate, timber, 0, 3.24, 0.348, 2.18, 0.71, 0.09);
  box(gate, templeSign(renderer, '산사'), 0, 3.24, 0.397, 2.10, 0.65, 0.024);
}

function speckledStone(renderer, base, flecks) {
  return texture(renderer, 256, 256, (ctx, width, height) => {
    const random = randomGenerator(2377);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < 1400; i++) {
      const x = random() * width;
      const y = random() * height;
      const radius = random() * 7 + 0.48;
      ctx.fillStyle = flecks[i % flecks.length];
      ctx.beginPath();
      ctx.ellipse(x, y, radius, radius * (0.18 + random() * 0.57), random() * TAU, 0, TAU);
      ctx.fill();
    }
  });
}

function pagodaOrbit(parent, renderer) {
  const stone = material(0xffffff, { map: speckledStone(renderer, '#92968d', ['#343c392c', '#ddd6bc32', '#aab6a33e', '#595b4c32']), vertexColors: true });
  const paving = new THREE.Group();
  paving.position.set(PAGODA.x, 0, PAGODA.z);
  parent.add(paving);
  const inner = PAGODA.radius - PAGODA.width / 2;
  const outer = PAGODA.radius + PAGODA.width / 2;
  const seams = mesh(paving, new THREE.RingGeometry(inner - 0.028, outer + 0.028, 72), material(0x343830), 0, 0.016, 0, 1, 1, 1);
  seams.rotation.x = -Math.PI / 2;
  const positions = [];
  const colors = [];
  const uv = [];
  const indices = [];
  const brownShades = [0xb9b9aa, 0xb1b4a7, 0xc2c2b3, 0xaaa99e, 0xb7b0a0, 0xc0bfb5];
  const pieces = 48;
  for (let i = 0; i < pieces; i++) {
    const start = i * TAU / pieces + 0.0026;
    const stop = (i + 1) * TAU / pieces - 0.0026;
    const color = new THREE.Color(brownShades[(i * 13 + Math.floor(i / 5)) % brownShades.length]);
    for (const [radius, angle] of [[inner, start], [outer, start], [outer, stop], [inner, stop]]) {
      positions.push(radius * Math.cos(angle), 0.026, radius * Math.sin(angle));
      colors.push(color.r, color.g, color.b);
    }
    uv.push(0, 0, 0, 1, 1, 1, 1, 0);
    const a = i * 4;
    indices.push(a, a + 2, a + 1, a, a + 3, a + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  mesh(paving, geo, stone, 0, 0, 0, 1, 1, 1).receiveShadow = true;

  const pathMat = material(0xbebcaf, { map: stone.map });
  const start = PAGODA.x - outer + 0.18;
  const stop = BELL_APPROACH.x + 0.85;
  const count = Math.ceil((start - stop) / 0.61);
  const step = (start - stop) / count;
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const plate = mesh(parent, new THREE.PlaneGeometry(step - 0.024, 2.52), pathMat, start - (i + 0.5) * step, 0.022, PAGODA.z + (BELL_APPROACH.z - PAGODA.z) * t * 0.77, 1, 1, 1);
    plate.rotation.x = -Math.PI / 2;
    plate.receiveShadow = true;
  }
}

function pagoda(parent, mats, renderer) {
  const tower = new THREE.Group();
  tower.name = '탑돌이 석탑';
  tower.position.set(PAGODA.x, 0, PAGODA.z);
  parent.add(tower);
  const patina = speckledStone(renderer, '#c4c1ae', ['#54574e39', '#ede8cf37', '#848d7733', '#a0a19432']);
  const grey = material(0xcdcdc1, { map: patina });
  const moss = material(0x929789, { map: patina });
  const pale = material(0xebeadb, { map: patina });
  box(tower, grey, 0, 0.108, 0, 4.68, 0.216, 4.68).receiveShadow = true;
  box(tower, pale, 0, 0.248, 0, 4.48, 0.064, 4.48).castShadow = true;
  box(tower, grey, 0, 0.557, 0, 3.98, 0.554, 3.98);
  box(tower, pale, 0, 0.882, 0, 4.11, 0.096, 4.11);
  box(tower, moss, 0, 1.329, 0, 3.37, 0.798, 3.37);
  box(tower, pale, 0, 1.767, 0, 3.69, 0.086, 3.69);
  const lotusProfile = [];
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.099;
    lotusProfile.push([x, 1.30 + Math.cos(i * 0.36) * 0.036, 0.015, 0.058, 0.082, 0.014, 0, -i * 0.22]);
  }
  for (let facing = 0; facing < 4; facing++) {
    const relief = new THREE.Group();
    const angle = facing * TAU / 4;
    relief.position.set(Math.sin(angle) * 1.69, 0, Math.cos(angle) * 1.69);
    relief.rotation.y = angle;
    tower.add(relief);
    batch(relief, roundGeometry, grey, lotusProfile);
    box(relief, grey, 0, 1.221, 0.023, 0.69, 0.029, 0.032);
  }
  const tiers = [[1.81, 3.13, 3.7, 0.68], [3.81, 4.52, 2.90, 0.61], [5.13, 5.70, 2.20, 0.52]];
  const topGeometry = new THREE.CylinderGeometry(Math.SQRT1_2 * 0.45, Math.SQRT1_2, 1, 4);
  for (const [low, shoulder, width, rise] of tiers) {
    const tall = shoulder - low;
    box(tower, grey, 0, low + tall * 0.5, 0, width * 0.575, tall, width * 0.575).castShadow = true;
    for (const side of [-1, 1]) {
      for (const z of [-1, 1]) box(tower, pale, side * width * 0.279, low + tall * 0.5, z * width * 0.279, 0.064, tall, 0.064);
    }
    box(tower, moss, 0, shoulder + 0.052, 0, width * 0.91, 0.104, width * 0.91);
    box(tower, pale, 0, shoulder + 0.142, 0, width, 0.076, width);
    const roofFace = mesh(tower, topGeometry, grey, 0, shoulder + 0.18 + (rise - 0.18) * 0.5, 0, width, rise - 0.18, width);
    roofFace.rotation.y = Math.PI / 4;
    roofFace.receiveShadow = true;
  }
  cylinder(tower, moss, 0, 6.28, 0, 0.30, 0.17);
  sphere(tower, pale, 0, 6.54, 0, 0.19, 0.202, 0.19);
  sphere(tower, grey, 0, 6.80, 0, 0.128, 0.15, 0.128);
  sphere(tower, mats.lowerStone, 0, 7.026, 0, 0.09, 0.144, 0.09);
  return tower;
}

function sidePavilion(parent, mats) {
  const pavilion = new THREE.Group();
  pavilion.position.set(12.1, 0, 1.1);
  pavilion.rotation.y = -0.11;
  parent.add(pavilion);
  box(pavilion, mats.stone, 0, 0.18, 0, 7.35, 0.36, 6.76).receiveShadow = true;
  box(pavilion, mats.wood, 0, 0.39, 0, 7.18, 0.17, 6.58).receiveShadow = true;
  for (const x of [-3.1, 3.1]) {
    for (const z of [-2.68, 2.68]) {
      cylinder(pavilion, mats.stone, x, 0.55, z, 0.30, 0.18);
      cylinder(pavilion, mats.red, x, 2.13, z, 0.23, 3.16).castShadow = true;
      box(pavilion, mats.green, x, 3.63, z, 0.63, 0.26, 0.65);
    }
  }
  for (const z of [-2.68, 2.68]) {
    box(pavilion, mats.green, 0, 3.61, z, 7, 0.34, 0.37);
    for (const x of [-2, 0, 2]) box(pavilion, mats.pattern, x, 3.61, z + 0.20, 1.97, 0.27, 0.03);
  }
  for (const x of [-3.13, 3.13]) box(pavilion, mats.green, x, 3.62, 0, 0.39, 0.35, 5.6);
  box(pavilion, mats.ceiling, 0, 3.84, 0, 7.7, 0.24, 7.1);
  const top = new THREE.Group();
  top.scale.set(0.318, 0.54, 0.42);
  top.position.y = 0.05;
  pavilion.add(top);
  roof(top, mats, 0);
}

function bellHipRoof(parent) {
  const tiles = material(0x303634, { side: THREE.DoubleSide });
  const raised = material(0x3a423f);
  const ridge = material(0x2e3330);
  const across = 3.04;
  const depth = 2.60;
  const ridgeHalf = 1.39;
  const ribs = [];
  for (let face = 0; face < 4; face++) {
    const long = face < 2;
    const side = face % 2 === 0 ? -1 : 1;
    const columns = long ? 28 : 19;
    const rows = 8;
    const point = (u, t) => {
      const corner = Math.pow(Math.abs(u), 9) * 0.19 * Math.pow(1 - t, 3);
      const y = 4.13 + 1.23 * Math.pow(t, 1.22) + corner;
      const lowX = long ? u * across : side * across;
      const lowZ = long ? side * depth : u * depth;
      const highX = long ? u * ridgeHalf : side * ridgeHalf;
      return [THREE.MathUtils.lerp(lowX, highX, t), y, lowZ * (1 - t)];
    };
    const vertices = [];
    const faces = [];
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= columns; i++) {
        vertices.push(...point(i * 2 / columns - 1, j / rows));
        if (!(i && j)) continue;
        const q = j * (columns + 1) + i;
        faces.push(q - columns - 2, q - columns - 1, q, q - columns - 2, q, q - 1);
      }
    }
    const roofFace = new THREE.BufferGeometry();
    roofFace.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    roofFace.setIndex(faces);
    roofFace.computeVertexNormals();
    mesh(parent, roofFace, tiles, 0, 0, 0, 1, 1, 1).castShadow = true;
    const stripes = long ? 52 : 35;
    for (let i = 0; i < stripes; i++) {
      const u = 2 * (i + 0.5) / stripes - 1;
      const knots = Array.from({ length: 7 }, (_, j) => {
        const [x, y, z] = point(u, j / 6);
        return new THREE.Vector3(x, y + 0.032, z);
      });
      ribs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(knots), 7, 0.022, 5, false));
    }
    const edge = Array.from({ length: 11 }, (_, i) => point(i / 5 - 1, 0));
    tube(parent, ridge, edge, 0.062, 17, 8);
  }
  mergeMesh(parent, ribs, raised);
  for (const side of [-1, 1]) {
    for (const direction of [-1, 1]) {
      tube(parent, ridge, [[side * ridgeHalf, 5.40, 0], [side * 2.16, 4.69, direction * 1.35], [side * across, 4.35, direction * depth]], 0.052, 15);
    }
  }
  tube(parent, ridge, [[-1.46, 5.43, 0], [-0.96, 5.42, 0], [0.96, 5.42, 0], [1.46, 5.43, 0]], 0.083, 16);
}

function bellPavilion(parent, renderer) {
  const pavilion = new THREE.Group();
  pavilion.name = '범종각';
  pavilion.position.set(BELL_PAVILION.x, 0, BELL_PAVILION.z);
  parent.add(pavilion);
  const walnut = material(0x49362a);
  const beamWood = material(0x5d4635);
  const baseMap = speckledStone(renderer, '#898c83', ['#40454135', '#c0baa436', '#7c887b3a', '#373e3733']);
  const stone = material(0x9a9c96, { map: baseMap });
  const darkStone = material(0x787b76, { map: baseMap });
  box(pavilion, darkStone, 0, 0.069, 0, 5.74, 0.138, 4.81).receiveShadow = true;
  box(pavilion, stone, 0, 0.169, 0, 5.45, 0.087, 4.47).receiveShadow = true;
  box(pavilion, stone, 0, 0.277, 0, 5.16, 0.130, 4.20).receiveShadow = true;
  for (const x of [-2.13, 2.13]) {
    for (const z of [-1.69, 1.69]) {
      cylinder(pavilion, darkStone, x, 0.405, z, 0.308, 0.15);
      cylinder(pavilion, stone, x, 0.465, z, 0.273, 0.113);
      const post = mesh(pavilion, new THREE.CylinderGeometry(0.88, 1, 1, 20), walnut, x, 2.17, z, 0.184, 3.36, 0.184);
      post.castShadow = true;
      box(pavilion, beamWood, x, 3.86, z, 0.62, 0.22, 0.59);
    }
    box(pavilion, walnut, x, 3.98, 0, 0.34, 0.30, 4.16);
  }
  for (const z of [-1.69, 1.69]) {
    box(pavilion, walnut, 0, 3.91, z, 5.07, 0.31, 0.33);
    box(pavilion, beamWood, 0, 4.06, z, 5.64, 0.12, 0.235);
  }
  box(pavilion, walnut, 0, 3.78, -0.13, 5.10, 0.22, 0.32);
  const rafters = [];
  for (let i = -13; i <= 13; i++) rafters.push([i * 0.205, 4.062, 0, 0.081, 0.095, 5.12]);
  batch(pavilion, boxGeometry, beamWood, rafters);
  bellHipRoof(pavilion);

  const patina = material(0x657666, { metalness: 0.33, roughness: 0.69 });
  const tarnish = material(0x536456, { metalness: 0.42, roughness: 0.72 });
  const trim = material(0x938460, { metalness: 0.28, roughness: 0.67 });
  const brass = new THREE.Group();
  brass.name = '범종';
  brass.position.set(-0.46, 3.38, -0.12);
  pavilion.add(brass);
  const profile = [[0.697, 0], [0.749, 0], [0.767, 0.032], [0.754, 0.105], [0.720, 0.26], [0.692, 0.51], [0.646, 0.89], [0.602, 1.22], [0.550, 1.42], [0.477, 1.57], [0.368, 1.72], [0.228, 1.801], [0.05, 1.82], [0.05, 1.77], [0.228, 1.75], [0.351, 1.68], [0.427, 1.56], [0.527, 1.34], [0.572, 1.12], [0.622, 0.80], [0.654, 0.42], [0.675, 0.13], [0.697, 0]];
  const geometry = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 56);
  const body = mesh(brass, geometry, patina, 0, -2.16, 0, 1, 1, 1);
  body.castShadow = true;
  body.receiveShadow = true;
  for (const [y, radius, depth] of [[0.043, 0.755, 0.026], [0.128, 0.746, 0.012], [1.180, 0.608, 0.013], [1.254, 0.591, 0.020], [1.522, 0.502, 0.018]]) {
    const band = mesh(brass, new THREE.TorusGeometry(radius, depth, 7, 56), trim, 0, y - 2.16, 0, 1, 1, 1);
    band.rotation.x = Math.PI / 2;
  }
  const bosses = [];
  for (let cluster = 0; cluster < 4; cluster++) {
    const facing = TAU * cluster / 4 + 0.27;
    for (let row = 0; row < 3; row++) {
      for (const offset of [-0.172, 0, 0.172]) {
        const angle = facing + offset;
        const radius = 0.619 - row * 0.024;
        bosses.push([radius * Math.sin(angle), -0.986 + row * 0.105, radius * Math.cos(angle), 0.035, 0.033, 0.025, angle]);
      }
    }
  }
  batch(brass, roundGeometry, trim, bosses);
  sphere(brass, tarnish, 0, -0.340, 0, 0.168, 0.105, 0.158);
  mesh(brass, new THREE.TorusGeometry(0.10, 0.036, 8, 19), trim, 0, -0.213, 0, 1, 1, 1);
  beamBetween(pavilion, trim, [-0.46, 3.24, -0.12], [-0.46, 3.75, -0.12], 0.024);

  const striker = new THREE.Group();
  striker.name = '당목';
  striker.position.set(1.255, 3.65, -0.12);
  pavilion.add(striker);
  const distance = 1.88;
  const rope = material(0xad9065);
  const iron = material(0x373a34);
  for (const x of [-0.482, 0.482]) beamBetween(striker, rope, [x, 0, 0], [x, -distance, 0], 0.015);
  const wood = mesh(striker, new THREE.CylinderGeometry(0.145, 0.167, 1.56, 23), walnut, 0, -distance, 0, 1, 1, 1);
  wood.rotation.z = Math.PI / 2;
  wood.castShadow = true;
  for (const x of [-0.790, 0.790]) {
    cylinder(striker, beamWood, x, -distance, 0, 0.165, 0.040).rotation.z = Math.PI / 2;
    cylinder(striker, rope, x * 1.028, -distance, 0, 0.137, 0.016).rotation.z = Math.PI / 2;
  }
  for (const x of [-0.64, -0.480, 0.480, 0.64]) cylinder(striker, iron, x, -distance, 0, 0.167, 0.059).rotation.z = Math.PI / 2;

  const paper = material(0xdecba2, { emissive: 0x96836a, emissiveIntensity: 0.20 });
  for (const x of [-1.44, 1.44]) {
    box(pavilion, darkStone, x, 0.068, 3.02, 0.72, 0.137, 0.69);
    box(pavilion, walnut, x, 0.332, 3.02, 0.58, 0.423, 0.53);
    box(pavilion, paper, x, 0.342, 3.29, 0.42, 0.294, 0.017);
    for (const dx of [-0.104, 0.104]) box(pavilion, walnut, x + dx, 0.342, 3.307, 0.024, 0.322, 0.035);
    for (const side of [-1, 1]) box(pavilion, paper, x + side * 0.295, 0.342, 3.02, 0.017, 0.283, 0.35);
    box(pavilion, walnut, x, 0.572, 3.02, 0.69, 0.093, 0.63);
  }
  return { pavilion, brass, striker };
}

function animateBell(bell, elapsed) {
  if (elapsed < 0 || elapsed >= 3.6) {
    bell.striker.rotation.z = 0;
    bell.brass.rotation.z = 0;
    return;
  }
  const smooth = THREE.MathUtils.smoothstep;
  if (elapsed < 0.22) bell.striker.rotation.z = 0.11 * smooth(elapsed, 0, 0.22);
  else if (elapsed < 0.5) bell.striker.rotation.z = THREE.MathUtils.lerp(0.11, -0.079, smooth(elapsed, 0.22, 0.5));
  else {
    const recoil = elapsed - 0.5;
    bell.striker.rotation.z = -0.079 * Math.exp(-1.53 * recoil) * Math.cos(recoil * 6.8);
  }
  const resonance = Math.max(0, elapsed - 0.5);
  bell.brass.rotation.z = -0.017 * Math.sin(resonance * 13) * Math.exp(-2.0 * resonance);
}

function autumnMaples(parent, blockers) {
  const random = randomGenerator(1189);
  const branches = material(0x665442);
  const leafMaterial = material(0xffffff, { flatShading: true });
  const branchesGeometry = new THREE.CylinderGeometry(0.55, 1, 1, 7);
  const leaves = [];
  const tuft = [];
  const placements = [
    [13.2, 23.0, 7.7, 0xe39724], [-17.9, 22.68, 6.1, 0xbe4b24], [-13.7, 2.0, 7.1, 0x987c48],
    [16.6, 4.9, 6.8, 0x9d7749], [-17.2, 18.9, 6.4, 0xca9148], [17.1, 30.4, 8.2, 0xb36d44],
    [-13.8, -29.6, 7.9, 0xbd432b], [6.9, -30.4, 7.7, 0xb7482d], [10.7, -34.8, 9.2, 0xbc6936]
  ];
  for (const [mapleX, z, h, color] of placements) {
    const x = cafeSightlineX(mapleX, z);
    if (clearWaterScenery(x, z, 1) || nearShelterCanopy(x, z)) continue;
    blockers.tree(x, z, h, h * .26);
    const bend = (random() - 0.5) * 0.65;
    beamBetween(parent, branches, [x, 0, z], [x + bend * 0.55, h * 0.48, z - 0.13], 0.14 + h * 0.028, branchesGeometry).castShadow = true;
    beamBetween(parent, branches, [x + bend * 0.55, h * 0.45, z - 0.13], [x + bend, h * 0.72, z - 0.27], 0.139, branchesGeometry).castShadow = true;
    for (let branch = 0; branch < 10; branch++) {
      const angle = branch * 2.399 + random() * 0.33;
      const spread = h * (0.06 + random() * 0.32);
      const y = h * (0.64 + 0.33 * (1 - spread / (h * 0.39)));
      const sx = x + bend + Math.cos(angle) * spread;
      const sz = z + Math.sin(angle) * spread;
      beamBetween(parent, branches, [x + bend, h * (0.4 + random() * 0.28), z - 0.16], [sx, y, sz], 0.049 + random() * 0.039, branchesGeometry);
      for (let i = 0; i < 9; i++) {
        const size = h * (0.048 + random() * 0.062);
        const tint = new THREE.Color(color).lerp(new THREE.Color(0xf7a846), random() * 0.26).multiplyScalar(0.80 + random() * 0.31);
        leaves.push([sx + (random() - 0.5) * 1.82, y + (random() - 0.5) * 1.25, sz + (random() - 0.5) * 1.75, size * 1.56, size * 0.75, size * 1.2, random() * TAU, (random() - 0.5) * 0.74, tint]);
      }
    }
  }
  for (let i = 0; i < 335; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (10.99 + random() * 2.38);
    const z = 3.3 + random() * 33;
    const scale = 0.09 + random() * 0.32;
    const tint = [0x887944, 0xb1a261, 0xb2a06f, 0x9d9055, 0xc1ae75][i % 5];
    for (let j = -1; j < 2; j++) {
      const blade = [x + j * 0.05, scale * 0.44, z + random() * 0.13, 0.013 + random() * 0.017, scale, 0.025, random() * TAU, j * 0.48, tint];
      if (!inCafeApron(blade[0], blade[2]) && !onPagodaPaving(blade[0], blade[2]) && !clearWaterScenery(blade[0], blade[2], 0.4)) tuft.push(blade);
    }
  }
  batch(parent, lowSphere, leafMaterial, leaves, true);
  batch(parent, new THREE.ConeGeometry(1, 1, 4), material(0xffffff), tuft);
}

function entryFoliage(parent, blockers) {
  const trees = [
    { x: -4.92, z: 12.7, height: 6.0, spread: 3.76, lean: {x:1.33,z:.22}, palette: 'amber', density: 1.08 },
    { x: 8.35, z: 13.65, height: 5.9, spread: 3.51, lean: {x:-1.25,z:.26}, palette: 'scarlet', density: 1.12 },
    { x: 17.3, z: -7.75, height: 7.4, spread: 3.2, lean: {x:-.36,z:-.45}, palette: 'scarlet', density: .71 },
    { x: 13.0, z: -23.8, height: 6.6, spread: 2.9, lean: {x:.53,z:.17}, palette: 'amber', density: .68 },
    { x: -13.6, z: 5.15, height: 9.25, spread: 3.63, lean: { x: -0.70, z: -0.24 }, palette: 'scarlet', density: 1.18 },
    { x: -20.5, z: 6.15, height: 8.3, spread: 3.91, lean: { x: 0.24, z: 0.56 }, palette: 'ochre', density: 1.20 },
    { x: -19.4, z: -1.20, height: 9.8, spread: 4.26, lean: { x: 0.70, z: -0.35 }, palette: 'amber', density: 1.01 },
    { x: -14.6, z: -2.70, height: 8.75, spread: 3.45, lean: { x: -0.25, z: -0.33 }, palette: 'scarlet', density: 1.10 },
    { x: -9.65, z: 4.95, height: 7.30, spread: 3.14, lean: { x: 0.38, z: -0.33 }, palette: 'amber', density: 0.96 },
    { x: 12.00, z: 10.40, height: 8.35, spread: 3.52, lean: { x: 0.33, z: -0.42 }, palette: 'pale', density: 1.12 },
    { x: 16.45, z: 7.15, height: 8.90, spread: 3.34, lean: { x: -0.36, z: -0.46 }, palette: 'gold', density: 1.02 },
  ];
  for (const tree of trees) blockers.tree(tree.x, tree.z, tree.height, tree.spread * .67);
  parent.add(buildAutumnFoliage(THREE, trees, { seed: 782665, leafShadows: false }));
  // Windrows of maple leaves pick out the path edge at the visitor's feet.
  const maple = new THREE.Shape();
  const lobes = [[0,1],[-.13,.41],[-.48,.64],[-.39,.28],[-.83,.38],[-.63,.08],[-.9,-.04],[-.22,-.28],[-.06,-.21],[0,-.81],[.055,-.21],[.25,-.27],[.82,-.04],[.60,.07],[.80,.35],[.39,.25],[.47,.65],[.12,.43]];
  lobes.forEach(([x,y],index) => index ? maple.lineTo(x,y) : maple.moveTo(x,y));
  maple.closePath();
  const leaf = new THREE.ShapeGeometry(maple);
  leaf.rotateX(-Math.PI / 2);
  const leaves = [], random = randomGenerator(16407);
  for (let i = 0; i < 465; i++) {
    const z = 5.25 + random() * 30, [left, right] = approachEdges(z);
    const across = random() ** 2.6 * .5;
    const x = THREE.MathUtils.lerp(left, right, i % 2 ? across : 1 - across);
    const size = .043 + random() * .059;
    const tint = [0xb25e34,0xbd7d40,0xaf4930,0xc79142,0x9e633a][i % 5];
    leaves.push([x,.022 + random() * .004,z,size,1,size,random()*TAU,0,tint]);
  }
  batch(parent, leaf, material(0xffffff), leaves);
}

function coffeePalette() {
  return {
    cup: material(0xe8ded0), sleeve: material(0x745642), lid: material(0xaf9e88), aperture: material(0x312923)
  };
}

function coffeeCup(parent, mats, withLid = true) {
  const cup = new THREE.Group();
  parent.add(cup);
  mesh(cup, coffeeCupGeometry, mats.cup, 0, 0.096, 0, 0.086, 0.192, 0.086);
  cylinder(cup, mats.sleeve, 0, 0.084, 0, 0.078, 0.085);
  cylinder(cup, withLid ? mats.lid : mats.cup, 0, 0.191, 0, 0.091, 0.019);
  cylinder(cup, mats.aperture, 0, 0.204, withLid ? 0.054 : 0, withLid ? 0.016 : 0.071, 0.006, withLid ? 0.008 : 0.071);
  return cup;
}

function cafeNameplate(renderer) {
  const map = texture(renderer, 512, 96, (ctx, width, height) => {
    const shade = ctx.createLinearGradient(0, 0, 0, height);
    shade.addColorStop(0, '#493428');
    shade.addColorStop(1, '#33271f');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#e4d5b1';
    ctx.font = '600 52px "Malgun Gothic", "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CAFE25 산사점', width / 2, height / 2);
  });
  return material(0xffffff, { map, roughness: 0.91 });
}

function createCafeCat(cafe) {
  const cream = material(0xeee2c9);
  const orange = material(0xc6864d);
  const charcoal = material(0x45413a);
  const innerEar = material(0xa97762);
  const eye = material(0x242420);
  const apron = material(0x42677a);
  const base = new THREE.Group();
  base.position.set(1.35, 1.105, 0.36);
  base.rotation.y = -0.15;
  cafe.add(base);
  sphere(base, cream, 0, 0.213, 0, 0.188, 0.231, 0.156);
  sphere(base, charcoal, -0.14, 0.241, -0.041, 0.054, 0.144, 0.121);
  sphere(base, orange, 0.116, 0.145, 0.016, 0.064, 0.089, 0.113);
  sphere(base, apron, 0, 0.225, 0.131, 0.138, 0.151, 0.044);
  box(base, cream, 0.042, 0.276, 0.173, 0.063, 0.025, 0.009);
  for (const side of [-1, 1]) {
    sphere(base, cream, side * 0.084, 0.046, 0.116, 0.066, 0.052, 0.107);
    beamBetween(base, apron, [side * 0.103, 0.285, 0.118], [side * 0.099, 0.414, 0.077], 0.017);
  }
  const head = new THREE.Group();
  head.position.y = 0.458;
  base.add(head);
  sphere(head, cream, 0, 0, 0.029, 0.185, 0.143, 0.148);
  sphere(head, orange, -0.102, 0.078, 0.105, 0.080, 0.075, 0.053);
  sphere(head, charcoal, 0.124, 0.079, 0.088, 0.056, 0.078, 0.056);
  const earOuter = new THREE.ConeGeometry(1, 1, 4);
  for (const side of [-1, 1]) {
    const ear = mesh(head, earOuter, side < 0 ? orange : charcoal, side * 0.135, 0.132, 0.018, 0.079, 0.166, 0.057);
    ear.rotation.set(-0.13, Math.PI / 4, side * -0.25);
    const inner = mesh(head, earOuter, innerEar, side * 0.137, 0.143, 0.048, 0.043, 0.104, 0.021);
    inner.rotation.copy(ear.rotation);
    sphere(head, eye, side * 0.071, 0.016, 0.16, 0.023, 0.027, 0.013);
    sphere(head, cream, side * 0.039, -0.038, 0.164, 0.042, 0.035, 0.025);
    for (let j = 0; j < 3; j++) {
      beamBetween(head, charcoal, [side * 0.082, -0.039, 0.165], [side * 0.169, -0.016 - j * 0.024, 0.168], 0.0025);
    }
  }
  sphere(head, innerEar, 0, -0.009, 0.179, 0.028, 0.015, 0.019);
  const tail = new THREE.Group();
  tail.position.set(0.119, 0.104, -0.092);
  base.add(tail);
  tube(tail, orange, [[0, 0, 0], [0.129, 0.006, -0.055], [0.22, 0.048, -0.049], [0.253, 0.081, 0.026]], 0.043, 12);
  sphere(tail, charcoal, 0.25, 0.082, 0.029, 0.043, 0.045, 0.045);
  return { head, tail };
}

function createCafe(garden, renderer, mats) {
  const cafe = new THREE.Group();
  cafe.position.set(CAFE_ORIGIN.x, 0, CAFE_ORIGIN.z);
  cafe.rotation.y = CAFE_ORIGIN.yaw;
  garden.add(cafe);
  const timber = material(0x4e3326);
  const boards = material(0x69503b);
  const stone = material(0xaaada2);
  const machine = material(0x242726, { roughness: 0.6 });
  const steel = material(0x888a80, { metalness: 0.31, roughness: 0.49 });
  const roofMat = material(0x262c2a);
  const roofTrim = material(0x3c423d);
  box(cafe, mats.lowerStone, 0, 0.07, 0.52, 4.73, 0.16, 4.66).receiveShadow = true;
  box(cafe, timber, 0, 0.208, 0.52, 4.56, 0.146, 4.66).receiveShadow = true;
  box(cafe, mats.lowerStone, 0, 0.075, 3.005, 4.56, 0.15, 0.31).receiveShadow = true;
  const deck = [];
  const plankColors = [0x4a362a, 0x533b2b, 0x574131, 0x614937, 0x4b3629];
  for (let i = 0; i < 20; i++) {
    deck.push([0, 0.283, -1.694 + i * 0.233, 4.56, 0.034, 0.226, 0, 0, plankColors[i % plankColors.length]]);
  }
  batch(cafe, boxGeometry, material(0xffffff), deck).receiveShadow = true;
  for (const x of [-1.93, 1.93]) {
    for (const z of [-1.28, 1.31]) {
      box(cafe, mats.lowerStone, x, 0.31, z, 0.38, 0.19, 0.37);
      box(cafe, timber, x, 1.62, z, 0.22, 2.76, 0.23).castShadow = true;
    }
    box(cafe, timber, x, 2.82, 0.02, 0.27, 0.27, 2.87);
    box(cafe, boards, x, 0.65, -0.06, 0.13, 0.68, 2.55);
  }
  box(cafe, boards, 0, 1.38, -1.291, 3.69, 2.24, 0.15);
  for (let i = -9; i <= 9; i++) {
    box(cafe, timber, i * 0.19, 1.44, -1.193, 0.035, 2.16, 0.034);
  }
  for (const z of [-1.31, 1.33]) {
    box(cafe, timber, 0, 2.78, z, 4.32, 0.35, 0.27);
    box(cafe, boards, 0, 2.95, z, 4.60, 0.11, 0.30);
  }
  box(cafe, cafeNameplate(renderer), 0, 2.78, 1.473, 2.38, 0.27, 0.018);
  for (const side of [-1, 1]) {
    const slope = new THREE.Group();
    slope.position.set(0, 3.20, side * 0.96);
    slope.rotation.x = side * 0.22;
    cafe.add(slope);
    box(slope, roofMat, 0, 0, 0, 4.88, 0.12, 2.11).castShadow = true;
    const ribs = [];
    for (let i = -16; i <= 16; i++) ribs.push([i * 0.145, 0.073, 0, 0.026, 0.034, 2.11]);
    batch(slope, boxGeometry, roofTrim, ribs);
  }
  box(cafe, roofTrim, 0, 3.461, 0, 4.99, 0.13, 0.19);
  box(cafe, timber, 0, 0.67, 0.64, 3.62, 0.79, 0.71);
  for (let i = -8; i <= 8; i++) box(cafe, boards, i * 0.205, 0.655, 1.002, 0.18, 0.71, 0.028);
  box(cafe, stone, 0, 1.075, 0.64, 3.89, 0.112, 0.81).receiveShadow = true;

  const brewer = new THREE.Group();
  brewer.position.set(-0.57, 1.13, 0.50);
  cafe.add(brewer);
  box(brewer, machine, 0, 0.363, -0.03, 0.68, 0.725, 0.46);
  box(brewer, machine, 0, 0.63, 0.17, 0.68, 0.19, 0.46).castShadow = true;
  box(brewer, steel, 0, 0.07, 0.21, 0.70, 0.058, 0.48);
  box(brewer, machine, 0, 0.02, 0.21, 0.73, 0.045, 0.50);
  box(brewer, material(0x839a87, { emissive: 0x3b5445, emissiveIntensity: 0.31 }), 0, 0.625, 0.41, 0.245, 0.089, 0.012);
  for (const side of [-1, 1]) {
    cylinder(brewer, steel, side * 0.127, 0.506, 0.281, 0.032, 0.108);
    sphere(brewer, mats.ivory, side * 0.215, 0.625, 0.403, 0.022, 0.021, 0.017);
  }
  for (let i = -6; i <= 6; i++) box(brewer, machine, i * 0.047, 0.104, 0.207, 0.014, 0.012, 0.428);

  const cups = coffeePalette();
  box(cafe, mats.panel, -1.36, 1.146, 0.713, 0.67, 0.025, 0.43);
  for (const [x, z, quantity] of [[-1.46, 0.72, 3], [-1.24, 0.72, 2]]) {
    const stack = coffeeCup(cafe, cups, false);
    stack.position.set(x, 1.158, z);
    for (let i = 1; i < quantity; i++) {
      cylinder(stack, cups.cup, 0, 0.192 + i * 0.024, 0, 0.089, 0.018);
      cylinder(stack, cups.aperture, 0, 0.202 + i * 0.024, 0, 0.071, 0.004);
    }
  }
  box(cafe, mats.panel, 0.46, 1.147, 0.753, 0.81, 0.023, 0.46);
  const stock = [];
  for (let i = 0; i < 8; i++) {
    const cup = coffeeCup(cafe, cups);
    cup.position.set(0.17 + i % 4 * 0.190, 1.162, 0.646 + Math.floor(i / 4) * 0.192);
    cup.visible = false;
    stock.push(cup);
  }
  const cat = createCafeCat(cafe);
  return { cat, stock };
}

function constructionSign(renderer) {
  const map = texture(renderer, 512, 192, (ctx, width, height) => {
    ctx.fillStyle = '#e8e4cb';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#536854';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, width - 20, height - 20);
    ctx.lineWidth = 2;
    ctx.strokeRect(17, 17, width - 34, height - 34);
    ctx.fillStyle = '#394a3b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 66px "Malgun Gothic", "Noto Sans KR", sans-serif';
    ctx.fillText('공사 중', width * 0.5, height * 0.44);
    ctx.font = '600 26px "Malgun Gothic", "Noto Sans KR", sans-serif';
    ctx.fillText('관계자 외 출입 금지', width * 0.5, height * 0.75);
  });
  return material(0xffffff, { map });
}

function constructionTiles(parent, x, y, z, slate, timber) {
  const pile = new THREE.Group();
  pile.position.set(x, y, z);
  parent.add(pile);
  for (const offset of [-0.67, 0, 0.67]) box(pile, timber, offset, 0.055, 0, 0.13, 0.11, 1.08);
  for (const offset of [-0.31, 0.30]) box(pile, timber, 0, 0.12, offset, 1.72, 0.10, 0.16);
  for (let col = -1; col <= 1; col++) {
    for (let layer = 0; layer < (col === 0 ? 4 : 3); layer++) {
      const tile = mesh(pile, workTileGeometry, slate, col * 0.50, 0.17 + layer * 0.072, -layer * 0.031, 0.94, 1, 1.07);
      tile.rotation.y = -col * 0.022 + 0.018 * layer;
    }
  }
}

function constructionHelmet(parent, paint, brim) {
  const helmet = new THREE.Group();
  parent.add(helmet);
  mesh(helmet, helmetGeometry, paint, 0, 0.014, -0.012, 0.305, 0.181, 0.264);
  cylinder(helmet, brim, 0, 0.010, 0.012, 0.333, 0.035, 0.297);
  sphere(helmet, paint, 0, 0.014, 0.205, 0.234, 0.018, 0.136);
  box(helmet, paint, 0, 0.174, -0.029, 0.049, 0.041, 0.152);
  return helmet;
}

function createConstruction(garden, renderer, mats) {
  const work = new THREE.Group();
  work.position.set(WORK_BLOCK.x, 0, WORK_BLOCK.z);
  garden.add(work);
  const plank = material(0xc2ab83);
  const cedar = material(0x685540);
  const plaster = material(0xd2c5a9);
  const slate = material(0x435663);
  const roofEdge = material(0x344651);
  const fence = material(0x516a76);
  const steel = material(0x8a9b9d);
  const grid = material(0x849399);
  const hazard = material(0xc4a250);
  const gravel = material(0xa39777, { roughness: 1 });
  const gravelApron = mesh(work, new THREE.CircleGeometry(1, 40), gravel, 0, -0.023, 0.90, 9.65, 7.85, 1);
  gravelApron.rotation.x = -Math.PI / 2;

  box(work, mats.lowerStone, 0, 0.22, -0.26, 9.65, 0.44, 6.0).receiveShadow = true;
  box(work, plaster, 0, 2.21, -2.82, 8.70, 3.67, 0.24);
  box(work, plaster, -4.21, 2.21, -0.08, 0.23, 3.67, 5.52);
  box(work, plaster, -0.42, 2.21, 2.62, 3.46, 3.67, 0.19);
  box(work, plaster, -3.93, 2.21, 2.62, 0.55, 3.67, 0.19);
  box(work, cedar, -2.46, 3.96, 2.64, 2.31, 0.29, 0.30);
  box(work, cedar, -2.47, 0.56, 2.61, 2.33, 0.23, 0.44);
  for (const x of [-4.38, -3.55, -1.42, 1.45, 4.38]) {
    box(work, cedar, x, 2.21, 2.64, 0.24, 3.65, 0.27).castShadow = true;
  }
  for (const x of [-4.38, -1.41, 1.48, 4.36]) box(work, cedar, x, 2.22, -2.90, 0.24, 3.63, 0.24);
  for (const z of [-2.89, 2.66]) {
    box(work, cedar, 0, 4.07, z, 9.26, 0.31, 0.31).castShadow = true;
    box(work, plank, 0, 4.29, z, 9.52, 0.19, 0.48);
  }
  box(work, plank, 0, 4.29, 0, 9.51, 0.24, 0.23);
  box(work, cedar, 0, 1.93, -2.68, 8.62, 0.11, 0.12);
  for (const x of [-3.21, -0.82, 0.04, 0.93]) box(work, cedar, x, 2.28, 2.73, 0.067, 3.41, 0.052);
  for (const y of [1.01, 2.20, 3.29]) box(work, cedar, -0.45, y, 2.72, 3.34, 0.072, 0.047);
  box(work, mats.stone, -2.51, 0.16, 3.0, 2.41, 0.32, 0.43);

  const roofSections = [];
  function tileRoof(panel, center, width) {
    box(panel, slate, center, 0.088, 0, width, 0.127, 3.79).castShadow = true;
    const seams = [];
    for (let x = center - width / 2 + 0.10; x < center + width / 2; x += 0.21) seams.push([x, 0.159, 0, 0.052, 0.071, 3.79]);
    batch(panel, boxGeometry, roofEdge, seams);
  }
  for (const side of [-1, 1]) {
    const slope = new THREE.Group();
    slope.position.set(0, 5.01, side * 1.69);
    slope.rotation.x = side * 0.328;
    work.add(slope);
    const frames = [];
    for (let i = -20; i <= 20; i++) frames.push([i * 0.23, -0.044, 0, 0.115, 0.17, 3.72]);
    batch(slope, boxGeometry, plank, frames);
    const width = side > 0 ? 5.65 : 9.62;
    const startX = side > 0 ? -1.96 : 0;
    tileRoof(slope, startX, width);
    if (side > 0) {
      for (let i = 0; i < 5; i++) {
        const section = new THREE.Group();
        section.visible = false;
        slope.add(section);
        tileRoof(section, 0.865 + (i + 0.5) * 0.788, 0.788);
        roofSections.push(section);
      }
    }
    box(slope, cedar, 0, -0.06, side * 1.858, 9.73, 0.129, 0.13);
  }
  box(work, roofEdge, -0.18, 5.69, 0, 9.58, 0.20, 0.28);

  for (const x of [1.74, 4.55, 6.14]) {
    for (const z of [0.66, 3.18]) {
      cylinder(work, steel, x, 2.42, z, 0.071, 4.85);
      box(work, roofEdge, x, 0.06, z, 0.24, 0.10, 0.24);
    }
    for (const y of [0.66, 2.41, 4.30]) beamBetween(work, steel, [x, y, 0.61], [x, y, 3.24], 0.045);
  }
  for (const z of [0.68, 3.19]) {
    for (const y of [0.66, 2.41, 4.30]) beamBetween(work, steel, [1.70, y, z], [6.23, y, z], 0.052);
    beamBetween(work, steel, [1.74, 0.74, z], [4.55, 2.45, z], 0.048);
    beamBetween(work, steel, [1.74, 2.42, z], [4.55, 4.32, z], 0.048);
    beamBetween(work, steel, [4.55, 0.74, z], [6.14, 2.42, z], 0.048);
    beamBetween(work, steel, [6.14, 2.42, z], [4.55, 4.32, z], 0.048);
  }
  for (let i = 0; i < 7; i++) box(work, plank, 3.94, 2.46, 0.91 + i * 0.317, 4.33, 0.085, 0.295);

  const rods = [];
  const stripe = [];
  for (let p = -3; p <= 3; p++) {
    const x = p * 2.10;
    for (const dx of [-1.03, 1.03]) box(work, fence, x + dx, 1.09, 4.70, 0.10, 2.02, 0.16);
    box(work, fence, x, 0.60, 4.70, 2.05, 0.98, 0.079);
    for (const y of [0.27, 1.06, 2.08]) box(work, fence, x, y, 4.70, 2.07, 0.10, 0.14);
    for (let i = -4; i <= 4; i++) rods.push([x + i * 0.228, 1.58, 4.714, 0.019, 0.99, 0.023]);
    for (let i = 0; i < 5; i++) rods.push([x, 1.13 + i * 0.206, 4.712, 2.01, 0.021, 0.025]);
    box(work, roofEdge, x, 0.44, 4.751, 2.04, 0.128, 0.014);
    for (let i = -4; i <= 4; i++) stripe.push([x + i * 0.217, 0.44, 4.766, 0.087, 0.135, 0.019, 0, -0.45]);
  }
  batch(work, boxGeometry, grid, rods);
  batch(work, boxGeometry, hazard, stripe);
  box(work, roofEdge, 0, 1.63, 4.792, 3.05, 1.12, 0.075);
  box(work, constructionSign(renderer), 0, 1.63, 4.841, 2.93, 1.02, 0.026);

  const warmPaper = material(0xe3c893, { emissive: 0xad7b3d, emissiveIntensity: 0.32 });
  const lanternWood = material(0x44352a);
  const coneOrange = material(0xd07136);
  const coneGeometry = new THREE.CylinderGeometry(0.14, 1, 1, 12);
  for (const side of [-1, 1]) {
    const x = side * 2.43;
    box(work, mats.lowerStone, x, 0.085, 5.60, 0.76, 0.17, 0.71);
    box(work, lanternWood, x, 0.41, 5.60, 0.55, 0.62, 0.47);
    box(work, warmPaper, x, 0.46, 5.845, 0.41, 0.39, 0.025);
    for (const dx of [-0.132, 0.132]) box(work, lanternWood, x + dx, 0.46, 5.869, 0.025, 0.42, 0.036);
    box(work, lanternWood, x, 0.75, 5.60, 0.69, 0.11, 0.58);
    box(work, roofEdge, side * 5.18, 0.045, 5.36, 0.41, 0.08, 0.405);
    mesh(work, coneGeometry, coneOrange, side * 5.18, 0.28, 5.36, 0.159, 0.48, 0.159);
    mesh(work, coneGeometry, plaster, side * 5.18, 0.32, 5.36, 0.105, 0.092, 0.105);
  }
  constructionTiles(work, 1.58, 0, 5.24, slate, cedar);
  constructionTiles(garden, WORK_PICKUP.x + 0.36, 0, WORK_PICKUP.z - 1.0, slate, cedar);
  constructionTiles(garden, WORK_PICKUP.x + 2.08, 0, WORK_PICKUP.z - 1.02, slate, cedar);
  for (const x of [WORK_PICKUP.x - 0.63, WORK_PICKUP.x + 2.80]) cylinder(garden, cedar, x, 0.51, WORK_PICKUP.z - 1.66, 0.065, 1.02);
  beamBetween(garden, hazard, [WORK_PICKUP.x - 0.63, 0.63, WORK_PICKUP.z - 1.66], [WORK_PICKUP.x + 2.80, 0.63, WORK_PICKUP.z - 1.66], 0.061, boxGeometry);
  const locker = new THREE.Group();
  locker.position.set(WORK_HAT.x - 0.31, 0, WORK_HAT.z - 0.60);
  garden.add(locker);
  box(locker, fence, 0, 0.28, 0, 1.00, 0.56, 0.66).receiveShadow = true;
  box(locker, steel, 0, 0.59, 0, 1.04, 0.075, 0.70);
  box(locker, roofEdge, 0, 0.36, 0.338, 0.26, 0.065, 0.027);
  const displayedHat = constructionHelmet(locker, material(0xbac1bc), material(0xa4aca9));
  displayedHat.position.set(-0.13, 0.64, -0.035);
  displayedHat.scale.setScalar(0.85);
  displayedHat.rotation.y = -0.28;
  box(locker, coneOrange, 0.29, 0.655, 0.025, 0.30, 0.069, 0.26);
  box(locker, plaster, 0.29, 0.691, 0.05, 0.302, 0.009, 0.038);

  const worker = avatar(garden, 0xa4a298);
  worker.root.scale.setScalar(0.88);
  const shift = { x: WORK_BLOCK.x + 4.17, z: WORK_DROP.z + 0.33, angle: -0.57, action: 'carry', workwear: true };
  return { worker, shift, roofSections };
}

function createGardens(parent, renderer, mats) {
  const garden = new THREE.Group();
  parent.add(garden);
  const random = randomGenerator(6581);
  const rock = material(0xffffff, { flatShading: true });
  const ponds = createPonds(THREE, garden);
  const stones = [];
  const trails = [
    [[-12.1, 7.5], [-14.3, 3.1], [-15.05, -1.9], [-18.8, -8.35], [-19.8, -15.6]],
    [[11.05, 13.3], [13.6, 11.70], [15.4, 5.15], [16.7, -0.75], [17.8, -6.4], [21.1, -8.8]],
    [[9.23, 17.20], [11.1, 16.53], [12.56, 15.88], [CAFE_PICKUP.x, CAFE_PICKUP.z]],
    [[-13.3, -10.55], [-12.9, -15.65], [-7.8, -18.5], [-4.9, -22.8], [WORK_DROP.x, WORK_DROP.z]],
    [[-12.3, -15.2], [-7.5, -15.65], [-3.1, -14.75], [WORK_HAT.x, WORK_HAT.z], [WORK_PICKUP.x, WORK_PICKUP.z]],
    [[14.7, -10.3], [12.15, -14.5], [7.10, -15.4], [WORK_PICKUP.x, WORK_PICKUP.z]],
  ];
  for (const points of trails) {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0.019, z)));
    for (let i = 0; i <= 37; i++) {
      const p = curve.getPoint(i / 37);
      const width = 0.22 + random() * 0.34;
      const stone = [p.x + (random() - 0.5) * 0.74, 0.019, p.z, width * 1.29, 0.055, width, random() * TAU, 0.08, [0xa6a08c, 0x91937e, 0x9b9582][i % 3]];
      if (cafeDeckHeight(stone[0], stone[2]) === 0 && !onPagodaPaving(stone[0], stone[2]) && !nearPondWater(stone[0], stone[2])) stones.push(stone);
    }
  }
  batch(garden, lowSphere, rock, stones);
  const gardenBench = (x, z, yaw) => {
    const bench = new THREE.Group();
    bench.position.set(x, 0, z);
    bench.rotation.y = yaw;
    garden.add(bench);
    for (const side of [-1, 1]) {
      box(bench, mats.dark, side * 0.58, 0.19, 0, 0.14, 0.40, 0.38);
      box(bench, mats.dark, side * 0.58, 0.55, -0.19, 0.10, 0.40, 0.12);
    }
    box(bench, mats.wood, 0, 0.41, 0, 1.52, 0.11, 0.49);
    box(bench, mats.panel, 0, 0.71, -0.18, 1.52, 0.15, 0.07);
  };
  gardenBench(-14, -3.15, Math.PI / 2);
  for (const { x, z, angle } of CAFE_BENCHES) gardenBench(x, z, angle);

  const bambooStem = material(0xffffff);
  const bambooLeaf = material(0xffffff, { side: THREE.DoubleSide });
  const shoots = [];
  const joints = [];
  const foliage = [];
  const bambooColors = [0x747f4c, 0x647946, 0x83935a, 0x9d9f65];
  for (let i = 0; i < 56; i++) {
    const x = -18.7 + (random() - 0.5) * 7.1;
    const z = -9.1 + (random() - 0.5) * 5.6;
    if (Math.abs(x + 18.7) < 0.62 && Math.abs(z + 8.8) < 1.7) continue;
    const h = 2.75 + random() * 3.5;
    const w = 0.031 + random() * 0.044;
    const lean = (random() - 0.5) * 0.15;
    const tint = bambooColors[i % bambooColors.length];
    shoots.push([x, h * 0.51, z, w, h, w, 0, lean, tint]);
    for (let j = 1; j < 8; j++) {
      const y = h * j / 8;
      joints.push([x - (y - h * 0.51) * Math.sin(lean), y, z, w * 1.08, 0.035, w * 1.08, 0, lean, 0x83965c]);
    }
    for (let j = 0; j < 18; j++) {
      const angle = random() * TAU;
      const distance = 0.10 + random() * 0.73;
      const y = h * (0.49 + random() * 0.50);
      foliage.push([x + Math.cos(angle) * distance, y, z + Math.sin(angle) * distance, 0.28 + random() * 0.16, 0.073 + random() * 0.03, 0.14, angle, (random() - 0.5) * 1.4, tint]);
    }
  }
  batch(garden, new THREE.CylinderGeometry(1, 1, 1, 7), bambooStem, shoots);
  batch(garden, new THREE.CylinderGeometry(1, 1, 1, 7), bambooStem, joints);
  batch(garden, lowSphere, bambooLeaf, foliage);

  const cafe = createCafe(garden, renderer, mats);

  const rack = new THREE.Group();
  rack.position.set(18.63, 0, -0.72);
  garden.add(rack);
  for (const x of [-1.9, 1.9]) {
    for (const z of [-0.57, 0.57]) box(rack, mats.panel, x, 1.24, z, 0.16, 2.45, 0.16);
  }
  const fruit = [];
  for (const z of [-0.53, 0.53]) {
    box(rack, mats.wood, 0, 2.16, z, 4.03, 0.11, 0.15);
    for (let i = -7; i <= 7; i++) {
      const hang = 0.16 + random() * 0.12;
      fruit.push([i * 0.235, 1.36 - hang * 0.5, z, 0.08, 0.104, 0.076, random() * TAU, -0.17, [0xc47139, 0xcb8240, 0xdc9e53][(i + 9) % 3]]);
      cylinder(rack, mats.ivory, i * 0.235, 1.72, z, 0.011, 0.76);
    }
  }
  batch(rack, roundGeometry, material(0xffffff), fruit);
  const rackTop = box(rack, mats.deepRed, 0, 2.46, 0, 4.65, 0.08, 1.68);
  rackTop.rotation.x = -0.11;

  const works = createConstruction(garden, renderer, mats);
  return { ponds, cafe, works };
}

function robeShawl() {
  const positions = [], colors = [], indices = [];
  const around = 36;
  const bands = [0, .045, .082, .53, .56, .91, .955, 1];
  const shades = [.68, 1.16, .95, 1.01, .88, .96, 1.12, .69];
  for (let i = 0; i <= around; i++) {
    const a = i / around * TAU;
    const x = Math.sin(a), z = Math.cos(a);
    // High at the left shoulder, low under the right arm.
    const upper = .74 - .127 * x;
    const lower = .47 + .024 * x;
    for (let j = 0; j < bands.length; j++) {
      const t = bands[j];
      const y = THREE.MathUtils.lerp(upper, lower, t);
      const radius = .225 + (.87 - y) * .19 + .018;
      const fold = .009 * Math.sin(7 * a + .6 * t) * t;
      positions.push((radius + fold) * x, y, (radius * .78 + fold) * z);
      const tone = shades[j] * (.93 + .07 * Math.sin(a * 7 + t * .6));
      colors.push(tone, tone, tone);
      if (i && j) {
        const k = positions.length / 3 - 1, n = bands.length;
        indices.push(k - n - 1, k, k - 1, k - n - 1, k - n, k);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const shawlGeometry = robeShawl();
const scalpGeometry = roundGeometry.clone();
const scalpPosition = scalpGeometry.attributes.position;
const skinTone = new THREE.Color(0xe9b690), scalpTone = new THREE.Color(0xa89985);
const scalpColors = [];
const scalpMix = new THREE.Color();
for (let i = 0; i < scalpPosition.count; i++) {
  const t = THREE.MathUtils.smoothstep(scalpPosition.getY(i) - .50 * scalpPosition.getZ(i), -.14, .74);
  scalpMix.copy(skinTone).lerp(scalpTone, t * .68);
  scalpColors.push(scalpMix.r, scalpMix.g, scalpMix.b);
}
scalpGeometry.setAttribute('color', new THREE.Float32BufferAttribute(scalpColors, 3));

function avatar(scene, palette = 0xb6afa0, cloth = 0x997d55) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const torso = new THREE.Group();
  root.add(body);
  body.add(torso);
  torso.position.y = TORSO_PIVOT;
  body.scale.setScalar(1.34);
  scene.add(root);

  const skin = material(0xe6b58c, { roughness: 0.67 });
  const cheek = material(0xda9b80);
  const whites = material(0xd8ccaf);
  const robe = material(palette);
  const shade = material(new THREE.Color(palette).multiplyScalar(0.75));
  const seam = material(new THREE.Color(palette).multiplyScalar(0.81));
  const hair = material(0x66534a);
  const shoe = material(0x686251);
  const eye = material(0x352820);
  const ankle = material(0xc8ba9c);
  const apron = material(cloth, { vertexColors: true, side: THREE.DoubleSide });

  const legs = [];
  const arms = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.143, 0.42, 0);
    body.add(leg);
    sphere(leg, shade, 0, -0.112, 0, 0.12, 0.21, 0.121);
    const shin = new THREE.Group();
    shin.position.y = -.19;
    leg.add(shin);
    leg.userData.shin = shin;
    sphere(shin, ankle, 0, -.101, .015, .095, .09, .093);
    sphere(shin, shoe, 0, -.16, .063, .111, .069, .171);
    legs.push(leg);

    const arm = new THREE.Group();
    arm.position.set(side * 0.242, 0.78 - TORSO_PIVOT, 0);
    torso.add(arm);
    sphere(arm, robe, side * 0.028, -0.145, 0.015, 0.118, 0.188, 0.122);
    sphere(arm, seam, side * 0.032, -0.245, 0.026, 0.09, 0.085, 0.101);
    sphere(arm, skin, side * 0.034, -0.289, 0.035, 0.070, 0.084, 0.072);
    arms.push(arm);
  }
  const robeMesh = mesh(torso, new THREE.CylinderGeometry(0.225, 0.31, 0.45, 20), robe, 0, 0.645 - TORSO_PIVOT, 0, 1, 1, 0.77);
  robeMesh.castShadow = true;
  sphere(torso, robe, 0, 0.812 - TORSO_PIVOT, 0, 0.266, 0.123, 0.194);
  cylinder(torso, seam, 0, 0.561 - TORSO_PIVOT, 0, 0.274, 0.056, 0.218);
  tube(torso, whites, [[-0.153, 0.885, 0.08], [-0.086, 0.79, 0.173], [0.076, 0.67, 0.203], [0.127, 0.605, 0.20]], 0.023, 9).position.y = -TORSO_PIVOT;
  tube(torso, whites, [[0.145, 0.885, 0.09], [0.091, 0.799, 0.171], [-0.027, 0.745, 0.195]], 0.022, 8).position.y = -TORSO_PIVOT;
  // The kashaya crosses the shoulder and hangs around the side of the robe.
  // The folded edges share the same mesh on all visitors.
  mesh(torso, shawlGeometry, apron, 0, -TORSO_PIVOT, 0, 1, 1, 1);
  tube(torso, robe, [[-.158,.861,.122],[-.199,.891,.016],[-.170,.860,-.109]], .035, 7).position.y = -TORSO_PIVOT;

  const head = new THREE.Group();
  head.position.set(0, 1.137 - TORSO_PIVOT, 0.025);
  torso.add(head);
  const face = mesh(head, scalpGeometry, material(0xffffff, { vertexColors: true }), 0, 0, 0, 0.302, 0.319, 0.26);
  face.castShadow = true;
  for (const side of [-1, 1]) {
    sphere(head, skin, side * 0.278, -0.051, 0.026, 0.069, 0.092, 0.061);
    sphere(head, cheek, side * 0.190, -0.071, 0.188, 0.057, 0.028, 0.029);
    sphere(head, eye, side * 0.100, -0.012, 0.24, 0.026, 0.035, 0.016);
    tube(head, hair, [[side * 0.071, 0.047, 0.245], [side * 0.105, 0.057, 0.235], [side * 0.141, 0.045, 0.225]], 0.012, 6);
  }
  sphere(head, skin, 0, -0.060, 0.257, 0.045, 0.040, 0.042);
  tube(head, eye, [[-0.041, -0.126, 0.230], [0, -0.142, 0.231], [0.043, -0.125, 0.230]], 0.009, 7);

  const helmet = constructionHelmet(head, material(0xbcc3bf), material(0x9ca7a6));
  helmet.position.y = 0.150;
  helmet.visible = false;
  const orangeVest = material(0xd17036);
  const reflector = material(0xc4c5ac);
  const vest = new THREE.Group();
  torso.add(vest);
  for (const side of [-1, 1]) {
    box(vest, orangeVest, 0, 0.252, side * 0.147, 0.42, 0.343, 0.141);
    box(vest, reflector, 0, 0.158, side * 0.223, 0.413, 0.053, 0.012);
    for (const x of [-0.124, 0.124]) box(vest, reflector, x, 0.30, side * 0.222, 0.039, 0.248, 0.012);
  }
  vest.visible = false;
  const workTile = mesh(torso, workTileGeometry, material(0x4c6675), 0.005, 0.297, 0.407, 0.94, 0.98, 1.03);
  workTile.rotation.y = Math.PI / 2;
  workTile.visible = false;
  const coffeeMount = new THREE.Group();
  coffeeMount.position.set(0.034, -0.289, 0.063);
  arms[1].add(coffeeMount);
  const cup = coffeeCup(coffeeMount, coffeePalette());
  cup.position.y = -0.076;
  cup.visible = false;
  const incense = incenseStick(torso, incensePalette());
  incense.scale.setScalar(0.75);
  incense.visible = false;
  const incenseTrail = incenseSmoke(incense, 6, 0.75);
  const shadow = mesh(root, new THREE.CircleGeometry(0.44, 28), new THREE.MeshBasicMaterial({ color: 0x413e2a, opacity: 0.16, transparent: true, depthWrite: false }), 0, 0.009, 0, 1, 1, 0.87);
  shadow.rotation.x = -Math.PI / 2;
  return { root, body, torso, head, arms, legs, shadow, helmet, vest, workTile, workwear: false, tileHeld: false, coffeeMount, cup, coffeeHeld: false, incense, incenseTrail, incenseSeconds: 0, incenseStartedAt: null, offering: false, sip: 0, phase: 0, pose: 0, jumpHeight: 0, bowElapsed: 0, bowing: false, kneel: 0, lean: 0, hands: 0, pagodaBowing: false, pagodaElapsed: 0 };
}

function prepareAltarScan(scan, scale, mirrored = false) {
  scan.scale.set(mirrored ? -scale : scale, scale, scale);
  scan.traverse(node => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    if (!mirrored || !node.geometry.attributes.tangent) return;
    node.geometry = node.geometry.clone();
    const tangent = node.geometry.attributes.tangent;
    for (let i = 0; i < tangent.count; i++) tangent.setW(i, -tangent.getW(i));
  });
}

function floorHeight(x, z) {
  const waterCrossing = riverWalkHeight(x, z) ?? pondFloorHeight(x, z);
  if (waterCrossing !== null) return waterCrossing;
  if (Math.abs(x) < 11.81 && z < 4.11 && z > -12.8) return 0.442;
  if (z < 4.93 && z > 4.11 && Math.abs(x) < 11.98) return 0.21;
  if (x > 11.83 && x < 15.76 && z > -2.14 && z < 4.40) return 0.47;
  if (Math.abs(x - BELL_PAVILION.x) < 2.58 && Math.abs(z - BELL_PAVILION.z) < 2.10) return 0.342;
  if (Math.abs(x - BELL_PAVILION.x) < 2.73 && Math.abs(z - BELL_PAVILION.z) < 2.23) return 0.212;
  if (Math.abs(x - BELL_PAVILION.x) < 2.87 && Math.abs(z - BELL_PAVILION.z) < 2.405) return 0.138;
  return outdoorGroundHeight(x, z, cafeDeckHeight(x, z));
}

function normalAction(action) {
  return typeof action === 'string' ? action.toLowerCase() : '';
}

const cupRotation = new THREE.Quaternion();
const cupPitch = new THREE.Quaternion();
const PITCH_AXIS = new THREE.Vector3(1, 0, 0);

function stepAvatar(object, input, dt, time, immediate = false) {
  const { root, body, torso, head, arms, legs, shadow } = object;
  const action = normalAction(input.action);
  const delta = Math.hypot(input.x - root.position.x, input.z - root.position.z);
  const speed = Math.min(1, delta / Math.max(dt, 0.009) / (immediate ? 2.1 : 3.5));
  const bowing = ['bow', 'prostrate', 'jeol', 'bowing', '108', '절하기'].includes(action);
  const pagodaBowing = action === 'pagoda-bow';
  object.pagodaElapsed = pagodaBowing && object.pagodaBowing ? Math.min(PAGODA_BOW_DURATION / 1000, object.pagodaElapsed + dt) : 0;
  object.pagodaBowing = pagodaBowing;
  const offering = action === 'incense' || action === 'offer-incense';
  const incenseDuration = INCENSE_SEQUENCE_DURATION / 1000;
  const reportedIncense = Number.isFinite(input.incensePhase) ? clamp(input.incensePhase, 0, 1) * incenseDuration : null;
  const sameOffering = object.offering && object.incenseStartedAt === (input.incenseStartedAt ?? null);
  if (!offering) object.incenseSeconds = 0;
  else if (immediate && reportedIncense !== null) object.incenseSeconds = reportedIncense;
  else object.incenseSeconds = Math.min(incenseDuration, Math.max(sameOffering ? object.incenseSeconds + dt : 0, reportedIncense ?? 0));
  object.incenseStartedAt = input.incenseStartedAt ?? null;
  object.offering = offering;
  const incenseTime = object.incenseSeconds;
  const holdingIncense = offering && !immediate && Number.isFinite(input.incenseStartedAt) ? incenseTime >= 3.3 && incenseTime < 7.15 : Boolean(input.incenseHeld);
  const smooth = THREE.MathUtils.smoothstep;
  const pagodaLean = pagodaBowing ? (Number.isFinite(input.pagodaBow) ? clamp(input.pagodaBow, 0, 1) :
    smooth(object.pagodaElapsed, 0.60, 1.17) * (1 - smooth(object.pagodaElapsed, 1.35, 1.98))) : 0;
  const incenseBow = offering ? smooth(incenseTime, 0.55, 1.34) * (1 - smooth(incenseTime, 1.57, 2.4)) : 0;
  const incenseReach = offering ? smooth(incenseTime, 4.65, 6.65) * (1 - smooth(incenseTime, 7.15, 7.95)) : 0;
  const incenseSalute = offering ? smooth(incenseTime, 9.4, 10.2) * (1 - smooth(incenseTime, 10.7, 11.25)) : 0;
  const carryingTile = Boolean(input.tileHeld ?? object.tileHeld) || action === 'carry';
  const wearingWorkwear = carryingTile || Boolean(input.workwear ?? object.workwear);
  const walking = !bowing && !pagodaBowing && (action === 'walk' || action === 'walking' || action === 'move' || speed > 0.065);
  const sipping = action === 'sip' || action === 'sip-sit';
  const seated = ['sit', 'seated', 'kneel', 'sitting', 'sip-sit'].includes(action);
  const praying = bowing || pagodaBowing || offering && ((incenseTime >= 0.26 && incenseTime < 3.3) || (incenseTime >= 9.25 && incenseTime < 11.45)) || ['pray', 'prayer', 'hapjang', 'greet', '합장', 'beads', 'chant', 'respect'].includes(action);
  const dancing = action === 'dance' || action === 'dancing' || action === '춤';
  const lerp = immediate ? 1 : 1 - Math.exp(-10 * dt);
  // Keep the root on the terrain so the contact shadow and camera pivot stay grounded.
  const jumpHeight = Number.isFinite(input.jumpHeight) ? Math.max(0, input.jumpHeight) : 0;
  object.jumpHeight = immediate ? jumpHeight : THREE.MathUtils.lerp(object.jumpHeight, jumpHeight, 1 - Math.exp(-18 * dt));
  const tuck = smooth(object.jumpHeight, 0, .80);
  const angle = input.angle ?? 0;
  root.position.x = THREE.MathUtils.lerp(root.position.x, input.x, lerp);
  root.position.z = THREE.MathUtils.lerp(root.position.z, input.z, lerp);
  root.position.y = THREE.MathUtils.lerp(root.position.y, floorHeight(input.x, input.z), immediate ? 1 : lerp);
  root.rotation.y += Math.atan2(Math.sin(angle - root.rotation.y), Math.cos(angle - root.rotation.y)) * lerp;
  object.pose = THREE.MathUtils.lerp(object.pose, seated ? 1 : 0, 1 - Math.exp(-7 * dt));
  if (bowing) {
    object.bowElapsed = object.bowing ? (object.bowElapsed + dt * 1000) % BOW_CYCLE_DURATION : 0;
    const phase = Number.isFinite(input.bowPhase) ? clamp(input.bowPhase, 0, 1) : Math.min(1, object.bowElapsed / BOW_ACTION_DURATION);
    object.kneel = smooth(phase, 0.015, BOW_PREPARE_END + 0.085) * (1 - smooth(phase, 0.79, 1));
    object.lean = smooth(phase, BOW_PREPARE_END, BOW_DESCENT_END) * (1 - smooth(phase, BOW_HOLD_END, 1));
  } else {
    const recover = Math.exp(-12 * dt);
    object.kneel *= recover;
    object.lean *= recover;
  }
  object.bowing = bowing;
  object.hands = bowing ? 1 : THREE.MathUtils.lerp(object.hands, praying ? 1 : 0, 1 - Math.exp(-13 * dt));
  object.phase += dt * (walking ? 7.6 + speed * 4 : 2.3);
  const stride = walking && !seated ? Math.sin(object.phase) * (0.29 + speed * 0.20) * (1 - tuck) : 0;
  const sit = bowing ? 0 : object.pose;
  const pondSit = pondBenchForSeat(input.seat) ? sit : 0;
  const benchHeight = seated ? (pondSit ? .24
    : CAFE_BENCHES.some(bench => Math.hypot(input.x - bench.x, input.z - bench.z) < .26) ? .16 : 0) : 0;
  const breathing = bowing ? 0 : Math.sin(time * 2.1) * 0.009;
  const stepBounce = walking && !seated ? Math.abs(Math.cos(object.phase)) * 0.047 : breathing;
  body.position.y = object.jumpHeight + (benchHeight - 0.24) * sit - 0.26 * object.kneel - 0.115 * object.lean - 0.17 * incenseReach + stepBounce * (1 - tuck) + (dancing ? Math.abs(Math.sin(time * 5)) * 0.16 : 0);
  torso.rotation.x = .11 * tuck + 0.04 * Number(walking) + 1.29 * object.lean + 0.47 * incenseBow + 0.55 * incenseReach + 0.18 * incenseSalute + 0.5 * pagodaLean;
  torso.position.z = 0.135 * object.lean;
  body.rotation.z = dancing ? Math.sin(time * 4) * 0.26 : 0;
  head.rotation.x = 0.10 * object.lean + 0.08 * pagodaLean - (bowing ? 0 : 0.025 * Math.sin(time * 1.6));
  head.rotation.z = dancing ? Math.cos(time * 5) * 0.14 : 0;
  for (let i = 0; i < 2; i++) {
    const sign = i ? 1 : -1;
    legs[i].rotation.x = sign * stride - (.55 + sign * .17) * tuck - .91 * sit - .41 * pondSit + 1.28 * object.kneel;
    legs[i].rotation.z = sign * (.43 * sit - .36 * pondSit + .22 * object.kneel);
    legs[i].userData.shin.rotation.x = (.95 + sign * .14) * tuck + 1.28 * pondSit;
    arms[i].rotation.x = -sign * stride * .66 - (.45 - sign * .17) * tuck - 1.19 * object.hands - .62 * object.lean - .38 * pondSit;
    arms[i].rotation.z = sign * (0.12 + .32 * tuck - 0.99 * object.hands + 0.97 * object.lean) + (dancing ? sign * (0.8 + Math.sin(time * 5) * 0.55) : 0);
  }
  object.sip = THREE.MathUtils.lerp(object.sip, sipping ? 1 : 0, 1 - Math.exp(-10 * dt));
  object.helmet.visible = wearingWorkwear;
  object.vest.visible = wearingWorkwear;
  object.workTile.visible = carryingTile && !bowing && !holdingIncense;
  object.cup.visible = object.coffeeHeld && !bowing && !carryingTile && !offering && !holdingIncense;
  if (object.workTile.visible) {
    for (let i = 0; i < 2; i++) {
      arms[i].rotation.x = -1.39;
      arms[i].rotation.z = i === 0 ? 0.33 : -0.33;
    }
  }
  if (object.cup.visible) {
    const hand = arms[1];
    hand.rotation.x = -1.21 - 1.05 * object.sip - 0.14 * stride;
    hand.rotation.z = -0.33 - 0.56 * object.sip;
    cupPitch.setFromAxisAngle(PITCH_AXIS, 0.42 * object.sip);
    hand.getWorldQuaternion(cupRotation).invert().multiply(root.quaternion).multiply(cupPitch);
    object.coffeeMount.quaternion.copy(cupRotation);
  }
  object.incense.visible = holdingIncense && !bowing;
  if (holdingIncense || incenseReach > 0) {
    for (let i = 0; i < 2; i++) {
      arms[i].rotation.x = -1.40 - 0.27 * incenseReach;
      arms[i].rotation.z = (i === 0 ? 1 : -1) * (0.78 - 0.09 * incenseReach);
    }
  }
  if (object.incense.visible) {
    object.incense.position.set(-0.025 - 0.13 * incenseReach, 0.19 - 0.19 * incenseReach, 0.263 + 0.045 * incenseReach);
    object.incense.rotation.x = -torso.rotation.x;
    object.incenseTrail.material.uniforms.clock.value = time;
  }
  const shadowSize = 1 - .18 * tuck;
  shadow.scale.set((dancing ? .86 : 1) * shadowSize, shadowSize, .87 + .18 * sit + .31 * object.lean);
  shadow.material.opacity = .16 - .08 * tuck;
}

// Simplified solid volumes shared by camera collision and projected labels.
// Foliage uses one trunk and crown per tree, never per-leaf mesh raycasts.
function cameraBlockers() {
  const boxes = [], crowns = [];
  function box(x, y, z, width, height, depth) {
    boxes.push(new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x,y,z), new THREE.Vector3(width,height,depth)));
  }
  for (const [x,z] of FIXED_POSTS) box(x, 2.55, z, .62, 5.1, .62);
  for (const side of [-1,1]) {
    box(side * 7.42, 3.05, 3.83, 7.15, 5.35, .36);
    box(side * 11.1, 4.55, -3.72, .32, 2.55, 15.15);
    box(side * 8.75, 2.60, -11.15, 4.8, 4.32, .34);
  }
  box(0, 3.49, -10.71, 14.65, 6.21, .29);
  box(0, 7.88, -4.33, 25.9, 2.25, 18.0);
  box(GATE_X, 3.96, GATE_Z, 7.95, .89, 2.61);
  box(GATE_X, 3.26, GATE_Z + .32, 2.2, .71, .14);
  const ray = new THREE.Ray(), hit = new THREE.Vector3();
  function distance(from, to) {
    const length = from.distanceTo(to);
    ray.origin.copy(from);
    ray.direction.subVectors(to, from).normalize();
    let nearest = length;
    for (const solid of boxes) {
      if (!solid.containsPoint(from) && ray.intersectBox(solid, hit)) nearest = Math.min(nearest, from.distanceTo(hit));
    }
    for (const solid of crowns) {
      if (!solid.containsPoint(from) && ray.intersectSphere(solid, hit)) nearest = Math.min(nearest, from.distanceTo(hit));
    }
    return nearest;
  }
  return {
    distance,
    tree(x,z,height,radius) {
      box(x, height * .29, z, .45, height * .58, .45);
      crowns.push(new THREE.Sphere(new THREE.Vector3(x, height * .75, z), radius));
    }
  };
}

export function createWorld(canvas, { room = 'maru' } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8caac0);
  scene.fog = new THREE.FogExp2(0xd8ddcb, 0.012);
  const sky = gradientSky(renderer);
  sky.renderOrder = -1000;
  sky.material.depthTest = sky.material.depthWrite = false;
  scene.add(sky);
  scene.add(new THREE.HemisphereLight(0xdeebf3, 0x958571, 1.89));
  const sunlight = new THREE.DirectionalLight(0xffe3c1, 2.05);
  sunlight.position.set(-17, 27, 16);
  sunlight.target.position.set(0, 0, -2);
  scene.add(sunlight, sunlight.target);
  sunlight.castShadow = true;
  const shadowSize = (window.innerWidth || canvas.clientWidth) >= 900 ? 1536 : 1024;
  sunlight.shadow.mapSize.set(shadowSize, shadowSize);
  Object.assign(sunlight.shadow.camera, { left: -27, right: 27, top: 27, bottom: -24, near: 0.5, far: 75 });
  sunlight.shadow.bias = -0.0004;
  sunlight.shadow.normalBias = 0.025;
  const rim = new THREE.DirectionalLight(0xc5d6cd, 0.55);
  rim.position.set(0, 4, -11);
  scene.add(rim);

  const blockers = cameraBlockers();
  const terrain = landscape(scene, renderer, blockers);
  mountains(scene);
  const { temple, mats, mural } = createHall(scene, renderer);
  createCushions(temple);
  const { plinth, statue, companions } = createAltar(temple, mats);
  const offeredIncense = incenseStation(temple, renderer);
  createLanterns(temple, mats);
  const outdoors = new THREE.Group();
  scene.add(outdoors);
  createGate(outdoors, renderer, mats);
  pagodaOrbit(outdoors, renderer);
  const tower = pagoda(outdoors, mats, renderer);
  const bell = bellPavilion(outdoors, renderer);
  sidePavilion(outdoors, mats);
  entryFoliage(outdoors, blockers);
  autumnMaples(outdoors, blockers);
  const river = createRiver(outdoors, renderer, mats);
  const { ponds, cafe, works } = createGardens(outdoors, renderer, mats);
  let disposed = false;
  new THREE.TextureLoader().load(new URL('./assets/hall-mural.jpg', import.meta.url).href, map => {
    if (disposed) { map.dispose(); return; }
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    mural.map.dispose();
    mural.map = map;
    mural.emissiveMap = map;
    mural.needsUpdate = true;
  }, undefined, () => {});
  const modelLoader = import('./vendor/addons/loaders/GLTFLoader.js').then(({ GLTFLoader }) => new GLTFLoader());
  function installAltarScan(file, install) {
    modelLoader.then(loader => loader.loadAsync(new URL(`./assets/${file}`, import.meta.url).href)).then(({ scene: scan }) => {
      if (!disposed) install(scan);
    }).catch(() => {
      // Keep the procedural figure available when its museum scan cannot load.
    });
  }
  installAltarScan('buddha.glb', scan => {
    scan.position.set(0, 0.76, 0.01);
    prepareAltarScan(scan, 3.25);
    statue.visible = false;
    plinth.add(scan);
  });
  installAltarScan('bodhisattva.glb', scan => {
    const sculptures = [scan, scan.clone(true)];
    companions.forEach(({ figure, fallback }, i) => {
      const sculpture = sculptures[i];
      prepareAltarScan(sculpture, 2.63, i === 1);
      figure.add(sculpture);
      fallback.visible = false;
    });
  });

  const camera = new THREE.PerspectiveCamera(53, 1, 0.12, 280);
  const local = avatar(scene, 0x8b9394);
  const guideAvatar = avatar(scene, 0x927f6d, 0x984f36);
  guideAvatar.root.name = GUIDE.name;
  const guidePose = { x: GUIDE.x, z: GUIDE.z, angle: .22, action: 'greet' };
  const beads = [];
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * TAU;
    beads.push([.184 * Math.cos(a), .40 - .09 * Math.sin(a), .147 * Math.sin(a), .024, .024, .024]);
  }
  batch(guideAvatar.torso, lowSphere, material(0x61432c), beads);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const others = new Map();
  const target = new THREE.Vector3(0, 1.6, 4.9);
  const viewPosition = new THREE.Vector3(0, 7.3, 16.0);
  const desired = new THREE.Vector3();
  const pivot = new THREE.Vector3();
  const focus = new THREE.Vector3();
  const active = new Set();
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const hit = new THREE.Vector3();
  const screen = new THREE.Vector3();
  const pickSphere = new THREE.Sphere();
  function stationPickAreas(items) {
    return items.map(([id, x, y, z, width, height, depth]) => ({
      id, bounds: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, y, z), new THREE.Vector3(width, height, depth)),
    }));
  }
  const workTargetBounds = stationPickAreas([
    ['gear', WORK_HAT.x - 0.31, 0.46, WORK_HAT.z - 0.60, 1.08, 0.97, 0.72],
    ['pickup', WORK_PICKUP.x + 0.36, 0.29, WORK_PICKUP.z - 1, 1.80, 0.62, 1.16],
    ['pickup', WORK_PICKUP.x + 2.08, 0.29, WORK_PICKUP.z - 1.02, 1.76, 0.62, 1.16],
    ['deliver', WORK_BLOCK.x + 1.58, 0.29, WORK_BLOCK.z + 5.24, 1.81, 0.62, 1.16],
  ]);
  const incenseTargets = stationPickAreas([
    ['incense', 0, 0.69, INCENSE_STAND_Z, 2.50, 0.53, 0.78],
    ['support', OFFERTORY.x, 0.76, OFFERTORY.z, 0.78, 0.59, 0.69],
  ]);
  const pondSeats = stationPickAreas(POND_BENCHES.flatMap(({ slots }) => slots.map(({ id, x, z, angle }) => [
    id, x, .62, z, .86 + .29 * Math.abs(Math.cos(angle)), .93, .86 + .29 * Math.abs(Math.sin(angle)),
  ])));
  const guideHit = stationPickAreas([[GUIDE.id, GUIDE.x, .99, GUIDE.z, 1.06, 2.04, 1.06]]);
  const ground = new THREE.Plane(UP, 0);
  const hallFloor = new THREE.Plane(UP, -0.442);
  const cafeFloor = new THREE.Plane(UP, -CAFE_DECK_HEIGHT);
  const bellFloor = new THREE.Plane(UP, -0.342);
  const pondFloor = new THREE.Plane(UP, 0);
  let width = 0;
  let height = 0;
  let time = 0;
  let bellStarted = -Infinity;
  let pondView;
  let pondViewAmount = 0;
  let yaw = 0;
  let viewYaw = 0;
  let elevation, distance, manualUntil, keyStroke, keyboardGoal;
  let keyboardDriven = false;
  let clearArmLength = Infinity;
  let benchYaw = 0, benchPitch = 0, benchZoom = 1;
  let first = true;
  let exterior = true;

  function setRoom(nextRoom) {
    exterior = nextRoom === 'maru' || nextRoom === 'yard' || nextRoom === 'outdoor' || nextRoom === 'sansa';
    resetCamera();
  }

  function resetCamera() {
    yaw = 0;
    viewYaw = 0;
    elevation = exterior ? .145 : .30;
    distance = exterior ? 7.65 : 8.8;
    manualUntil = 0;
    clearArmLength = Infinity;
    keyStroke = null;
    keyboardGoal = undefined;
    pondView = undefined;
    pondViewAmount = 0;
    first = true;
  }
  setRoom(room);

  function size() {
    const nextWidth = canvas.clientWidth || window.innerWidth;
    const nextHeight = canvas.clientHeight || window.innerHeight;
    if (nextWidth === width && nextHeight === height) return;
    width = nextWidth;
    height = nextHeight;
    camera.aspect = width / height;
    camera.fov = camera.aspect < 1 ? 62 : 53;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }

  function update(dt, player, peers = [], { autoTravel = false } = {}) {
    dt = clamp(dt || 0.016, 0.001, 0.07);
    time += dt;
    const quiet = reducedMotion.matches;
    const sceneryTime = quiet ? 0 : time;
    animateBell(bell, time - bellStarted);
    for (const offering of offeredIncense) if (offering.stick.visible) offering.smoke.material.uniforms.clock.value = time;
    ponds.update(sceneryTime);
    river.update(sceneryTime);
    cafe.cat.tail.rotation.y = Math.sin(sceneryTime * 1.24) * 0.20;
    cafe.cat.head.rotation.y = Math.sin(sceneryTime * 0.62) * 0.13;
    stepAvatar(works.worker, works.shift, dt, time, true);
    size();
    stepAvatar(local, player, dt, time, true);
    const guideDistance = Math.hypot(player.x - GUIDE.x, player.z - GUIDE.z);
    const guideDirection = guideDistance < 5 && guideDistance > .3 ? Math.atan2(player.x - GUIDE.x, player.z - GUIDE.z) : .22;
    const guideTurn = guideDirection - guidePose.angle;
    guidePose.angle += Math.atan2(Math.sin(guideTurn), Math.cos(guideTurn)) * (1 - Math.exp(-3 * dt));
    stepAvatar(guideAvatar, guidePose, dt, sceneryTime, true);
    active.clear();
    for (const peer of peers) {
      if (peer.id === player.id) continue;
      active.add(peer.id);
      let remote = others.get(peer.id);
      const entering = !remote;
      if (entering) {
        remote = avatar(scene, 0xb1b0a9);
        others.set(peer.id, remote);
      }
      remote.coffeeHeld = Boolean(peer.coffeeHeld);
      stepAvatar(remote, peer, dt, time, entering);
    }
    for (const [id, remote] of others) {
      if (!active.has(id)) {
        removeAvatar(remote);
        others.delete(id);
      }
    }

    const manual = performance.now() < manualUntil;
    const walking = player.action === 'walk';
    if (!quiet && !manual && walking && (autoTravel || (keyboardDriven && keyboardGoal !== undefined))) {
      const heading = autoTravel ? player.angle + Math.PI : keyboardGoal;
      const delta = heading - yaw;
      const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
      yaw += clamp(turn * (1 - Math.exp(-2.65 * dt)), -1.12 * dt, 1.12 * dt);
    }
    if (!keyboardDriven) keyStroke = null;
    keyboardDriven = false;

    const follow = first ? 1 : 1 - Math.exp(-(quiet ? 14 : 7) * dt);
    const entranceDistance = Math.hypot(player.x - ENTRY.x, player.z - ENTRY.z);
    const entranceFocus = exterior && !manual ? 1 - THREE.MathUtils.smoothstep(entranceDistance, 1.5, 8.9) : 0;
    const portrait = camera.aspect < 1;
    const seated = player.pondSeatView ? pondSeatById(player.seat) : undefined;
    if (seated && seated !== pondView) {
      pondView = seated;
      benchYaw = benchPitch = 0;
      benchZoom = 1;
    }
    pondViewAmount = quiet ? Number(Boolean(seated)) : clamp(pondViewAmount + (seated ? dt / .9 : -dt / .9), 0, 1);
    const benchBlend = pondViewAmount * pondViewAmount * (3 - 2 * pondViewAmount);
    const fov = THREE.MathUtils.lerp(portrait ? 60 : 51, portrait ? 63 : 57, Math.max(entranceFocus, benchBlend));
    if (Math.abs(camera.fov - fov) > .025) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const cafeDistance = Math.hypot(player.x - CAFE_PICKUP.x, player.z - CAFE_PICKUP.z);
    const cafeFocus = 1 - THREE.MathUtils.smoothstep(cafeDistance, 2.4, 5.2);
    const supplyDistance = Math.min(Math.hypot(player.x - WORK_HAT.x, player.z - WORK_HAT.z), Math.hypot(player.x - WORK_PICKUP.x, player.z - WORK_PICKUP.z));
    const supplyFocus = manual || quiet ? 0 : 1 - THREE.MathUtils.smoothstep(supplyDistance, 1.25, 5.0);
    const framedYaw = yaw + 1.36 * supplyFocus + .105 * entranceFocus;
    const framedDistance = distance * (1 - .17 * cafeFocus - .15 * supplyFocus - .115 * entranceFocus);
    const lead = Math.min(2.35, framedDistance * .24);
    const sin = Math.sin(framedYaw), cos = Math.cos(framedYaw);
    pivot.set(player.x, local.root.position.y + 1.44, player.z);
    focus.set(player.x - sin * lead, pivot.y + (exterior ? .13 : .08), player.z - cos * lead);
    const horizontal = Math.cos(elevation) * framedDistance;
    desired.set(focus.x + sin * horizontal, focus.y + Math.sin(elevation) * framedDistance, focus.z + cos * horizontal);
    if (supplyFocus > 0 && player.z < -13.28 && Math.abs(desired.x) < 12.8) desired.z = Math.min(desired.z, -13.28);
    desired.z = Math.max(exterior ? EXTERIOR_BOUNDS.minZ - 12 : -10.2, desired.z);
    if (pondView && benchBlend > 0) {
      const y = floorHeight(pondView.x, pondView.z);
      const facing = pondView.angle;
      // Offset to the sitter's shoulder so the view includes both the lotus
      // pond ahead and the corner of the bench in the near foreground.
      const arm = facing + benchYaw;
      const back = (portrait ? 3.8 : 3.6) * benchZoom;
      const shoulder = (portrait ? .72 : 1.65) * benchZoom;
      screen.set(pondView.x + Math.sin(facing) * 3.6, y + .79, pondView.z + Math.cos(facing) * 3.6);
      focus.lerp(screen, benchBlend);
      screen.set(pondView.x - Math.sin(arm) * back + Math.cos(arm) * shoulder, y + 2.27 + benchPitch,
        pondView.z - Math.cos(arm) * back - Math.sin(arm) * shoulder);
      desired.lerp(screen, benchBlend);
    } else if (!seated) pondView = undefined;
    target.lerp(focus, follow);
    viewPosition.lerp(desired, follow);
    const armLength = pivot.distanceTo(viewPosition);
    const available = blockers.distance(pivot, viewPosition);
    const permitted = available < armLength ? Math.max(.10, available - .20) : armLength;
    // Retract before the obstruction can fill the frame, then ease back out.
    clearArmLength = permitted <= clearArmLength ? permitted : THREE.MathUtils.lerp(clearArmLength, permitted, follow);
    camera.position.lerpVectors(pivot, viewPosition, clearArmLength / Math.max(armLength, .001));
    camera.lookAt(target);
    sky.position.copy(camera.position);
    viewYaw = Math.atan2(viewPosition.x - target.x, viewPosition.z - target.z);
    first = false;
    renderer.render(scene, camera);
  }

  function pointRay(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1 || first) return false;
    pointer.set((clientX - rect.left) / rect.width * 2 - 1, 1 - (clientY - rect.top) / rect.height * 2);
    if (Math.abs(pointer.x) > 1 || Math.abs(pointer.y) > 1) return false;
    ray.setFromCamera(pointer, camera);
    return true;
  }

  function moveTarget(clientX, clientY) {
    if (!pointRay(clientX, clientY)) return null;
    const bounds = exterior ? EXTERIOR_BOUNDS : HALL_BOUNDS;
    const groundHit = ray.ray.intersectPlane(ground, hit);
    if (exterior) {
      ray.far = 65;
      const bankHit = ray.intersectObject(terrain, false)[0];
      const bridgeHit = ray.intersectObjects(river.decks, false)[0];
      ray.far = Infinity;
      const riverHit = bridgeHit && (!bankHit || bridgeHit.distance < bankHit.distance) ? bridgeHit : bankHit;
      if (riverHit && riverDistance(riverHit.point.x, riverHit.point.z) < 6.35) {
        hit.copy(riverHit.point);
        return { x: clamp(hit.x, bounds.minX, bounds.maxX), z: clamp(hit.z, bounds.minZ, bounds.maxZ) };
      }
    }
    if (!groundHit || hit.distanceTo(camera.position) > 65) return null;
    if (hit.z < 4.145 && hit.z > -12.8 && Math.abs(hit.x) < 11.81) ray.ray.intersectPlane(hallFloor, hit);
    else if (cafeDeckHeight(hit.x, hit.z) === CAFE_DECK_HEIGHT) ray.ray.intersectPlane(cafeFloor, hit);
    else if (Math.abs(hit.x - BELL_PAVILION.x) < 2.58 && Math.abs(hit.z - BELL_PAVILION.z) < 2.10) ray.ray.intersectPlane(bellFloor, hit);
    else {
      const deck = pondFloorHeight(hit.x, hit.z);
      if (deck !== null) {
        pondFloor.constant = -deck;
        ray.ray.intersectPlane(pondFloor, hit);
      }
    }
    return { x: clamp(hit.x, bounds.minX, bounds.maxX), z: clamp(hit.z, bounds.minZ, bounds.maxZ) };
  }

  function pickPeer(clientX, clientY) {
    if (!others.size || !pointRay(clientX, clientY)) return null;
    let nearest = Infinity;
    let selected = null;
    for (const [id, peer] of others) {
      if (!peer.root.visible) continue;
      peer.head.getWorldPosition(pickSphere.center);
      pickSphere.radius = 0.46;
      let intersected = ray.ray.intersectSphere(pickSphere, hit);
      if (!intersected) {
        peer.torso.localToWorld(pickSphere.center.set(0, 0.16, 0));
        pickSphere.radius = 0.50;
        intersected = ray.ray.intersectSphere(pickSphere, hit);
      }
      if (!intersected) continue;
      const distance = hit.distanceTo(ray.ray.origin);
      if (distance >= nearest) continue;
      nearest = distance;
      selected = id;
    }
    if (selected === null) return null;
    ray.far = Math.max(0, nearest - 0.03);
    const obstructed = ray.intersectObject(temple, true).length > 0;
    ray.far = Infinity;
    return obstructed ? null : selected;
  }

  function pickStation(stations, clientX, clientY) {
    if (!pointRay(clientX, clientY)) return null;
    let selected = null;
    let best = Infinity;
    for (const { id, bounds } of stations) {
      if (!ray.ray.intersectBox(bounds, hit)) continue;
      const distance = hit.distanceTo(ray.ray.origin);
      if (distance >= best) continue;
      best = distance;
      selected = id;
    }
    return selected;
  }

  function project(x, z, y = 1.67) {
    screen.set(x, floorHeight(x, z) + y, z);
    const range = screen.distanceTo(camera.position);
    const occluded = blockers.distance(camera.position, screen) < range - .12;
    screen.project(camera);
    return {
      x: (screen.x + 1) * 0.5 * width,
      y: (1 - screen.y) * 0.5 * height,
      visible: !occluded && screen.z >= -1 && screen.z <= 1 && Math.abs(screen.x) < 1 && Math.abs(screen.y) < 1
    };
  }

  function nearestCushion(x, z) {
    const cx = CUSHION_COLUMNS.reduce((best, current) => Math.abs(x - current) < Math.abs(x - best) ? current : best);
    const cz = CUSHION_ROWS.reduce((best, current) => Math.abs(z - current) < Math.abs(z - best) ? current : best);
    return { x: cx, z: cz, distance: Math.hypot(cx - x, cz - z) };
  }

  function removeAvatar(object) {
    object.root.removeFromParent();
    const unique = new Set();
    object.root.traverse(node => {
      if (node.material) unique.add(node.material);
      if (node.geometry && ![boxGeometry, roundGeometry, lowSphere, cylinderGeometry, coffeeCupGeometry, helmetGeometry, workTileGeometry].includes(node.geometry)) node.geometry.dispose();
    });
    unique.forEach(mat => mat.dispose());
  }

  function dispose() {
    disposed = true;
    const materials = new Set();
    const geometries = new Set();
    const maps = new Set();
    scene.traverse(node => {
      if (node.geometry) geometries.add(node.geometry);
      if (node.material) materials.add(node.material);
    });
    for (const mat of materials) {
      if (mat.map) maps.add(mat.map);
      if (mat.normalMap) maps.add(mat.normalMap);
      mat.dispose();
    }
    for (const geometry of geometries) geometry.dispose();
    for (const map of maps) map.dispose();
    sunlight.shadow.dispose();
    renderer.dispose();
  }

  return {
    update,
    moveTarget,
    pickPeer,
    guide: GUIDE,
    pickGuide(clientX, clientY) {
      if (!pickStation(guideHit, clientX, clientY)) return false;
      screen.set(GUIDE.x, floorHeight(GUIDE.x, GUIDE.z) + 1.27, GUIDE.z);
      return blockers.distance(camera.position, screen) >= screen.distanceTo(camera.position) - .15;
    },
    pickWork(clientX, clientY) { return pickStation(workTargetBounds, clientX, clientY); },
    pickIncense(clientX, clientY) { return pickStation(incenseTargets, clientX, clientY); },
    pickPondSeat(clientX, clientY) { return pickStation(pondSeats, clientX, clientY); },
    pickBell(clientX, clientY) {
      return pointRay(clientX, clientY) && ray.intersectObjects([bell.brass, bell.striker], true).length > 0;
    },
    pickPagoda(clientX, clientY) {
      return pointRay(clientX, clientY) && ray.intersectObject(tower, true).length > 0;
    },
    ringBell(elapsedSecondsSinceSwingStarted = 0) {
      if (!Number.isFinite(elapsedSecondsSinceSwingStarted) || elapsedSecondsSinceSwingStarted >= 3.6) return;
      bellStarted = time - Math.max(0, elapsedSecondsSinceSwingStarted);
      animateBell(bell, time - bellStarted);
    },
    setRoom,
    project,
    nearestCushion,
    cushions: CUSHIONS,
    hallEntrance: HALL_ENTRANCE,
    incenseApproach: INCENSE_APPROACH,
    incenseExit: INCENSE_EXIT,
    offeringBox: OFFERTORY,
    setIncenseOfferings(offerings) {
      if (Array.isArray(offerings)) {
        const slots = new Set(offerings.map((entry, index) => Number.isInteger(entry?.slot) ? entry.slot : index));
        offeredIncense.forEach(({ stick }, i) => { stick.visible = slots.has(i); });
        return;
      }
      const number = Number(offerings);
      const count = Number.isFinite(number) ? clamp(Math.trunc(number), 0, offeredIncense.length) : 0;
      offeredIncense.forEach(({ stick }, i) => { stick.visible = i < count; });
    },
    cafePickup: CAFE_PICKUP,
    cafeBenches: CAFE_BENCHES,
    workHat: WORK_HAT,
    workPickup: WORK_PICKUP,
    workDrop: WORK_DROP,
    setWorkState({ completed, goal, wearing, holding } = {}) {
      if (typeof wearing === 'boolean') local.workwear = wearing;
      if (typeof holding === 'boolean') local.tileHeld = holding;
      if (!Number.isFinite(completed) || !Number.isFinite(goal) || goal <= 0) return;
      const progress = clamp(completed / goal, 0, 1);
      works.roofSections.forEach((section, index) => { section.visible = progress >= (index + 1) / works.roofSections.length; });
    },
    setCoffeeState(localHeld, stockCount) {
      local.coffeeHeld = Boolean(localHeld);
      if (!Number.isFinite(stockCount)) return;
      const displayed = clamp(Math.trunc(stockCount), 0, cafe.stock.length);
      cafe.stock.forEach((cup, i) => { cup.visible = i < displayed; });
    },
    resetCamera,
    floorHeight,
    gatePosition: { x: GATE_X, z: GATE_Z },
    destinations: DESTINATIONS,
    pagoda: PAGODA,
    pagodaApproach: PAGODA_APPROACH,
    bellPavilion: BELL_PAVILION,
    bellApproach: BELL_APPROACH,
    bellReach: BELL_REACH,
    riverBridges: RIVER_BRIDGES,
    riverWaypoints(player) {
      const crossing = RIVER_BRIDGES.at(-1);
      return player.x < riverSection(player.z).x ? [crossing.west, crossing.east] : [crossing.east];
    },
    get bounds() {
      return exterior ? EXTERIOR_BOUNDS : HALL_BOUNDS;
    },
    route(from, destination) {
      return exterior ? plotOutdoorRoute(from, destination, EXTERIOR_BOUNDS) : plotRoute(from, destination, HALL_BOUNDS);
    },
    constrainMove(from, desired) {
      const bounds = exterior ? EXTERIOR_BOUNDS : HALL_BOUNDS;
      const x = clamp(desired.x, bounds.minX, bounds.maxX);
      const z = clamp(desired.z, bounds.minZ, bounds.maxZ);
      if (isWalkable(x, z, bounds)) return { x, z };
      if (isWalkable(x, from.z, bounds)) return { x, z: from.z };
      if (isWalkable(from.x, z, bounds)) return { x: from.x, z };
      return { x: from.x, z: from.z };
    },
    walkVector(dx, dz, fromKeyboard = true) {
      if (fromKeyboard) {
        keyboardDriven = true;
        // Latch a discrete key stroke once. A continuous thumb-stick direction
        // uses the current camera frame without steering the camera itself.
        const stroke = (dx + 1) * 3 + dz + 1;
        if (stroke !== keyStroke) {
          keyStroke = stroke;
          keyboardGoal = dz < 0 && dx ? viewYaw - dx * .34 : undefined;
        }
      }
      const size = Math.hypot(dx, dz) || 1;
      return { x: (dx * Math.cos(viewYaw) + dz * Math.sin(viewYaw)) / size, z: (-dx * Math.sin(viewYaw) + dz * Math.cos(viewYaw)) / size };
    },
    capture() {
      renderer.render(scene, camera);
      return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    },
    captureMap() {
      const size = 46;
      const centerX = VILLAGE_LAYOUT_OFFSET.x;
      const centerZ = VILLAGE_LAYOUT_OFFSET.z - 4;
      const mapCamera = new THREE.OrthographicCamera(-size, size, size, -size, 0.1, 315);
      mapCamera.position.set(centerX + 36, 117, centerZ + 145);
      mapCamera.lookAt(centerX, 0, centerZ);
      mapCamera.updateMatrixWorld();
      const mapPoint = new THREE.Vector3();
      const project = ({ x, z, y = floorHeight(x, z) }) => {
        mapPoint.set(x, y, z).project(mapCamera);
        return { left: 50 * (1 + mapPoint.x), top: 50 * (1 - mapPoint.y) };
      };
      const fog = scene.fog;
      const pixelRatio = renderer.getPixelRatio();
      const visibility = [local, guideAvatar, ...others.values()].map(({ root }) => [root, root.visible]);
      try {
        scene.fog = null;
        for (const [root] of visibility) root.visible = false;
        renderer.setPixelRatio(1);
        renderer.setSize(1024, 1024, false);
        renderer.render(scene, mapCamera);
        return { url: canvas.toDataURL('image/jpeg', 0.89), project };
      } finally {
        scene.fog = fog;
        for (const [root, visible] of visibility) root.visible = visible;
        renderer.setPixelRatio(pixelRatio);
        renderer.setSize(width || canvas.clientWidth || 1, height || canvas.clientHeight || 1, false);
        renderer.render(scene, camera);
      }
    },
    orbit(dx, dy) {
      manualUntil = performance.now() + 3800;
      keyStroke = null;
      if (pondViewAmount > .5) {
        benchYaw -= dx * .007;
        benchPitch = clamp(benchPitch + dy * .012, -.75, 2.1);
        return;
      }
      yaw -= dx * 0.007;
      elevation = clamp(elevation + dy * 0.005, 0.11, 0.96);
    },
    zoom(delta) {
      manualUntil = performance.now() + 3800;
      if (pondViewAmount > .5) {
        benchZoom = clamp(benchZoom * Math.exp(delta * .00092), .72, 2.1);
        return;
      }
      distance = clamp(distance * Math.exp(delta * .00092), 4.8, 16);
    },
    dispose
  };
}
