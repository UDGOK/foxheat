import * as THREE from 'three';

export function createFlow(canvas, isHeating) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  const camera = new THREE.OrthographicCamera(0, 1, 1, 0, 0.1, 10);
  camera.position.z = 2;
  const scene = new THREE.Scene();
  const material = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.28 });
  const segments = 90;
  const strands = Array.from({ length: 21 }, () => {
    const geometry = new THREE.BufferGeometry();
    const position = new THREE.BufferAttribute(new Float32Array((segments + 1) * 3), 3);
    geometry.setAttribute('position', position.setUsage(THREE.DynamicDrawUsage));
    const line = new THREE.Line(geometry, material);
    line.frustumCulled = false;
    scene.add(line);
    return line;
  });
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame;
  function draw(ms) {
    const warm = isHeating();
    material.color.setHex(warm ? 0xffb272 : 0x9fffe6);
    strands.forEach((line, index) => {
      const position = line.geometry.attributes.position;
      for (let j = 0; j <= segments; j++) {
        const t = j / segments;
        const x = 0.99 - 0.87 * t + 0.033 * Math.sin(t * 9);
        const y = (warm ? 0.91 - 0.52 * t : 0.17 + 0.42 * t)
          + (0.02 + 0.08 * t) * Math.sin(t * 12 + ms * 0.00045)
          + (index / 20 - 0.5) * (0.015 + 0.065 * Math.sin(t * 6) ** 2);
        position.setXYZ(j, x, 1 - y, 0);
      }
      position.needsUpdate = true;
    });
    renderer.render(scene, camera);
    if (!reduced.matches) frame = requestAnimationFrame(draw);
  }
  function refresh() {
    cancelAnimationFrame(frame);
    if (!document.hidden) draw(reduced.matches ? 0 : performance.now());
  }
  function resize() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    refresh();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  reduced.addEventListener('change', refresh);
  document.addEventListener('visibilitychange', refresh);
  resize();
  return { refresh, dispose() {
    cancelAnimationFrame(frame);
    observer.disconnect();
    reduced.removeEventListener('change', refresh);
    document.removeEventListener('visibilitychange', refresh);
    strands.forEach(line => line.geometry.dispose());
    material.dispose();
    renderer.dispose();
  } };
}
