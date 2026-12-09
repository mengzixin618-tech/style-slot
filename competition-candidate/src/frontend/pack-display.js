import * as THREE from 'three';

export const tabletopY = -.563;

export function createPackDisplay(scene) {
  const group = new THREE.Group();
  scene.add(group);
  function canvasMap(w,h,paint) {
    const canvas=Object.assign(document.createElement('canvas'),{width:w,height:h});
    paint(canvas.getContext('2d'),w,h);
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    return map;
  }
  const shade = canvasMap(96, 96, (ctx, w, h) => {
    const fade = ctx.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
    fade.addColorStop(0, '#100d0ae5');
    fade.addColorStop(.46, '#18130fa4');
    fade.addColorStop(.78, '#1b17114e');
    fade.addColorStop(1, '#201b1500');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
  }, true);
  function shadow(x, z, w, h) {
    const material = new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false, toneMapped: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, tabletopY + .002, z);
    group.add(mesh);
    return mesh;
  }
  const bagShadow = shadow(0, .032, 1.42, .64);
  const cardShadows = [-.81, -.27, .27, .81].map(x => shadow(x, .18, .51, .47));
  return {
    shade(retreat, float) {
      bagShadow.material.opacity = (1 - retreat) * (.66 - .07 * float);
      bagShadow.scale.setScalar(1 + .035 * float);
      for (const mesh of cardShadows) mesh.material.opacity = .61 * retreat;
    },
    dispose() {
      group.traverse(mesh => {
        if (mesh.isMesh) mesh.geometry.dispose();
      });
      for (const mesh of [bagShadow, ...cardShadows]) mesh.material.dispose();
      shade.dispose();
    },
  };
}
