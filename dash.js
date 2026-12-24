/* Customer home dashboard. app.js calls Dash.customer(el, ctx). Everything shown is real data. */
window.Dash = (() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const QUICK = [['🍛', 'Order food', { type: 'food' }], ['🔌', 'Charger', { type: 'errand', details: 'Pick up a charger from ' }],
    ['💊', 'Medicines', { type: 'errand', details: 'Pick up medicines from ' }], ['📄', 'Documents', { type: 'errand', details: 'Collect documents from ' }],
    ['🎂', 'Cake', { type: 'errand', details: 'Pick up a cake from ' }], ['✨', 'Anything else', { type: 'errand', details: '' }]];
  const STAGES = { open: [0, 'Finding your runner'], accepted: [1, 'A runner is on it'], picked: [2, 'On the way to you'] };
  const LEVELS = [[0, 'Fresh Dropper'], [1, 'First Drop'], [5, 'Regular'], [15, 'Street Legend'], [40, 'Drop Boss']];

  async function customer(el, c) {
    const { db, q, rpc, me, esc, rs, go, locate, every, g } = c;
    const first = esc(me.name.split(' ')[0]), h = new Date().getHours();
    const hello = h < 5 ? 'Late night cravings' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    el.innerHTML = `
      <section class="d-hero"><i class="orb o1"></i><i class="orb o2"></i>
        <div><p>${hello},</p><h1>${first} <span class="wave">👋</span></h1><button class="d-cta" id="dnew">Drop something</button></div>
        <div class="level"><div class="ring" id="ring"><b id="done">0</b><span>drops</span></div><p id="lvl"></p></div></section>
      <section class="quick">${QUICK.map((x, i) => `<button data-q="${i}" style="--d:${i * .05}s"><i>${x[0]}</i>${x[1]}</button>`).join('')}</section>
      <section class="d-live" id="live"></section>
      <div class="d-grid">
        <section class="panel dark"><h3>Runners around you</h3><div class="radar" id="radar"><i class="sweep"></i><em></em></div><p id="rtext">Looking around…</p></section>
        <section class="panel"><h3>Hotels open now</h3><div class="shops" id="shops"></div></section>
        <section class="panel"><h3>Your story so far</h3><div class="nums"><div><b id="nSpent">₹0</b><span>spent on completed orders</span></div><div><b id="nFee">₹0</b><span>of it on delivery</span></div></div></section>
        <section class="panel"><h3>Order again</h3><div id="recent"></div></section>
      </div>`;
    const $ = s => el.querySelector(s);
    const start = pre => { window.PREFILL = pre; go('new'); };
    $('#dnew').onclick = () => start(null);
    el.querySelectorAll('[data-q]').forEach(b => b.onclick = () => start(QUICK[b.dataset.q][2]));

    const count = (node, to, fmt = v => v) => { if (+node.dataset.v === to) return; node.dataset.v = to;
      if (still) return node.textContent = fmt(to);
      const t0 = performance.now(), step = t => { const k = Math.min(1, (t - t0) / 700); node.textContent = fmt(Math.round(to * (1 - (1 - k) ** 3))); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step); };

    q(db.from('hotels').select('*').eq('approved', true).eq('is_open', true)).then(list => {
      $('#shops').innerHTML = list.map((x, i) => `<button class="shop s${i % 4}" data-h="${x.id}"><b>${esc(x.name)}</b><span>${esc(x.address)}</span></button>`).join('') || '<p class="mut">No hotels are open right now.</p>';
      el.querySelectorAll('[data-h]').forEach(b => b.onclick = () => start({ type: 'food', hotel: b.dataset.h }));
    }).catch(console.error);

    let at = null;
    locate().then(p => { at = p; if (p) radar().catch(console.error); else $('#rtext').textContent = 'Allow location to see runners near you.'; });
    async function radar() {
      if (!at) return;
      const list = await rpc('nearby_runners', { p_lat: at[0], p_lng: at[1], p_km: 3 });
      $('#radar').querySelectorAll('.dot').forEach(d => d.remove());
      list.forEach(x => {
        const dy = x.lat - at[0], dx = (x.lng - at[1]) * Math.cos(at[0] * Math.PI / 180), a = Math.atan2(dy, dx), r = Math.min(1, x.km / 3) * 44 + 4;
        const d = document.createElement('i'); d.className = 'dot'; d.style.left = 50 + Math.cos(a) * r + '%'; d.style.top = 50 - Math.sin(a) * r + '%';
        d.title = `${x.km} km away`; $('#radar').appendChild(d);
      });
      $('#rtext').textContent = list.length ? `${list.length} online, nearest ${list[0].km} km away` : 'Nobody online within 3 km right now.';
    }

    let lastLive = '', lastRecent = '', wasLive = new Set();
    async function load() {
      const all = await q(db.from('orders').select('*').eq('customer_id', me.id).order('id', { ascending: false }).limit(200));
      const done = all.filter(o => o.status === 'completed'), live = all.filter(o => STAGES[o.status]);
      if (done.some(o => wasLive.has(o.id)) && window.FX) FX.burst();
      wasLive = new Set(live.map(o => o.id));
      count($('#done'), done.length);
      count($('#nSpent'), done.reduce((s, o) => s + Number(o.item_amount) + Number(o.fare), 0), rs);
      count($('#nFee'), done.reduce((s, o) => s + Number(o.fare), 0), rs);
      const i = LEVELS.filter(l => done.length >= l[0]).length - 1, next = LEVELS[i + 1];
      $('#lvl').textContent = next ? `${LEVELS[i][1]} · ${next[0] - done.length} more to ${next[1]}` : LEVELS[i][1];
      $('#ring').style.setProperty('--p', next ? (done.length - LEVELS[i][0]) / (next[0] - LEVELS[i][0]) * 100 : 100);

      const cards = await Promise.all(live.map(async o => {
        const [step, label] = STAGES[o.status];
        const otp = await q(db.from('order_otps').select('otp').eq('order_id', o.id).maybeSingle());
        const x = o.status === 'open' ? {} : await rpc('order_contacts', { p_id: o.id });
        return `<article class="track"><div class="t-top"><div><h2>${label}</h2><p>#${o.id} · ${esc(o.details)}</p>${x.runner ? `<p>${esc(x.runner.name)} · <a href="tel:${esc(x.runner.phone)}">Call</a></p>` : ''}</div>
          <div class="otp"><span>Delivery OTP</span><b>${esc(otp?.otp)}</b></div></div>
          <div class="lane"><i class="fill" style="width:${[6, 45, 80][step]}%"></i><span class="bike" style="left:${[6, 45, 80][step]}%">🛵</span><span class="home">🏠</span></div>
          <div class="marks">${['Placed', 'Accepted', 'Picked up'].map((m, n) => `<span class="${n <= step ? 'on' : ''}">${m}</span>`).join('')}<span>Delivered</span></div>
          <button class="sm" data-goto>Pay and details</button></article>`;
      }));
      const html = cards.join('') || '<div class="idle"><span>😴</span><p>Nothing on the way. Tap a tile above and someone nearby gets moving.</p></div>';
      if (html !== lastLive) { $('#live').innerHTML = lastLive = html; el.querySelectorAll('[data-goto]').forEach(b => b.onclick = () => go('orders')); }

      const again = done.slice(0, 4);
      const rh = again.map(o => `<button class="again" data-a="${o.id}"><span>${esc(o.details)}</span><b>${rs(Number(o.item_amount) + Number(o.fare))}</b></button>`).join('') || '<p class="mut">Your completed orders will show up here.</p>';
      if (rh !== lastRecent) { $('#recent').innerHTML = lastRecent = rh;
        el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { const o = again.find(x => x.id == b.dataset.a); start(o.type === 'food' ? { type: 'food', hotel: o.hotel_id } : { type: 'errand', details: o.details }); }); }
      await radar();
    }
    await every(9000, g, load);
  }
  return { customer };
})();
