import * as THREE from 'three';
import { RoomEnvironment } from './assets/pack-vendor/RoomEnvironment.js';

function texture(width, height, color = false) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return map;
}

function paperGrain() {
  const map = texture(192, 192);
  const context = map.image.getContext('2d');
  const pixels = context.createImageData(192, 192);
  let seed = 2026;
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const grain = (seed >>> 24) * .24;
    pixels.data.set([116 + grain, 200 + grain * .8, 116 + grain, 255], i);
  }
  context.putImageData(pixels, 0, 0);
  return map;
}

function makeSurface(material, capacity) {
  const geometry = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
    geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(capacity * size), size)
      .setUsage(THREE.DynamicDrawUsage));
  }
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return { geometry, mesh, count: 0 };
}

export function createPackRenderer(canvas, invalidate) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, .1, 15);
  camera.position.z = 3.4;
  camera.updateMatrixWorld();
  const bag = new THREE.Group();
  scene.add(bag);

  const room = new RoomEnvironment();
  const generator = new THREE.PMREMGenerator(renderer);
  const environment = generator.fromScene(room, .04);
  scene.environment = environment.texture;
  scene.environmentIntensity = .82;
  room.dispose();
  generator.dispose();
  const key = new THREE.DirectionalLight(0xfff8ed, 2.35);
  key.position.set(-2, 3, 4);
  const rim = new THREE.DirectionalLight(0xf4f7ff, 1.3);
  rim.position.set(2, 2, -3);
  scene.add(key, rim);

  const prints = [texture(512, 512, true), texture(512, 512, true), texture(512, 128, true)];
  prints[2].wrapS = THREE.RepeatWrapping;
  for (const map of prints) map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const grain = paperGrain();
  const paper = { side: THREE.DoubleSide, metalness: 0, roughness: .96, roughnessMap: grain,
    bumpMap: grain, bumpScale: .00065 };
  const satin = { side: THREE.DoubleSide, metalness: 0, roughness: .43, sheen: .95,
    sheenColor: 0x766e79, sheenRoughness: .42, clearcoat: .10, clearcoatRoughness: .41 };
  const materials = [
    new THREE.MeshStandardMaterial({ ...paper, map: prints[0], color: 0xfff5e4 }),
    new THREE.MeshStandardMaterial({ ...paper, map: prints[1], color: 0xf6f1e8 }),
    new THREE.MeshStandardMaterial({ ...paper, color: 0xe7ddcf }),
    new THREE.MeshStandardMaterial({ ...paper, color: 0x595048 }),
    new THREE.MeshPhysicalMaterial({ ...satin, map: prints[2] }),
    new THREE.MeshPhysicalMaterial({ ...satin, color: 0x27242a }),
    new THREE.MeshStandardMaterial({ color: 0x262327, roughness: .82, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x443e43, metalness: .55, roughness: .42, side: THREE.DoubleSide }),
  ];
  // Each surface stays allocated as the knot shrinks or the inner wall becomes visible.
  const surfaces = materials.map((material, index) => makeSurface(material,
    [288, 288, 246, 144, 4608, 2280, 3360, 2160][index]));
  for (const surface of surfaces) bag.add(surface.mesh);

  const seamMaterial = new THREE.MeshBasicMaterial({ color: 0xffecd0, transparent: true, opacity: 0,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const seam = new THREE.Mesh(new THREE.PlaneGeometry(.77, .11), seamMaterial);
  seam.rotation.x = -Math.PI / 2;
  bag.add(seam);

  const dot = texture(32, 32, true);
  const ctx = dot.image.getContext('2d');
  const gradient = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  gradient.addColorStop(0, '#fff');
  gradient.addColorStop(.32, '#fff');
  gradient.addColorStop(1, '#fff0');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 32, 32);
  const count = 108, origin = new THREE.Vector3(), point = new THREE.Vector3();
  const array = new Float32Array(count * 3), velocities = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3), tint = new THREE.Color();
  for (let i = 0; i < count; i++) tint.setHex(i % 4 === 0 ? 0xb58a53 : 0xfaf4e9).toArray(colors, i * 3);
  const particlesGeometry = new THREE.BufferGeometry();
  const particlePositions = new THREE.BufferAttribute(array, 3).setUsage(THREE.DynamicDrawUsage);
  particlesGeometry.setAttribute('position', particlePositions);
  particlesGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const particlesMaterial = new THREE.PointsMaterial({ size: .044, map: dot, vertexColors: true,
    transparent: true, depthWrite: false, alphaTest: .04, toneMapped: false });
  const sparks = new THREE.Points(particlesGeometry, particlesMaterial);
  sparks.visible = false;
  sparks.frustumCulled = false;
  scene.add(sparks);

  let width = 0, height = 0, pixelRatio = 0, burstTime = -Infinity, idle = false, onScreen = true;
  const visibility = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen) invalidate();
  });
  visibility.observe(canvas);

  function print(atlas) {
    prints.forEach((map, index) => {
      const { width, height } = map.image;
      map.image.getContext('2d').drawImage(atlas, index === 1 ? 512 : 0, index === 2 ? 512 : 0,
        width, height, 0, 0, width, height);
      map.needsUpdate = true;
    });
  }

  function triangle(a, b, c) {
    const surface = surfaces[a.k];
    const { position, normal, uv } = surface.geometry.attributes;
    for (const vertex of [a, b, c]) {
      const i = surface.count++;
      position.setXYZ(i, vertex.world[0], -vertex.world[1], vertex.world[2]);
      normal.setXYZ(i, vertex.normal[0], -vertex.normal[1], vertex.normal[2]);
      uv.setXY(i, vertex.u, 1 - vertex.v);
    }
  }

  function updateGeometry() {
    for (const { geometry, count } of surfaces) {
      geometry.setDrawRange(0, count);
      for (const attribute of Object.values(geometry.attributes)) {
        attribute.clearUpdateRanges();
        if (count) attribute.addUpdateRange(0, count * attribute.itemSize);
        attribute.needsUpdate = true;
      }
    }
  }

  function draw({ w, h, pixelsPerUnit, angle, tilt, pose, time, top, lip }) {
    const ratio = Math.min(1.75, devicePixelRatio || 1);
    if (width !== w || height !== h || pixelRatio !== ratio) {
      width = w;
      height = h;
      pixelRatio = ratio;
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(h / (2 * 3.4 * pixelsPerUnit)));
      camera.setViewOffset(w, h, w * .015, h * .01, w, h);
    }
    const breathe = idle ? Math.sin(time / 830) : 0;
    bag.position.y = breathe * .004;
    bag.rotation.set(-tilt + breathe * .007, angle, 0);
    bag.updateMatrixWorld();

    const leak = THREE.MathUtils.smoothstep(pose.pull, .65, 1);
    seam.position.set(0, -top - .012, 0);
    seam.scale.y = Math.max(.025, (lip * 2 - .008) / .11);
    seamMaterial.opacity = Math.max(leak * .8, pose.opening * .76);
    seam.visible = seamMaterial.opacity > 0;

    const age = Math.max(0, (time - burstTime) / 1000);
    sparks.visible = age < .86;
    if (sparks.visible) {
      for (let i = 0; i < array.length; i += 3) {
        array[i] = origin.x + velocities[i] * age;
        array[i + 1] = origin.y + velocities[i + 1] * age - 2.7 * age * age;
        array[i + 2] = origin.z + velocities[i + 2] * age;
      }
      particlePositions.needsUpdate = true;
      particlesMaterial.opacity = Math.min(1, (1 - age / .86) * 2);
    }
    renderer.render(scene, camera);
    if (onScreen && (idle || sparks.visible)) invalidate();
  }

  function burst([x, y, z]) {
    origin.set(x, -y, z).applyMatrix4(bag.matrixWorld);
    for (let i = 0; i < count; i++) {
      const azimuth = i * 2.39996;
      const spread = .28 + Math.random() * 1.8;
      velocities.set([Math.cos(azimuth) * spread, .46 + Math.random() * 1.55,
        Math.sin(azimuth) * spread * .58], i * 3);
    }
    burstTime = performance.now();
    invalidate();
  }

  return {
    print, triangle, updateGeometry, draw, burst,
    beginGeometry() { for (const surface of surfaces) surface.count = 0; },
    project([x, y, z]) {
      point.set(x, -y, z).applyMatrix4(bag.matrixWorld).project(camera);
      return [(point.x + 1) * width / 2, (1 - point.y) * height / 2];
    },
    setIdle(value) { idle = value; invalidate(); },
    dispose() {
      visibility.disconnect();
      for (const { geometry, mesh } of surfaces) { geometry.dispose(); mesh.material.dispose(); }
      for (const map of [...prints, grain, dot]) map.dispose();
      seam.geometry.dispose(); seamMaterial.dispose();
      particlesGeometry.dispose(); particlesMaterial.dispose();
      environment.dispose(); renderer.dispose();
    },
  };
}
