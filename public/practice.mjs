import * as THREE from 'three';

const TAU = 2 * Math.PI;
const BEAD_COUNT = 24;

function randomGenerator(seed) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
}

function woodTexture({ base, contrast, seed }) {
  const random = randomGenerator(seed);
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 192;
  const context = canvas.getContext('2d');
  const image = context.createImageData(canvas.width, canvas.height);
  const bands = Array.from({ length: 11 }, () => {
    return { frequency: 1 + random() * 38, phase: TAU * random(), weight: 0.9 + random() * 4 };
  });

  for (let y = 0; y < canvas.height; y += 1) {
    for (let x = 0; x < canvas.width; x += 1) {
      const u = x / canvas.width;
      const drift = 0.018 * Math.sin(TAU * u) + 0.007 * Math.sin(2 * TAU * u + 0.4);
      const v = y / canvas.height + drift;
      const grain = bands.reduce((value, band) => value + Math.sin(TAU * v * band.frequency + band.phase) * band.weight, 0);
      const fleck = random() * 7 - 3.5;
      const index = (y * canvas.width + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        image.data[index + channel] = base[channel] + contrast[channel] * grain + fleck;
      }
      image.data[index + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);

  for (let index = 0; index < 94; index += 1) {
    const x = random() * canvas.width;
    const y = random() * canvas.height;
    const length = 14 + random() * 126;
    const bend = (random() - 0.5) * 4;
    context.lineWidth = 0.45 + random() * 0.7;
    context.strokeStyle = index % 3 === 0 ? 'rgba(255, 203, 137, 0.13)' : 'rgba(67, 26, 9, 0.1)';
    context.beginPath();
    context.moveTo(x, y);
    context.bezierCurveTo(x + length * 0.25, y + bend, x + length * 0.72, y - bend, x + length, y + bend);
    context.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

class ThreadCurve extends THREE.Curve {
  getPoint(fraction, result = new THREE.Vector3()) {
    const angle = fraction * TAU;
    return result.set(
      0.51 * Math.cos(angle),
      2.43 * Math.sin(angle),
      1.26 * Math.cos(angle),
    );
  }
}

function buildBeads(scene, camera) {
  camera.position.set(0, 0.04, 9.3);
  camera.lookAt(0, 0.04, 0);
  const wood = woodTexture({ base: [201, 128, 65], contrast: [1.35, 1.18, 0.89], seed: 59123 });
  const rope = new ThreadCurve();
  const cord = new THREE.Mesh(
    new THREE.TubeGeometry(rope, 120, 0.023, 7, true),
    new THREE.MeshStandardMaterial({ color: 0xe0b47b, roughness: 0.95 }),
  );
  scene.add(cord);

  const random = randomGenerator(71256);
  const unit = new THREE.SphereGeometry(1, 26, 19);
  const strands = Array.from({ length: 5 }, (_, index) => {
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color().setRGB(0.86 + index * 0.036, 0.84 + index * 0.038, 0.82 + index * 0.047),
      map: wood,
      roughness: 0.48 + index * 0.023,
      metalness: 0,
    });
  });
  const beads = Array.from({ length: BEAD_COUNT }, () => {
    const bead = new THREE.Mesh(unit, strands[Math.floor(strands.length * random())]);
    const scale = 0.211 + random() * 0.022;
    bead.scale.set(scale * 1.01, scale, scale * (0.94 + 0.13 * random()));
    bead.rotation.set(0.18 + random() * 0.82, random() * TAU, 0.3 + random() * 1.08);
    scene.add(bead);
    return bead;
  });

  function position(offset) {
    beads.forEach((bead, index) => rope.getPoint(index / BEAD_COUNT + offset, bead.position));
  }

  position(0);
  return { position, wood };
}

const BODY = { x: 1.03, y: 0.76, z: 0.76 };

function mouthLayer(color, width, depth, lift, roughness) {
  const positions = [];
  const triangles = [];
  for (let index = 0; index <= 56; index += 1) {
    const u = index / 56;
    const side = 2 * u - 1;
    const x = 0.935 * side;
    const center = -0.23 + 0.38 * side * side + 0.07 * side + lift;
    const tapered = Math.pow(Math.max(0.001, Math.sin(Math.PI * u)), 0.58) * width;
    for (const y of [center - tapered, center + tapered]) {
      const radius = Math.max(0, 1 - (x / BODY.x) ** 2 - (y / BODY.y) ** 2);
      positions.push(x, y, BODY.z * Math.sqrt(radius) + depth);
    }
    if (index) {
      const edge = 2 * index;
      triangles.push(edge - 2, edge, edge - 1, edge, edge + 1, edge - 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide }));
}

function buildMoktak(scene, camera) {
  camera.position.set(0.12, 1.74, 10.2);
  camera.lookAt(0.12, 0.22, 0);
  const wood = woodTexture({ base: [163, 84, 42], contrast: [1.56, 1.15, 0.76], seed: 95671 });
  const varnish = new THREE.MeshPhysicalMaterial({
    color: 0xf1d6b5,
    map: wood,
    roughness: 0.33,
    clearcoat: 0.38,
    clearcoatRoughness: 0.21,
  });
  const bowl = new THREE.Group();
  bowl.position.x = -0.12;
  scene.add(bowl);
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 38), varnish);
  body.scale.set(BODY.x, BODY.y, BODY.z);
  bowl.add(body);
  bowl.add(mouthLayer(0xa85c31, 0.075, 0.011, -0.024, 0.41));
  bowl.add(mouthLayer(0x291205, 0.066, 0.019, 0, 0.91));
  bowl.add(mouthLayer(0x100805, 0.039, 0.024, 0.007, 0.98));

  const stem = new THREE.Mesh(new THREE.SphereGeometry(1, 26, 18), varnish);
  stem.position.set(0.60, 0.58, -0.09);
  stem.scale.set(0.263, 0.232, 0.219);
  stem.rotation.z = -0.43;
  bowl.add(stem);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.243, 0.092, 15, 46), varnish);
  handle.position.set(0.70, 0.86, -0.12);
  handle.scale.set(1, 1.17, 0.89);
  handle.rotation.set(0.09, -0.35, -0.48);
  bowl.add(handle);

  const malletMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xf1d7b9,
    map: wood,
    roughness: 0.34,
    clearcoat: 0.28,
    clearcoatRoughness: 0.29,
  });
  const grip = new THREE.Group();
  grip.position.set(1.29, -0.66, 0.74);
  scene.add(grip);
  const mallet = new THREE.Mesh(
    new THREE.LatheGeometry([
      [0, 0], [0.049, 0.009], [0.061, 0.035], [0.064, 0.15],
      [0.058, 0.38], [0.045, 0.76], [0.047, 0.96], [0.068, 1.075],
      [0.104, 1.139], [0.129, 1.20], [0.136, 1.255], [0.104, 1.319],
      [0.052, 1.355], [0, 1.374],
    ].map(([radius, y]) => new THREE.Vector2(radius, y)), 24),
    malletMaterial,
  );
  mallet.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1.19, 0.20, 0.45).normalize());
  grip.add(mallet);

  function position(hit) {
    const swing = Math.sin(Math.PI * hit ** 0.48);
    const vibration = hit > 0.20 ? 0.035 * (1 - hit) ** 3 * Math.sin((hit - 0.20) * 92) : 0;
    grip.rotation.set(0.1 * swing, -0.12 * swing, -0.53 * swing);
    bowl.rotation.set(vibration, -0.15, -0.07 + vibration);
  }

  position(0);
  return { position, wood };
}

function addLighting(scene, beads) {
  scene.add(new THREE.HemisphereLight(0xffedce, 0x6e432a, beads ? 1.60 : 1.46));
  const key = new THREE.DirectionalLight(0xfff0d7, beads ? 2.54 : 2.88);
  key.position.set(-3.5, 5, 6);
  const fill = new THREE.DirectionalLight(0xffd7a4, 0.52);
  fill.position.set(4.7, -0.15, 2.4);
  const rim = new THREE.DirectionalLight(0xffbd7c, beads ? 1.41 : 1.74);
  rim.position.set(1.5, 3.6, -5.5);
  scene.add(key, fill, rim);
}

export function createPracticeVisual(container, mode) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  } catch {
    return null;
  }

  const beads = mode === 'beads';
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(beads ? 34.4 : 27, 1, 0.1, 30);
  const { position, wood } = beads ? buildBeads(scene, camera) : buildMoktak(scene, camera);
  addLighting(scene, beads);

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = beads ? 1.01 : 1.05;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
  container.append(canvas);

  let frame = 0;
  let disposed = false;
  let startTime;
  let offset = 0;
  let from = 0;
  let target = 0;

  function render() {
    renderer.render(scene, camera);
  }

  function resize() {
    const { width, height } = container.getBoundingClientRect();
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    render();
  }

  function update(now) {
    const fraction = Math.min(1, Math.max(0, (now - startTime) / (beads ? 168 : 260)));
    if (beads) {
      const ease = 1 - (1 - fraction) ** 3;
      offset = from + (target - from) * ease;
      position(offset);
    } else {
      position(fraction);
    }
    render();
    frame = fraction < 1 ? requestAnimationFrame(update) : 0;
  }

  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  return {
    advance(step = 1) {
      if (disposed || !Number.isFinite(step) || step === 0) return;
      if (beads) {
        from = offset;
        target += Math.sign(step) * Math.min(4, Math.abs(step)) / BEAD_COUNT;
      }
      startTime = performance.now() - (beads ? 16 : 0);
      if (!frame) frame = requestAnimationFrame(update);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      const geometries = new Set();
      const materials = new Set();
      scene.traverse((object) => {
        if (object.isMesh) {
          geometries.add(object.geometry);
          materials.add(object.material);
        }
      });
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      wood.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
