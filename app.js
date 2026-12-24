const C = window.CONFIG;
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rs = n => '₹' + Number(n || 0).toLocaleString('en-IN');
let db, me, tab, timer, maps = [], watchId, pos, online = false, radius = 3, lastPush = 0, gen = 0;

function toast(m) { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(t._h); t._h = setTimeout(() => t.style.display = 'none', 3500); }
async function q(p) { const { data, error } = await p; if (error) { toast(error.message); throw error; } return data; }
const rpc = (f, a) => q(db.rpc(f, a));

function locate() {
  return new Promise(res => {
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition(p => res(pos = [p.coords.latitude, p.coords.longitude]),
      () => { toast('Allow location access, or tap the map to pick a place'); res(null); },
      { enableHighAccuracy: true, timeout: 10000 });
  });
}
function mkMap(id, at, onPick) {
  const m = L.map(id).setView(at || pos || C.CENTER, 14);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap', maxZoom: 19 }).addTo(m);
  maps.push(m);
  if (onPick) {
    let mk;
    m.pick = ll => { mk ? mk.setLatLng(ll) : mk = L.circleMarker(ll, { radius: 9, color: '#ff5a36', fillOpacity: .8 }).addTo(m); onPick(ll); };
    m.on('click', e => m.pick([e.latlng.lat, e.latlng.lng]));
    if (at) m.pick(at);
  }
  return m;
}
const upiLink = (id, name, amt) => `upi://pay?pa=${encodeURIComponent(id)}&pn=${encodeURIComponent(name)}&am=${Number(amt).toFixed(2)}&cu=INR`;
const payLine = (id, name, amt) => id ? `<div class="row"><a href="${esc(upiLink(id, name, amt))}">Pay ${rs(amt)} by UPI</a><span class="mut">UPI ID: <b>${esc(id)}</b></span></div>` : '<p class="mut">UPI ID is not set yet</p>';

/* ---------- shell ---------- */
const TABS = {
  customer: { new: 'New order', orders: 'My orders', nearby: 'Nearby runners', profile: 'Profile' },
  runner: { live: 'Live orders', orders: 'My tasks', dues: 'Dues', profile: 'Profile' },
  hotel: { horders: 'Orders', menu: 'Menu', hotel: 'Hotel details', profile: 'Profile' },
  admin: { report: 'Reports', live: 'Orders', users: 'Users', hotels: 'Hotels', pay: 'Payments', issues: 'Issues', settings: 'Settings' }
};
const HELLO = { customer: 'what can we bring you today?', runner: 'here is what is moving around you.', hotel: 'here is your kitchen at a glance.', admin: 'here is how the business is doing.' };
function cleanup() { clearInterval(timer); maps.forEach(m => m.remove()); maps = []; }
async function go(t) {
  cleanup(); tab = t; const g = ++gen;
  document.body.classList.remove('out'); document.body.classList.add('app');
  $('#nav').innerHTML = Object.entries(TABS[me.role]).map(([k, v]) => `<button data-tab="${k}" class="${k === t ? 'on' : ''}">${v}</button>`).join('');
  const el = document.createElement('div'); el.innerHTML = '<p class="mut">Loading…</p>'; el.className = `page p-${t}`;
  const banner = document.createElement('section'); banner.className = 'banner';
  banner.innerHTML = `<div><h1>${TABS[me.role][t]}</h1><p>Hi ${esc(me.name.split(' ')[0])}, ${HELLO[me.role]}</p></div><span aria-hidden="true">${esc(C.BRAND)}</span>`;
  $('#view').replaceChildren(banner, el);
  const V = me.role === 'admin' ? ADMIN[t] : VIEWS[t];
  try { await V(el, g); } catch (e) { console.error(e); el.innerHTML = '<div class="card">Could not load. Please try again.</div>'; }
}
function every(ms, g, fn) { const run = () => g === gen && !document.hidden && fn().catch(console.error); timer = setInterval(run, ms); return fn(); }

/* ---------- auth ---------- */
function landing() {
  if ($('#authbox')) return;
  const B = esc(C.BRAND);
  document.body.classList.add('out'); document.body.classList.remove('app');
  $('#view').innerHTML = `<section class="hero">
    <div class="copy"><h1>Someone nearby<br>will bring it.</h1>
      <p>Hotel food at dine-in prices, and quick errands done by runners near you.</p>
      <div class="row"><button data-join="customer">Order now</button><button class="alt" data-join="runner">Become a runner</button></div></div>
    <div id="stage" role="img" aria-label="${B} runner delivering from a shop to a home"></div></section>
  <div class="ticker" aria-hidden="true"><div>${'<span>Biryani</span><span>Charger</span><span>Tiffin</span><span>Prescriptions</span><span>Cake</span><span>Documents</span><span>Coffee</span>'.repeat(4)}</div></div>
  <section class="steps">
    <article class="tilt s1"><b>1</b><h3>Say what you need</h3><p>Pick from a hotel menu or describe your task.</p></article>
    <article class="tilt s2"><b>2</b><h3>A nearby runner picks it up</h3><p>On-route or registered, you choose.</p></article>
    <article class="tilt s3"><b>3</b><h3>Collect with your OTP</h3><p>Pay directly by UPI and get your items.</p></article></section>
  <section class="join"><div><h2>Run a hotel?</h2><p>Add your dine-in menu and get orders directly.</p><button class="alt" data-join="hotel">Register your hotel</button></div><div id="authbox"></div></section>`;
  document.querySelectorAll('[data-join]').forEach(b => b.onclick = () => {
    authView('signup', b.dataset.join); $('#authbox').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  FX.intro(); FX.hero($('#stage'));
}
function authView(mode = 'login', role) {
  cleanup(); gen++; $('#nav').innerHTML = ''; $('#who').innerHTML = ''; landing();
  if (!db) return $('#authbox').innerHTML = '<div class="card"><h2>Setup pending</h2><p>Add your Supabase URL and publishable key in config.js (see README).</p></div>';
  const s = mode === 'signup';
  $('#authbox').innerHTML = `<form class="card" id="af"><h2>${s ? 'Create account' : 'Log in'}</h2>
  ${s ? `<label>I am a</label><select name="role"><option value="customer">Customer</option><option value="runner">Runner</option><option value="hotel">Hotel</option></select>
  <div id="rt" hidden><label>Runner type</label><select name="runner_type"><option value="commuter">On-route runner (along my own route)</option><option value="registered">Registered delivery runner</option></select></div>
  <label>Name</label><input name="name" required maxlength="60"><label>Mobile (10 digits)</label><input name="phone" required pattern="[0-9]{10}" inputmode="numeric">` : ''}
  <label>Email</label><input name="email" type="email" required autocomplete="email">
  <label>Password</label><input name="password" type="password" required minlength="8" autocomplete="${s ? 'new-password' : 'current-password'}">
  <div class="row"><button>${s ? 'Sign up' : 'Log in'}</button><button type="button" class="alt" id="sw">${s ? 'Log in' : 'New account'}</button></div></form>`;
  $('#sw').onclick = () => authView(s ? 'login' : 'signup');
  if (s) {
    const sel = $('[name=role]'), sync = () => $('#rt').hidden = sel.value !== 'runner';
    if (role) sel.value = role;
    sel.onchange = sync; sync();
  }
  $('#af').onsubmit = async e => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)), b = e.submitter; b.disabled = true;
    const { data, error } = s
      ? await db.auth.signUp({ email: f.email, password: f.password, options: { data: { role: f.role, name: f.name, phone: f.phone, runner_type: f.runner_type } } })
      : await db.auth.signInWithPassword({ email: f.email, password: f.password });
    b.disabled = false;
    if (error) return toast(error.message);
    if (!data.session) return toast('We sent a confirmation link to your email. Confirm it, then log in.');
    await start(true);
  };
}
async function start(fresh) {
  const { data: { session } } = await db.auth.getSession();
  if (!session) return authView();
  FX.stop(); document.body.classList.remove('out');
  me = await q(db.from('profiles').select('*').eq('id', session.user.id).single());
  $('#who').innerHTML = `<span class="mut">${esc(me.name)} · ${me.role}</span> <button class="sm alt" data-logout>Log out</button>`;
  if (me.blocked) return $('#view').innerHTML = '<div class="card">Your account is blocked.</div>';
  if (fresh) await rpc('log_login');
  go(Object.keys(TABS[me.role])[0]);
}

/* ---------- order cards (all roles) ---------- */
async function orderCards(list) {
  if (!list.length) return '<div class="card mut">No orders yet.</div>';
  const out = await Promise.all(list.map(async o => {
    const live = ['open', 'accepted', 'picked'].includes(o.status);
    const x = live ? await rpc('order_contacts', { p_id: o.id }) : {};
    const mine = me.id === o.runner_id, cust = me.id === o.customer_id;
    let h = `<div class="card"><div class="row"><b>#${o.id}</b><span class="tag">${o.status}</span><span class="tag">${o.type} · ${o.mode === 'now' ? 'Urgent' : 'Saver'}</span></div>
    <p>${esc(o.details)}</p><p class="mut">From: ${esc(o.pickup_label)}<br>To: ${esc(o.drop_address)} (${o.trip_km} km)</p>
    <p>Items: <b>${rs(o.item_amount)}</b> ${o.item_paid ? '<span class="ok">paid ✓</span>' : ''} · Delivery: <b>${rs(o.fare)}</b> ${o.fare_paid ? '<span class="ok">paid ✓</span>' : ''}</p>`;
    const btn = (a, label, cls = '') => `<button class="sm ${cls}" data-act="${a}" data-id="${o.id}">${label}</button>`;
    const acts = [];
    if (x.runner && !mine) h += `<p>Runner: <b>${esc(x.runner.name)}</b> · <a href="tel:${esc(x.runner.phone)}">${esc(x.runner.phone)}</a></p>`;
    if (x.customer && mine) h += `<p>Customer: <b>${esc(x.customer.name)}</b> · <a href="tel:${esc(x.customer.phone)}">${esc(x.customer.phone)}</a></p>`;
    if (cust) {
      if (live) {
        const otp = await q(db.from('order_otps').select('otp').eq('order_id', o.id).maybeSingle());
        h += `<p>Delivery OTP: <span class="big">${esc(otp?.otp)}</span><br><span class="mut">Share it only once the items are in your hand.</span></p>`;
      }
      if (o.status === 'accepted' || o.status === 'picked') {
        if (o.type === 'food' && !o.item_paid) h += '<h3>Pay the hotel</h3>' + payLine(x.hotel_upi, 'Hotel order ' + o.id, o.item_amount);
        if (o.status === 'picked' && !o.fare_paid) {
          const amt = Number(o.fare) + (o.type === 'errand' && !o.item_paid ? Number(o.item_amount) : 0);
          h += '<h3>Pay the runner</h3>' + payLine(x.runner?.upi, x.runner?.name || 'Runner', amt);
        }
      }
      if (o.status === 'open') acts.push(btn('cancel', 'Cancel', 'alt'));
      if (o.status === 'completed' && !o.rating) acts.push(...[1, 2, 3, 4, 5].map(n => `<button class="sm alt" data-act="rate" data-val="${n}" data-id="${o.id}">${n}★</button>`));
    }
    if (mine && o.status === 'accepted') {
      if (o.type === 'errand' && !o.item_paid) acts.push(btn('set_bill', 'Change bill amount', 'alt'));
      acts.push(btn('picked', 'Items picked up'));
      if (!o.item_paid) acts.push(btn('release', 'Release task', 'alt'));
    }
    if (mine && o.status === 'picked') {
      if (o.type === 'errand' && !o.item_paid && o.item_amount > 0) acts.push(btn('item_paid', `Received ${rs(o.item_amount)} for items`, 'alt'));
      if (!o.fare_paid) acts.push(btn('fare_paid', `Received ${rs(o.fare)} delivery fee`, 'alt'));
      acts.push(btn('complete', 'Enter OTP and complete'));
    }
    if (me.role === 'hotel' && o.type === 'food' && !o.item_paid && ['accepted', 'picked'].includes(o.status)) acts.push(btn('item_paid', `Received ${rs(o.item_amount)} payment`));
    if (me.role === 'admin' && live) acts.push(btn('cancel', 'Admin cancel', 'alt'));
    if (cust || mine) acts.push(`<button class="sm alt" data-issue="${o.id}">Problem report</button>`);
    return h + `<div class="row">${acts.join('')}</div></div>`;
  }));
  return out.join('');
}
async function liveList(el, g, filter) {
  let last = '';
  await every(8000, g, async () => {
    const list = await q(filter(db.from('orders').select('*')).order('id', { ascending: false }).limit(30));
    const html = await orderCards(list);
    if (html !== last) el.innerHTML = last = html; // redraw only on change
  });
}

/* ---------- views ---------- */
const VIEWS = {
  async new(el) {
    const [hotels] = await Promise.all([q(db.from('hotels').select('*').eq('approved', true).eq('is_open', true)), locate()]);
    el.innerHTML = `<form class="card" id="of"><div class="col"><h2>What do you need?</h2>
    <select name="type"><option value="food">Food (dine-in price)</option><option value="errand">Errand / pick something up</option></select>
    <div id="food"><label>Hotel</label><select name="hotel"><option value="">Select</option>${hotels.map(h => `<option value="${h.id}">${esc(h.name)} — ${esc(h.address)}</option>`).join('')}</select><div id="items"></div></div>
    <div id="errand" hidden><label>Task</label><textarea name="details" rows="3" maxlength="500" placeholder="Example: Pick up a charger from XYZ store"></textarea>
      <label>Estimated item cost (₹, max 2000)</label><input name="estimate" type="number" min="0" max="2000" value="0">
      <label>Pickup place name</label><input name="plabel" maxlength="200"><label>Tap the map to set pickup</label><div class="map" id="pm"></div></div>
    </div><div class="col"><label>Drop address</label><input name="address" required maxlength="300"><label>Drop location (tap the map to change)</label><div class="map" id="dm"></div>
    <label>How soon?</label><select name="mode"><option value="saver">Saver: any runner</option><option value="now">Urgent: registered runner</option></select>
    <div id="qt" class="card" style="margin-top:10px">Delivery fee: select locations</div><button>Place order</button></div></form>`;
    const f = $('#of'); let drop, pick, menu = [], pm;
    const hotel = () => hotels.find(h => h.id === f.hotel.value);
    const total = () => [...f.querySelectorAll('[data-item]')].reduce((s, i) => s + i.value * menu.find(m => m.id === i.dataset.item).price, 0);
    const quote = async () => {
      const h = hotel(), p = f.type.value === 'food' ? h && [h.lat, h.lng] : pick;
      if (!p || !drop) return $('#qt').textContent = 'Delivery fee: select pickup and drop';
      const [r] = await rpc('quote', { p_plat: p[0], p_plng: p[1], p_dlat: drop[0], p_dlng: drop[1], p_mode: f.mode.value });
      const item = f.type.value === 'food' ? total() : Number(f.estimate.value);
      $('#qt').innerHTML = `Items ${rs(item)} + Delivery ${rs(r.fare)} (${r.km} km) = <span class="big">${rs(item + Number(r.fare))}</span>`;
    };
    mkMap('dm', pos, ll => { drop = ll; quote(); });
    f.onchange = async e => {
      if (e.target.name === 'type') {
        const food = f.type.value === 'food'; $('#food').hidden = !food; $('#errand').hidden = food;
        if (!food && !pm) pm = mkMap('pm', null, ll => { pick = ll; quote(); });
      }
      if (e.target.name === 'hotel') {
        menu = f.hotel.value ? await q(db.from('menu_items').select('*').eq('hotel_id', f.hotel.value).eq('available', true).order('name')) : [];
        $('#items').innerHTML = menu.map(m => `<div class="row"><span class="grow">${esc(m.name)} · <b>${rs(m.price)}</b><br><span class="mut">updated ${new Date(m.updated_at).toLocaleDateString('en-IN')}</span></span><input data-item="${m.id}" type="number" min="0" max="20" value="0" style="width:70px" aria-label="${esc(m.name)} quantity"></div>`).join('') || (f.hotel.value ? '<p class="mut">The menu is empty</p>' : '');
      }
      quote();
    };
    f.onsubmit = async e => {
      e.preventDefault(); const food = f.type.value === 'food', b = e.submitter;
      if (!drop) return toast('Select the drop location on the map');
      if (!food && !pick) return toast('Select the pickup location on the map');
      b.disabled = true;
      try {
        await rpc('create_order', {
          p_type: f.type.value, p_mode: f.mode.value, p_hotel: food ? f.hotel.value || null : null,
          p_items: food ? [...f.querySelectorAll('[data-item]')].filter(i => +i.value > 0).map(i => ({ id: i.dataset.item, qty: +i.value })) : [],
          p_details: f.details.value, p_estimate: +f.estimate.value || 0, p_plabel: f.plabel.value,
          p_plat: pick?.[0] ?? null, p_plng: pick?.[1] ?? null, p_address: f.address.value, p_dlat: drop[0], p_dlng: drop[1]
        });
        toast('Order is live'); FX.burst(); go('orders');
      } finally { b.disabled = false; }
    };
  },

  async nearby(el, g) {
    await locate();
    el.innerHTML = '<div class="card"><h2 id="nh">Searching…</h2><div class="map" id="nm"></div><div id="nl"></div><p class="mut">Locations are approximate to protect privacy.</p></div>';
    if (!pos) return $('#nh').textContent = 'Allow location access to see nearby runners';
    const m = mkMap('nm', pos), layer = L.layerGroup().addTo(m);
    L.circleMarker(pos, { radius: 8, color: '#5b3df5' }).addTo(m).bindTooltip('You');
    await every(10000, g, async () => {
      const r = await rpc('nearby_runners', { p_lat: pos[0], p_lng: pos[1], p_km: 3 });
      layer.clearLayers();
      r.forEach(x => L.circleMarker([x.lat, x.lng], { radius: 8, color: '#ff5a36', fillOpacity: .8 }).addTo(layer));
      $('#nh').textContent = r.length ? `${r.length} runners within 3 km, nearest ${r[0].km} km` : 'No runners online within 3 km';
      $('#nl').innerHTML = r.map(x => `<p>${x.km} km · ${x.runner_type === 'registered' ? 'Registered' : 'On-route'} · ${x.rating ? x.rating + '★' : 'new'} · ${x.jobs} jobs</p>`).join('');
    });
  },

  async live(el, g) {
    if (!me.approved) return el.innerHTML = '<div class="card"><h2>Approval pending</h2><p>An admin will verify your ID and approve you. Meanwhile, add your phone and UPI ID in Profile.</p></div>';
    el.innerHTML = `<div class="card"><div class="row"><button id="on">${online ? 'Online ✓ (go offline)' : 'Go online'}</button>
      <select id="rad" class="grow">${[1, 2, 3, 5].map(n => `<option value="${n}" ${n === radius ? 'selected' : ''}>${n} km radius</option>`).join('')}</select></div>
      <p class="mut">Keep the app open. Your location stops updating when it is closed.</p><h2 id="lh"></h2><div class="map" id="lm"></div></div><div id="ll"></div>`;
    await locate();
    const m = mkMap('lm', pos), layer = L.layerGroup().addTo(m);
    const load = async () => {
      if (!pos) return $('#lh').textContent = 'Allow location access';
      if (online) await rpc('set_location', { p_online: true, p_lat: pos[0], p_lng: pos[1] });
      const r = await rpc('open_orders', { p_lat: pos[0], p_lng: pos[1], p_km: radius });
      $('#lh').textContent = `${r.length} live orders within ${radius} km`;
      layer.clearLayers(); r.forEach(o => L.circleMarker([o.pickup_lat, o.pickup_lng], { radius: 8, color: '#ff5a36', fillOpacity: .8 }).addTo(layer));
      $('#ll').innerHTML = r.map(o => `<div class="card"><div class="row"><span class="big">${rs(o.earn)}</span><span class="mut">you earn</span><span class="tag">${o.type}</span>${o.mode === 'now' ? '<span class="tag">Urgent</span>' : ''}</div>
        <p>${esc(o.pickup_label)}</p><p class="mut">Pickup ${o.away_km} km away · trip ${o.trip_km} km · items ${rs(o.item_amount)}</p><button data-accept="${o.id}">Accept</button></div>`).join('');
    };
    $('#rad').onchange = e => { radius = +e.target.value; load(); };
    $('#on').onclick = async () => {
      if (!online && !pos && !await locate()) return;
      await rpc('set_location', { p_online: !online, p_lat: pos?.[0] ?? null, p_lng: pos?.[1] ?? null });
      online = !online; watch(); $('#on').textContent = online ? 'Online ✓ (go offline)' : 'Go online';
    };
    await every(10000, g, load);
  },

  async orders(el, g) { await liveList(el, g, s => s.eq(me.role === 'runner' ? 'runner_id' : 'customer_id', me.id)); },

  async dues(el) {
    const [rows, pays, s] = await Promise.all([
      q(db.from('dues').select('*').eq('runner_id', me.id).order('id', { ascending: false })),
      q(db.from('settlements').select('*').eq('runner_id', me.id).order('id', { ascending: false }).limit(10)),
      q(db.from('settings').select('*').single())]);
    const due = rows.reduce((a, r) => a + Number(r.amount), 0);
    el.innerHTML = `<div class="card"><p class="mut">Platform due (limit ${rs(s.dues_limit)})</p><p class="big">${rs(due)}</p>
      ${due > 0 ? payLine(s.platform_upi, C.BRAND, due) + `<form id="sf"><label>Paid amount</label><input name="amt" type="number" step="0.01" max="${due}" value="${due}" required><label>UPI reference (UTR) number</label><input name="utr" required><div class="row"><button>Send for verification</button></div></form>` : ''}</div>
      <div class="card"><h3>Payments</h3>${pays.map(p => `<p>${rs(p.amount)} · ${esc(p.utr)} · <span class="tag">${p.status}</span></p>`).join('') || '<p class="mut">None yet</p>'}
      <h3>Ledger</h3>${rows.slice(0, 30).map(r => `<p>${rs(r.amount)} · ${esc(r.note)}</p>`).join('') || '<p class="mut">Empty</p>'}</div>`;
    const f = $('#sf'); if (f) f.onsubmit = async e => { e.preventDefault(); await rpc('submit_settlement', { p_amount: +f.amt.value, p_utr: f.utr.value }); toast('Sent'); go('dues'); };
  },

  async profile(el) {
    me = await q(db.from('profiles').select('*').eq('id', me.id).single());
    el.innerHTML = `<form class="card" id="pf"><h2>Profile</h2><label>Name</label><input name="name" value="${esc(me.name)}" required><label>Mobile</label><input name="phone" value="${esc(me.phone)}" pattern="[0-9]{10}" required>
      <label>UPI ID ${me.role === 'runner' ? '(you get paid here)' : '(optional)'}</label><input name="upi" value="${esc(me.upi_id)}">
      ${me.role === 'runner' ? `<p class="mut">${me.runner_type === 'registered' ? 'Registered runner' : 'On-route runner'} · ${me.approved ? 'Approved ✓' : 'Approval pending'}</p>` : ''}<div class="row"><button>Save</button></div></form>`;
    $('#pf').onsubmit = async e => { e.preventDefault(); const f = e.target; await rpc('save_profile', { p_name: f.name.value, p_phone: f.phone.value, p_upi: f.upi.value }); toast('Saved'); };
  },

  async horders(el, g) {
    const h = await q(db.from('hotels').select('*').eq('owner_id', me.id).maybeSingle());
    if (!h) return el.innerHTML = '<div class="card">Fill in "Hotel details" first.</div>';
    await liveList(el, g, s => s.eq('hotel_id', h.id));
  },

  async hotel(el) {
    const [h] = await Promise.all([q(db.from('hotels').select('*').eq('owner_id', me.id).maybeSingle()), locate()]);
    el.innerHTML = `<form class="card" id="hf"><h2>Hotel details</h2><p>${h ? h.approved ? '<span class="ok">Approved ✓</span>' : 'Admin approval pending' : 'Register your hotel'}</p>
      <label>Name</label><input name="name" value="${esc(h?.name)}" required><label>Address</label><input name="address" value="${esc(h?.address)}" required>
      <label>UPI ID</label><input name="upi" value="${esc(h?.upi_id)}" required><label>Location (accurate if you are at the hotel, otherwise tap the map)</label><div class="map" id="hm"></div>
      <label><input type="checkbox" name="open" ${!h || h.is_open ? 'checked' : ''}> Accepting orders</label>
      <p class="mut">Changing name, UPI or location needs approval again.</p><button>Save</button></form>`;
    let at = h ? [h.lat, h.lng] : null;
    mkMap('hm', at || pos, ll => at = ll);
    $('#hf').onsubmit = async e => {
      e.preventDefault(); const f = e.target;
      if (!at) return toast('Select the location on the map');
      await rpc('save_hotel', { p_name: f.name.value, p_address: f.address.value, p_lat: at[0], p_lng: at[1], p_upi: f.upi.value, p_open: f.open.checked });
      toast('Saved'); go('hotel');
    };
  },

  async menu(el) {
    const h = await q(db.from('hotels').select('id').eq('owner_id', me.id).maybeSingle());
    if (!h) return el.innerHTML = '<div class="card">Fill in "Hotel details" first.</div>';
    const items = await q(db.from('menu_items').select('*').eq('hotel_id', h.id).order('name'));
    el.innerHTML = `<form class="card" id="nf"><h2>New item (dine-in price)</h2><div class="row"><input class="grow" name="n" placeholder="Dish" required maxlength="80"><input class="grow" name="p" type="number" min="1" step="0.01" placeholder="₹" required><button>Add</button></div></form>
      ${items.map(i => `<form class="card mf" data-id="${i.id}"><b>${esc(i.name)}</b><div class="row"><input class="grow" name="p" type="number" min="1" step="0.01" value="${i.price}" aria-label="price"><label><input type="checkbox" name="a" ${i.available ? 'checked' : ''}> Available</label><button class="sm">Update</button></div></form>`).join('')}`;
    $('#nf').onsubmit = async e => { e.preventDefault(); await q(db.from('menu_items').insert({ hotel_id: h.id, name: e.target.n.value.trim(), price: +e.target.p.value })); go('menu'); };
    el.querySelectorAll('.mf').forEach(f => f.onsubmit = async e => { e.preventDefault(); await q(db.from('menu_items').update({ price: +f.p.value, available: f.a.checked, updated_at: new Date().toISOString() }).eq('id', f.dataset.id)); toast('Updated'); });
  }
};

/* ---------- admin ---------- */
const adminBtn = (a, id, flag, label) => `<button class="sm ${flag ? '' : 'alt'}" data-admin="${a}" data-id="${id}" data-flag="${flag}">${label}</button>`;
const ADMIN = {
  async report(el) {
    const r = await rpc('admin_report'), u = r.users, o = r.orders;
    const stat = (l, v) => `<div class="card tilt"><p class="mut">${l}</p><p class="big">${v}</p></div>`;
    el.innerHTML = `<div class="stats">${stat('Customers', u.customer || 0)}${stat('Runners', u.runner || 0)}${stat('Hotels', u.hotel || 0)}
      ${stat('Live orders', (o.open || 0) + (o.accepted || 0) + (o.picked || 0))}${stat('Completed', o.completed || 0)}${stat('Cancelled', o.cancelled || 0)}${stat('Platform fees', rs(r.fees))}${stat('Dues pending', rs(r.due))}</div>
      <div class="card scroll"><h3>Last 7 days</h3><table><tr><th>Day</th><th>Signups</th><th>Logins</th><th>Orders</th><th>Completed</th></tr>${r.days.map(d => `<tr><td>${d.day}</td><td>${d.signups}</td><td>${d.logins}</td><td>${d.orders}</td><td>${d.completed}</td></tr>`).join('')}</table></div>`;
  },
  async live(el, g) { await liveList(el, g, s => s); },
  async users(el) {
    const u = await q(db.from('profiles').select('*').order('created_at', { ascending: false }).limit(200));
    el.innerHTML = u.map(p => `<div class="card"><b>${esc(p.name)}</b> <span class="tag">${p.role}${p.runner_type ? ' · ' + p.runner_type : ''}</span><p class="mut">${esc(p.phone)} · ${new Date(p.created_at).toLocaleDateString('en-IN')}${p.blocked ? ' · BLOCKED' : ''}</p>
      <div class="row">${p.role === 'runner' ? adminBtn('approve_user', p.id, !p.approved, p.approved ? 'Remove approval' : 'Approve') : ''}${p.id !== me.id ? adminBtn('block_user', p.id, !p.blocked, p.blocked ? 'Unblock' : 'Block') : ''}</div></div>`).join('');
  },
  async hotels(el) {
    const h = await q(db.from('hotels').select('*').order('created_at', { ascending: false }));
    el.innerHTML = h.map(x => `<div class="card"><b>${esc(x.name)}</b><p class="mut">${esc(x.address)} · UPI ${esc(x.upi_id)}</p><a href="https://www.openstreetmap.org/?mlat=${x.lat}&mlon=${x.lng}#map=18/${x.lat}/${x.lng}" target="_blank" rel="noopener">Map</a>
      <div class="row">${adminBtn('approve_hotel', x.id, !x.approved, x.approved ? 'Remove approval' : 'Approve')}</div></div>`).join('') || '<div class="card mut">No hotels yet</div>';
  },
  async pay(el) {
    const p = await q(db.from('settlements').select('*, profiles(name,phone)').eq('status', 'pending').order('id'));
    el.innerHTML = p.map(x => `<div class="card"><b>${esc(x.profiles?.name)}</b> ${esc(x.profiles?.phone)}<p>${rs(x.amount)} · UTR ${esc(x.utr)}</p><p class="mut">Approve only after checking your bank statement.</p>
      <div class="row">${adminBtn('approve_pay', x.id, true, 'Approve')}${adminBtn('reject_pay', x.id, false, 'Reject')}</div></div>`).join('') || '<div class="card mut">No pending payments</div>';
  },
  async issues(el) {
    const i = await q(db.from('issues').select('*, profiles(name,phone)').eq('resolved', false).order('id'));
    el.innerHTML = i.map(x => `<div class="card"><b>Order #${x.order_id}</b> · ${esc(x.profiles?.name)} ${esc(x.profiles?.phone)}<p>${esc(x.message)}</p><div class="row">${adminBtn('resolve_issue', x.id, true, 'Resolved')}</div></div>`).join('') || '<div class="card mut">No open issues</div>';
  },
  async settings(el) {
    const s = await q(db.from('settings').select('*').single());
    const F = { base_fare: 'Base fare ₹', per_km: 'Per km ₹', now_extra: '"Urgent" extra ₹', commission_pct: 'Commission %', min_fee: 'Minimum platform fee ₹', dues_limit: 'Runner due limit ₹', max_km: 'Max trip km' };
    el.innerHTML = `<form class="card" id="st"><h2>Settings</h2>${Object.entries(F).map(([k, l]) => `<label>${l}</label><input name="${k}" type="number" step="0.01" min="0" value="${s[k]}" required>`).join('')}
      <label>Platform UPI ID (runner dues are paid here)</label><input name="platform_upi" value="${esc(s.platform_upi)}"><div class="row"><button>Save</button></div></form>`;
    $('#st').onsubmit = async e => { e.preventDefault(); await rpc('save_settings', { p: Object.fromEntries(new FormData(e.target)) }); toast('Saved'); };
  }
};

/* ---------- runner location + clicks ---------- */
function watch() {
  if (watchId != null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  if (!online) return;
  watchId = navigator.geolocation.watchPosition(p => {
    pos = [p.coords.latitude, p.coords.longitude];
    if (online && Date.now() - lastPush > 20000) { lastPush = Date.now(); db.rpc('set_location', { p_online: true, p_lat: pos[0], p_lng: pos[1] }).then(() => {}); }
  }, () => {}, { enableHighAccuracy: true });
}
// keep the runner online while on another tab
setInterval(() => { if (online && pos && me) db.rpc('set_location', { p_online: true, p_lat: pos[0], p_lng: pos[1] }).then(() => {}); }, 60000);

document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.tab) return go(d.tab);
  if (!('logout' in d || d.accept || d.act || d.issue || d.admin)) return;
  b.disabled = true;
  try {
    if ('logout' in d) {
      if (online) await db.rpc('set_location', { p_online: false, p_lat: null, p_lng: null });
      online = false; watch(); me = null; await db.auth.signOut(); authView();
    } else if (d.accept) { await rpc('accept_order', { p_id: +d.accept }); toast('Accepted'); FX.burst(); go('orders'); }
    else if (d.act) {
      let v = d.val ?? null;
      if (d.act === 'complete') v = prompt('Customer\'s 4-digit OTP');
      if (d.act === 'set_bill') v = prompt('Actual bill amount (₹)');
      if ((d.act === 'complete' || d.act === 'set_bill') && !v) return;
      if (['cancel', 'release', 'fare_paid', 'item_paid'].includes(d.act) && !confirm('Are you sure?')) return;
      const r = await rpc('order_action', { p_id: +d.id, p_action: d.act, p_value: v });
      toast(r === 'wrong_otp' ? 'Wrong OTP' : 'Done'); if (d.act === 'complete' && r === 'ok') FX.burst(); go(tab);
    } else if (d.issue) {
      const m = prompt('What went wrong?');
      if (m) { await rpc('report_issue', { p_id: +d.issue, p_msg: m }); toast('Sent to admin'); }
    } else if (d.admin) { await rpc('admin_action', { p_action: d.admin, p_id: d.id, p_flag: d.flag === 'true' }); go(tab); }
  } catch (err) { console.error(err); } finally { b.disabled = false; }
});

(function init() {
  document.title = C.BRAND; $('#brand').textContent = C.BRAND; $('#tag').textContent = C.TAGLINE;
  if (!/^https?:/.test(C.SUPABASE_URL)) return authView(); // show the design even before setup
  db = supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KEY);
  start(false).catch(e => { console.error(e); authView(); });
})();
