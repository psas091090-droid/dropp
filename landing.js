/* Signed-out home page. app.js calls Landing.mount(brand, join) */
window.Landing = (() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const FARE = (window.CONFIG && window.CONFIG.FARE) || { base: 70, perKm: 10, urgent: 20 }; // keep same as admin Settings
  const rs = n => '₹' + Math.round(n).toLocaleString('en-IN');
  const WORDS = ['biryani', 'charger', 'tiffin', 'documents', 'cake', 'medicines'];
  const CRAVE = [['🍛', 'Biryani'], ['🔌', 'Charger'], ['☕', 'Coffee'], ['🎂', 'Cake'], ['📄', 'Documents'], ['💊', 'Medicines'], ['🥟', 'Momos'], ['🔑', 'Forgot keys']];
  const FLOW = {
    customer: [['📝', 'Say it', 'Pick from a hotel menu or type your task.'], ['🛵', 'Someone nearby takes it', 'See the delivery fee before you order.'], ['🔐', 'Share your OTP', 'Pay by UPI, collect, done.']],
    runner: [['📍', 'Go online', 'See live orders around you on the map.'], ['✅', 'Accept what suits you', 'On your way home, or full time.'], ['💸', 'Get paid by UPI', 'Money comes straight from the customer.']],
    hotel: [['🏪', 'Register', 'Add your hotel, location and UPI ID.'], ['📋', 'List dine-in prices', 'Edit your menu any time.'], ['🔔', 'Take orders', 'Confirm payment and hand over to the runner.']]
  };
  const NAMES = { customer: 'I want stuff', runner: 'I want to earn', hotel: 'I run a hotel' };

  function mount(B, join) {
    document.body.dataset.vibe = document.body.dataset.vibe || 'sunset';
    $('#view').innerHTML = `
    <div class="vibes" role="group" aria-label="Colour theme"><span>Pick your vibe</span>
      ${[['sunset', 'Sunset'], ['night', 'Neon night'], ['mint', 'Mint pop']].map(v => `<button data-vibe="${v[0]}">${v[1]}</button>`).join('')}</div>
    <section class="hero">
      <div class="copy"><h1>Someone nearby<br>will bring your<br><span id="word">biryani</span></h1>
        <p>Hotel food at dine-in prices, and quick errands done by people around you.</p>
        <div class="row"><button class="mag huge" data-join="customer">Join free</button><button class="alt mag" data-go="#calc">Check my price</button></div></div>
      <div class="scene"><div id="stage" role="img" aria-label="${B} runner delivering from a shop to a home"></div>
        <i class="sticker a">🍔</i><i class="sticker b">📦</i><i class="sticker c">⚡</i></div></section>

    <section class="crave rv"><h2>What do you need right now?</h2>
      <div class="chips">${CRAVE.map(c => `<button data-crave="${c[1]}"><i>${c[0]}</i>${c[1]}</button>`).join('')}</div>
      <p id="craveline" aria-live="polite">Tap one.</p></section>

    <section class="calc rv" id="calc"><div><h2>Do the maths yourself</h2><p>Type the price your delivery app shows, then the price at the hotel counter.</p>
        <label>Price on the app<input id="cApp" type="number" min="0" value="1000" inputmode="numeric"></label>
        <label>Price at the hotel<input id="cShop" type="number" min="0" value="700" inputmode="numeric"></label>
        <label>Distance: <b id="kmv"></b><input id="cKm" type="range" min="0.5" max="10" step="0.5" value="2"></label>
        <label class="chk"><input id="cUrg" type="checkbox"> Urgent</label></div>
      <div class="result" aria-live="polite"><p>With ${B} you pay about</p><output id="total"></output><p id="split"></p>
        <div class="bars"><span>App</span><i id="bApp"></i><span>${B}</span><i id="bUs"></i></div>
        <p id="verdict"></p><button class="mag" data-join="customer">Sign up and order</button></div></section>

    <section class="flow rv"><h2>How it works for you</h2>
      <div class="seg" role="tablist">${Object.keys(FLOW).map(k => `<button role="tab" data-role="${k}">${NAMES[k]}</button>`).join('')}</div>
      <div class="road"><i id="rider">🛵</i></div><div class="steps" id="steps"></div>
      <div class="row center"><button class="mag huge" id="flowjoin"></button></div></section>

    <section class="join rv"><div><h2>Your first drop starts here</h2>
        <p>One short form. Pick who you are, add your name, mobile, email and a password.</p>
        <ul><li>Free to sign up</li><li>Pay directly by UPI</li><li>Delivery fee shown before you order</li></ul></div>
      <div id="authbox"></div></section>
    <button class="fab mag" data-join="customer">Join free</button>`;

    const goJoin = (role, mode) => { join(role, mode); $('#authbox').scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' }); };
    $$('[data-join]').forEach(b => b.onclick = () => goJoin(b.dataset.join));
    $('#who').innerHTML = '<button class="sm alt" id="hlogin">Log in</button>';
    $('#hlogin').onclick = () => goJoin(undefined, 'login');
    $$('[data-go]').forEach(b => b.onclick = () => $(b.dataset.go).scrollIntoView({ behavior: 'smooth' }));
    $$('[data-vibe]').forEach(b => { if (b.tagName !== 'BUTTON') return; b.onclick = () => { document.body.dataset.vibe = b.dataset.vibe; mark(); }; });
    const mark = () => $$('.vibes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.vibe === document.body.dataset.vibe));
    mark();

    $$('[data-crave]').forEach(b => b.onclick = () => {
      $$('[data-crave]').forEach(x => x.classList.toggle('on', x === b));
      $('#craveline').innerHTML = `${b.dataset.crave}? <button class="sm" id="cj">Get it dropped</button>`;
      $('#cj').onclick = () => goJoin('customer');
      if (window.FX) FX.burst();
    });

    // calculator: honest result, also when ordering on the app is cheaper
    let shown = 0, raf;
    const count = to => { cancelAnimationFrame(raf); const from = shown, t0 = performance.now();
      const step = t => { const k = still ? 1 : Math.min(1, (t - t0) / 350); shown = from + (to - from) * k; $('#total') && ($('#total').textContent = rs(shown)); if (k < 1) raf = requestAnimationFrame(step); };
      raf = requestAnimationFrame(step); };
    const calc = () => {
      const app = +$('#cApp').value || 0, shop = +$('#cShop').value || 0, km = +$('#cKm').value;
      const fee = Math.ceil(FARE.base + FARE.perKm * km + ($('#cUrg').checked ? FARE.urgent : 0)), us = shop + fee, top = Math.max(app, us, 1);
      $('#kmv').textContent = km + ' km'; count(us);
      $('#split').textContent = `${rs(shop)} food + ${rs(fee)} delivery`;
      $('#bApp').style.width = app / top * 100 + '%'; $('#bUs').style.width = us / top * 100 + '%';
      $('#verdict').textContent = app > us ? `You keep ${rs(app - us)}.` : app < us ? `The app is ${rs(us - app)} cheaper for this one.` : 'Both cost the same.';
    };
    ['cApp', 'cShop', 'cKm', 'cUrg'].forEach(i => $('#' + i).oninput = calc); calc();

    const flow = role => {
      $$('.seg button').forEach(b => b.setAttribute('aria-selected', b.dataset.role === role));
      $('#steps').innerHTML = FLOW[role].map((s, i) => `<article class="tilt s${i + 1}" style="--d:${i * .09}s"><b>${s[0]}</b><h3>${s[1]}</h3><p>${s[2]}</p></article>`).join('');
      $('#flowjoin').textContent = { customer: 'Start ordering', runner: 'Start earning', hotel: 'Register my hotel' }[role];
      $('#flowjoin').onclick = () => goJoin(role);
    };
    $$('.seg button').forEach(b => b.onclick = () => flow(b.dataset.role)); flow('customer');

    // rotating word
    let n = 0;
    const timer = setInterval(() => { const w = $('#word'); if (!w) return clearInterval(timer); if (still) return;
      w.textContent = WORDS[++n % WORDS.length]; w.classList.remove('flip'); void w.offsetWidth; w.classList.add('flip'); }, 1900);

    if (!still && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 });
      $$('.rv').forEach(s => { s.classList.add('wait'); io.observe(s); });
      $$('.mag').forEach(b => {
        b.onpointermove = e => { const r = b.getBoundingClientRect(); b.style.translate = `${(e.clientX - r.left - r.width / 2) * .18}px ${(e.clientY - r.top - r.height / 2) * .3}px`; };
        b.onpointerleave = () => b.style.translate = '';
      });
      $('.hero').onpointermove = e => $$('.sticker').forEach((s, i) => s.style.translate = `${(e.clientX / innerWidth - .5) * (30 + i * 25)}px ${(e.clientY / innerHeight - .5) * (30 + i * 25)}px`);
    }
  }
  return { mount };
})();
