import * as THREE from 'three';

const BREW_TIME = 2700;
const COFFEE_START = 0.11;
const COFFEE_END = 0.88;
const CUP_SIZE = 0.68;
const MIN_GAIN = 0.0001;

function material(color, roughness = 0.64, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function lathe(points, finish) {
  const profile = points.map(([radius, height]) => new THREE.Vector2(radius, height));
  return new THREE.Mesh(new THREE.LatheGeometry(profile, 48), finish);
}

function horizontal(geometry, finish) {
  const mesh = new THREE.Mesh(geometry, finish);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

function buildCup(scene) {
  const ivory = material(0xe3ded0, 0.76);
  const rim = material(0xf5edda, 0.53);
  const sleeve = material(0xc5ab77, 0.92);
  const cup = new THREE.Group();
  const surface = new THREE.Group();
  cup.position.y = -0.62;
  scene.add(cup);

  cup.add(lathe([
    [0, 0.02], [0.445, 0.02], [0.465, 0.07], [0.476, 0.20],
    [0.523, 0.53], [0.581, 0.91], [0.628, 1.23], [CUP_SIZE, 1.44],
    [0.647, 1.46], [0.629, 1.42], [0.577, 1.22], [0.526, 0.89],
    [0.472, 0.53], [0.424, 0.22], [0.406, 0.15], [0, 0.15],
  ], ivory));

  cup.add(lathe([
    [0.495, 0.335], [0.547, 0.665], [0.571, 0.81], [0.579, 0.83], [0.573, 0.844],
    [0.564, 0.83], [0.544, 0.674], [0.492, 0.340],
  ], sleeve));
  cup.add(lathe([
    [0.635, 1.39], [0.675, 1.40], [0.694, 1.43], [0.694, 1.468],
    [0.68, 1.493], [0.648, 1.498], [0.63, 1.483], [0.628, 1.448],
  ], rim));

  surface.add(horizontal(new THREE.CircleGeometry(1, 48), material(0x3e1c0c, 0.28)));
  const crema = horizontal(new THREE.RingGeometry(0.91, 0.994, 48), material(0xa05b2d, 0.48));
  crema.position.y = 0.009;
  surface.add(crema);

  const circles = [0, 1, 2].map((index) => {
    const ripple = horizontal(new THREE.RingGeometry(0.88, 1, 28), new THREE.MeshBasicMaterial({
      color: 0xb97445, transparent: true, opacity: 0, depthWrite: false,
    }));
    ripple.position.set(-0.046, 0.013 + index * 0.005, 0.014);
    surface.add(ripple);
    return ripple;
  });
  cup.add(surface);

  return {
    sleeve,
    update(fill, time) {
      const height = 0.19 + 1.08 * fill;
      surface.visible = fill > 0.01;
      surface.position.y = height;
      surface.scale.set(0.42 + 0.164 * fill, 1, 0.42 + 0.164 * fill);
      for (let index = 0; index < circles.length; index += 1) {
        const ripple = circles[index];
        const spread = (time * 3.2 + index / circles.length) % 1;
        ripple.scale.setScalar(0.11 + 0.74 * spread);
        ripple.material.opacity = time <= COFFEE_END ? 0.54 * (1 - spread) * Math.min(1, 4 * fill) : 0;
      }
      return cup.position.y + height;
    },
  };
}

function buildPour(scene) {
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.018, 1, 12, 1), material(0x824919, 0.34));
  stream.position.x = -0.045;
  scene.add(stream);
  const dropletGeometry = new THREE.SphereGeometry(0.034, 9, 6);
  const drops = Array.from({ length: 4 }, () => {
    const drop = new THREE.Mesh(dropletGeometry, stream.material);
    drop.scale.y = 1.48;
    scene.add(drop);
    return drop;
  });

  const nozzleHeight = 1.66;
  const steel = material(0x636662, 0.34, 0.69);
  const nozzle = lathe([
    [0, 1.68], [0.067, 1.68], [0.093, 1.75], [0.095, 1.86], [0.14, 1.91], [0.14, 1.95], [0, 1.95],
  ], steel);
  nozzle.position.x = -0.045;
  scene.add(nozzle);

  return function update(elapsed, landing) {
    const flowing = elapsed > COFFEE_START && elapsed < COFFEE_END;
    const length = Math.max(0.01, nozzleHeight - landing);
    stream.visible = flowing;
    stream.scale.set(0.89 + 0.12 * Math.sin(elapsed * 81), length, 1);
    stream.position.y = landing + length / 2;
    nozzle.visible = elapsed > 0 && elapsed < 1;
    for (let index = 0; index < drops.length; index += 1) {
      const drop = drops[index];
      const progress = (elapsed * 7 + index / drops.length) % 1;
      drop.visible = flowing && progress > 0.20;
      drop.position.set(-0.045 + 0.017 * Math.sin(progress * 7 + index), nozzleHeight - length * progress, 0.018);
    }
  };
}

function startBrewingSound(context, soundVolume) {
  const now = context.currentTime + 0.018;
  const duration = BREW_TIME / 1000;
  const master = context.createGain();
  master.gain.value = soundVolume;
  master.connect(context.destination);

  const sample = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
  const samples = sample.getChannelData(0);
  let brownNoise = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const whiteNoise = Math.random() * 2 - 1;
    brownNoise = brownNoise * 0.94 + whiteNoise * 0.06;
    samples[index] = 0.76 * brownNoise + 0.24 * whiteNoise;
  }
  const runoff = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const runoffGain = context.createGain();
  runoff.buffer = sample;
  filter.type = 'bandpass';
  filter.Q.value = 0.64;
  filter.frequency.setValueAtTime(1760, now);
  filter.frequency.exponentialRampToValueAtTime(1030, now + duration * 0.72);
  filter.frequency.exponentialRampToValueAtTime(690, now + duration);
  runoffGain.gain.setValueAtTime(MIN_GAIN, now);
  runoffGain.gain.setValueAtTime(MIN_GAIN, now + duration * 0.10);
  runoffGain.gain.exponentialRampToValueAtTime(0.54, now + duration * 0.26);
  runoffGain.gain.exponentialRampToValueAtTime(0.31, now + duration * 0.76);
  runoffGain.gain.exponentialRampToValueAtTime(MIN_GAIN, now + duration * 0.95);
  runoff.connect(filter).connect(runoffGain).connect(master);

  const pump = context.createOscillator();
  const pumpGain = context.createGain();
  pump.type = 'triangle';
  pump.frequency.setValueAtTime(77, now);
  pump.frequency.linearRampToValueAtTime(66, now + duration * 0.88);
  pumpGain.gain.setValueAtTime(MIN_GAIN, now);
  pumpGain.gain.exponentialRampToValueAtTime(0.039, now + 0.15);
  pumpGain.gain.exponentialRampToValueAtTime(0.019, now + duration * 0.76);
  pumpGain.gain.exponentialRampToValueAtTime(MIN_GAIN, now + duration * 0.89);
  pump.connect(pumpGain).connect(master);
  pump.start(now);
  pump.stop(now + duration * 0.91);
  runoff.start(now);
  runoff.onended = () => master.disconnect();
}

const SLEEVE_COLORS = { gift: 0xb8a375, self: 0xceba85, delivery: 0xa8a182 };

export function createCoffeeVisual(container) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  } catch {
    return null;
  }
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(29, 1, 0.1, 22);
  camera.position.set(1.75, 4.45, 5.3);
  camera.lookAt(0, 0.50, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
  container.append(canvas);

  scene.add(new THREE.HemisphereLight(0xfff1dd, 0x918471, 2.03));
  const key = new THREE.DirectionalLight(0xfff3d8, 2.48);
  key.position.set(-2, 5, 4);
  const rim = new THREE.DirectionalLight(0xffd1a2, 1.08);
  rim.position.set(2, 2, -3);
  scene.add(key, rim);
  const cup = buildCup(scene);
  const pour = buildPour(scene);
  let frame = 0;
  let timeout;
  let active = false;
  let disposed = false;
  let context;
  let done;
  let started;

  function draw(time) {
    const fill = Math.max(0, Math.min(1, (time - COFFEE_START) / (COFFEE_END - COFFEE_START)));
    const surface = cup.update(fill, time);
    pour(time, surface);
    renderer.render(scene, camera);
  }

  function finish() {
    cancelAnimationFrame(frame);
    frame = 0;
    active = false;
    draw(1);
    const callback = done;
    done = undefined;
    callback?.();
  }

  function iterate(now) {
    const time = Math.max(0, (now - started) / BREW_TIME);
    if (time >= 1) {
      clearTimeout(timeout);
      finish();
      return;
    }
    draw(time);
    frame = requestAnimationFrame(iterate);
  }

  function resize() {
    const { width, height } = container.getBoundingClientRect();
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    draw(active ? Math.min(1, (performance.now() - started) / BREW_TIME) : started === undefined ? 0 : 1);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  return {
    pour({ kind, volume = 0, onDone } = {}) {
      if (disposed || active) return false;
      done = onDone;
      cup.sleeve.color.setHex(Object.hasOwn(SLEEVE_COLORS, kind) ? SLEEVE_COLORS[kind] : SLEEVE_COLORS.gift);
      active = true;
      started = performance.now();
      draw(0);
      frame = requestAnimationFrame(iterate);
      timeout = setTimeout(finish, BREW_TIME + 40);
      if (volume > 0) {
        const AudioContext = globalThis.AudioContext ?? globalThis.webkitAudioContext;
        const brewStart = started;
        try {
          context ??= new AudioContext();
          context.resume().then(() => {
            if (!disposed && active && started === brewStart) startBrewingSound(context, Math.min(1, volume));
          }).catch(() => {});
        } catch {
          // Brewing remains usable when the browser blocks audio.
        }
      }
      return true;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(frame);
      clearTimeout(timeout);
      observer.disconnect();
      if (context) context.close().catch(() => {});
      const geometries = new Set();
      const materials = new Set();
      scene.traverse((object) => {
        if (object.isMesh) {
          geometries.add(object.geometry);
          materials.add(object.material);
        }
      });
      for (const geometry of geometries) geometry.dispose();
      for (const finish of materials) finish.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
