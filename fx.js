// Dropp 3D scene + brand motion, kept apart from app logic so the design is easy to change.
(() => {
  const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let stopScene = null, token = 0;

  async function hero(box) {
    stop(); const mine = ++token;
    let T, renderer;
    try {
      T = await import(THREE_URL);
      if (mine !== token) return;
      renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    } catch (e) { box.classList.add('no3d'); return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    box.appendChild(renderer.domElement);

    const scene = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, .1, 100);
    const world = new T.Group(); scene.add(world);
    scene.add(new T.HemisphereLight(0xffffff, 0x9a86ff, 2.2));
    const sun = new T.DirectionalLight(0xfff1d6, 2); sun.position.set(5, 9, 4); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7 }); scene.add(sun);

    const mat = c => new T.MeshStandardMaterial({ color: c, roughness: .55 });
    const add = (geo, color, x = 0, y = 0, z = 0, parent = world) => {
      const m = new T.Mesh(geo, mat(color)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
    };
    const B = (w, h, d) => new T.BoxGeometry(w, h, d), Cy = (a, b, h, n = 32) => new T.CylinderGeometry(a, b, h, n);

    // floating island and road
    add(Cy(4.3, 4.3, .35, 64), 0xbfb2ff, 0, -.2, 0);
    add(Cy(4.3, 2.2, 1.6, 64), 0x6a3dff, 0, -1.18, 0);
    const road = add(new T.RingGeometry(2.45, 3.35, 96), 0x2b2458, 0, -.015, 0); road.rotation.x = -Math.PI / 2; road.castShadow = false;
    for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2; add(B(.07, .012, .28), 0xffffff, Math.cos(a) * 2.9, 0, Math.sin(a) * 2.9).rotation.y = -a; }

    // shop, home, buildings, trees
    const shop = new T.Group(); world.add(shop); shop.position.set(-1, 0, .25);
    add(B(1.2, .9, .9), 0xffc21a, 0, .45, 0, shop);
    for (let i = 0; i < 6; i++) add(B(.21, .09, .42), i % 2 ? 0xffffff : 0xff4d2e, -.525 + i * .21, .74, .6, shop).rotation.x = .35;
    add(B(.3, .45, .03), 0x17123a, 0, .23, .46, shop);
    const home = new T.Group(); world.add(home); home.position.set(1.05, 0, -.3);
    add(B(.85, .7, .8), 0xffffff, 0, .35, 0, home);
    add(new T.ConeGeometry(.72, .55, 4), 0xff4d2e, 0, .97, 0, home).rotation.y = Math.PI / 4;
    add(B(.22, .36, .03), 0x6a3dff, 0, .18, .41, home);
    [[-.35, -1.2, 1.15, 0xff8a70], [.3, -1.4, .85, 0x00c98d], [-1.1, -.95, .65, 0x8f72ff]].forEach(([x, z, h, c]) => {
      add(B(.55, h, .55), c, x, h / 2, z);
      for (let y = .3; y < h - .15; y += .3) add(B(.36, .11, .02), 0xfff6c9, x, y, z + .29);
    });
    [[.35, 1.35], [1.5, .9], [-1.7, -.35], [3.8, .5], [-3.6, -1.4], [1.2, 3.65]].forEach(([x, z]) => {
      add(Cy(.04, .06, .3, 8), 0x7a4a2e, x, .15, z); add(new T.IcosahedronGeometry(.25, 0), 0x00c98d, x, .48, z);
    });

    // pickup and drop pins
    const pin = (x, z, c) => {
      const g = new T.Group(); world.add(g); g.position.set(x, 1.95, z);
      add(new T.SphereGeometry(.2, 24, 16), c, 0, 0, 0, g);
      add(new T.ConeGeometry(.16, .34, 24), c, 0, -.27, 0, g).rotation.x = Math.PI;
      add(new T.SphereGeometry(.07, 12, 8), 0xffffff, 0, .02, .17, g);
      const r = add(new T.TorusGeometry(.3, .025, 8, 40), c, x, .03, z); r.rotation.x = Math.PI / 2;
      return { g, r };
    };
    const pins = [pin(-1, .9, 0xff4d2e), pin(1.05, .35, 0x6a3dff)];

    // brand name on the delivery box
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const g2 = cv.getContext('2d'); g2.fillStyle = '#ff4d2e'; g2.fillRect(0, 0, 256, 256);
    g2.fillStyle = '#fff'; g2.textAlign = 'center'; g2.textBaseline = 'middle';
    g2.font = '800 76px "Bricolage Grotesque", system-ui, sans-serif'; g2.fillText(window.CONFIG.BRAND, 128, 132, 230);
    const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace;
    const boxMat = new T.MeshStandardMaterial({ map: tex, roughness: .5 });

    // runner on a scooter (front = +x)
    const bike = new T.Group(); world.add(bike); bike.scale.setScalar(1.65);
    const wheels = [-.42, .42].map(x => { const w = add(new T.TorusGeometry(.17, .075, 12, 24), 0x17123a, x, .25, 0, bike); add(B(.26, .045, .045), 0xffffff, 0, 0, 0, w); return w; });
    add(B(.7, .14, .28), 0x6a3dff, -.02, .36, 0, bike);
    add(B(.13, .55, .28), 0x6a3dff, .38, .58, 0, bike).rotation.z = .25;
    add(B(.06, .06, .44), 0x17123a, .31, .88, 0, bike);
    add(Cy(.13, .15, .42, 16), 0x00c98d, -.02, .76, 0, bike).rotation.z = -.22;
    add(new T.SphereGeometry(.16, 24, 16), 0xffc21a, .08, 1.14, 0, bike);
    add(B(.06, .08, .22), 0x17123a, .22, 1.14, 0, bike);
    const cargo = new T.Mesh(B(.46, .46, .46), boxMat); cargo.position.set(-.45, .74, 0); cargo.castShadow = true; bike.add(cargo);

    // speed trail
    const trail = Array.from({ length: 22 }, () => {
      const m = new T.Mesh(new T.SphereGeometry(.09, 8, 8), new T.MeshBasicMaterial({ color: 0xffc21a, transparent: true, depthWrite: false })); world.add(m); return m;
    });
    // falling parcels
    const drops = Array.from({ length: 7 }, (_, i) => {
      const m = new T.Mesh(B(.26, .26, .26), i % 3 ? mat([0xffc21a, 0x00c98d, 0x6a3dff][i % 3]) : boxMat);
      const a = i / 7 * Math.PI * 2; m.position.set(Math.cos(a) * 3.9, 1.4, Math.sin(a) * 3.9); m.userData.p = i / 7; scene.add(m); return m;
    });

    let mx = 0, my = 0, raf = 0, seen = true, t0 = performance.now();
    const move = e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; };
    addEventListener('pointermove', move, { passive: true });
    const size = () => {
      const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
      renderer.setSize(w, h, false); cam.aspect = w / h;
      const d = 14 * Math.max(1, 1.1 / cam.aspect);
      cam.position.set(0, d * .5, d * .87); cam.lookAt(0, .1, 0); cam.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(size); ro.observe(box); size();
    const at = (a, o) => o.position.set(Math.cos(a) * 2.9, 0, Math.sin(a) * 2.9);

    function frame(now) {
      const t = calm ? 1 : (now - t0) / 1000, a = t * .75 + .3;
      at(a, bike); bike.rotation.y = -a - Math.PI / 2; bike.position.y = Math.abs(Math.sin(t * 9)) * .025;
      wheels.forEach(w => w.rotation.z = -t * 12);
      trail.forEach((m, i) => { at(a - .36 - i * .035, m); m.position.y = .55 + Math.sin(i + t * 8) * .04; m.scale.setScalar(1 - i / 24); m.material.opacity = .85 * (1 - i / 22); });
      pins.forEach((p, i) => { p.g.position.y = 1.95 + Math.sin(t * 2.4 + i * 2) * .12; p.g.rotation.y = Math.sin(t) * .5; const k = (t * .8 + i * .5) % 1; p.r.scale.setScalar(.6 + k * 1.4); });
      drops.forEach(m => { const k = (t * .16 + m.userData.p) % 1; m.position.y = 3.4 - k * 4.2; m.rotation.set(t + k * 6, t * .7, 0); m.scale.setScalar(Math.sin(k * Math.PI)); });
      world.position.y = Math.sin(t * .9) * .1;
      world.rotation.y += (mx * .7 + Math.sin(t * .2) * .12 - world.rotation.y) * .05;
      world.rotation.x += (my * .15 - world.rotation.x) * .05;
      renderer.render(scene, cam);
    }
    function loop(now) { frame(now); raf = !calm && seen && !document.hidden ? requestAnimationFrame(loop) : 0; }
    const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) kick(); }); io.observe(box);
    document.addEventListener('visibilitychange', kick); kick();

    stopScene = () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      removeEventListener('pointermove', move); document.removeEventListener('visibilitychange', kick);
      scene.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); tex.dispose(); renderer.dispose(); renderer.domElement.remove();
    };
  }
  function stop() { token++; stopScene?.(); stopScene = null; }

  // brand intro: letters drop in
  function intro() {
    try { if (calm || sessionStorage.getItem('intro')) return; sessionStorage.setItem('intro', '1'); } catch (e) { return; }
    const d = document.createElement('div'); d.id = 'intro'; d.setAttribute('aria-hidden', 'true');
    [...window.CONFIG.BRAND].forEach((c, i) => { const s = document.createElement('span'); s.textContent = c; s.style.animationDelay = i * .09 + 's'; d.appendChild(s); });
    document.body.appendChild(d); setTimeout(() => d.remove(), 1900);
  }

  // confetti burst on success
  function burst() {
    if (calm) return;
    for (let i = 0; i < 46; i++) {
      const p = document.createElement('i'); p.className = 'bit';
      p.style.background = ['#ff4d2e', '#6a3dff', '#ffc21a', '#00c98d'][i % 4]; document.body.appendChild(p);
      const a = Math.random() * Math.PI * 2, r = 90 + Math.random() * 170;
      p.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r + 120}px) rotate(${Math.random() * 720}deg)`, opacity: 0 }],
        { duration: 900 + Math.random() * 500, easing: 'cubic-bezier(.1,.8,.3,1)' }).onfinish = () => p.remove();
    }
  }

  // 3D tilt that follows the pointer
  if (!calm && matchMedia('(hover: hover)').matches) {
    let last;
    addEventListener('pointermove', e => {
      const el = e.target.closest?.('.tilt');
      if (last && last !== el) last.style.transform = '';
      if (el) { const r = el.getBoundingClientRect(); el.style.transform = `perspective(700px) rotateY(${((e.clientX - r.left) / r.width - .5) * 10}deg) rotateX(${(.5 - (e.clientY - r.top) / r.height) * 10}deg)`; }
      last = el;
    }, { passive: true });
  }

  window.FX = { hero, stop, intro, burst };
})();
