/* Runner home dashboard. app.js calls RDash.runner(el, ctx). Everything shown is real data. */
window.RDash = (() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  async function runner(el, c) {
    const { db, q, rpc, me, esc, rs, go, locate, every, g, isOnline, toggle } = c;
    if (!me.approved) return el.innerHTML = '<div class="card"><h2>Approval pending</h2><p>An admin will verify your ID and approve you. Meanwhile, add your phone and UPI ID in Profile.</p></div>';
    const first = esc(me.name.split(' ')[0]);
    el.innerHTML = `
      <section class="d-hero r-hero"><i class="orb o1"></i><i class="orb o2"></i>
        <div><p>${first}, you earned today</p><h1 id="today">₹0</h1>
          <div class="goal"><i id="gbar"></i></div><p class="small"><span id="gtext"></span> <button class="sm" id="gset">Set daily goal</button></p></div>
        <div class="power"><button id="pw" aria-pressed="false"><b>⏻</b></button><p id="pwt"></p></div></section>
      <section class="r-stats">
        <div class="r-s a"><span>Last 7 days</span><b id="week">₹0</b></div><div class="r-s b"><span>All time</span><b id="rtot">₹0</b></div>
        <div class="r-s c"><span>Jobs done</span><b id="jobs">0</b></div><div class="r-s d"><span>Rating</span><b id="rating">New</b></div>
        <div class="r-s e"><span>Per job average</span><b id="avg">₹0</b></div><div class="r-s f"><span>Distance delivered</span><b id="km">0 km</b></div></section>
      <section id="active"></section>
      <div class="d-grid r-grid">
        <section class="panel dark"><h3>Orders around you</h3><div class="radar" id="radar"><i class="sweep"></i><em></em></div>
          <p id="rtext">Looking around…</p><select id="rad" aria-label="Radius"><option value="1">1 km</option><option value="3" selected>3 km</option><option value="5">5 km</option></select></section>
        <section class="panel"><h3>Grab one</h3><div id="open"><p class="mut">Loading…</p></div></section>
        <section class="panel"><h3>Earnings, last 7 days</h3><div class="chart" id="chart"></div></section>
        <section class="panel"><h3>Platform dues</h3><p class="big" id="due">₹0</p><div class="meter"><i id="dbar"></i></div><p class="mut" id="dtext"></p><button class="sm alt" id="pay">Pay dues</button></section>
        <section class="panel wide"><h3>Recent jobs</h3><div id="hist"></div></section>
      </div>`;
    const $ = s => el.querySelector(s);
    const GK = 'dropp-goal-' + me.id;
    let goal = 500; try { goal = +localStorage.getItem(GK) || 500; } catch {}
    let at = null, km = 3, todayEarn = 0, lastOpen = '', lastActive = '';

    const count = (node, to, fmt) => { if (node.dataset.v === String(to)) return; node.dataset.v = to;
      if (still) return node.textContent = fmt(to);
      const t0 = performance.now(), step = t => { const k = Math.min(1, (t - t0) / 800); node.textContent = fmt(Math.round(to * (1 - (1 - k) ** 3) * 10) / 10); if (k < 1) requestAnimationFrame(step); else node.textContent = fmt(to); };
      requestAnimationFrame(step); };
    const paintGoal = () => { $('#gbar').style.width = Math.min(100, todayEarn / goal * 100) + '%';
      $('#gtext').textContent = todayEarn >= goal ? `Goal of ${rs(goal)} reached 🎉` : `${rs(goal - todayEarn)} to your ${rs(goal)} goal`; };
    const paintPower = () => { const on = isOnline(); $('#pw').setAttribute('aria-pressed', on); $('#pwt').textContent = on ? 'You are online' : 'Tap to go online'; el.querySelector('.r-hero').classList.toggle('live', on); };
    paintPower();
    $('#pw').onclick = async () => { $('#pw').disabled = true; try { await toggle(); paintPower(); } finally { $('#pw').disabled = false; } };
    $('#gset').onclick = () => { const v = +prompt('Daily goal (₹)', goal); if (v > 0) { goal = Math.round(v); try { localStorage.setItem(GK, goal); } catch {} paintGoal(); } };
    $('#pay').onclick = () => go('dues');
    $('#rad').onchange = e => { km = +e.target.value; around().catch(console.error); };

    async function around() {
      if (!at) return;
      const list = await rpc('open_orders', { p_lat: at[0], p_lng: at[1], p_km: km });
      $('#radar').querySelectorAll('.dot').forEach(d => d.remove());
      list.forEach(o => {
        const a = Math.atan2(o.pickup_lat - at[0], (o.pickup_lng - at[1]) * Math.cos(at[0] * Math.PI / 180)), r = Math.min(1, o.away_km / km) * 44 + 4;
        const d = document.createElement('i'); d.className = 'dot'; d.style.left = 50 + Math.cos(a) * r + '%'; d.style.top = 50 - Math.sin(a) * r + '%'; d.title = `${rs(o.earn)}, ${o.away_km} km`; $('#radar').appendChild(d);
      });
      $('#rtext').textContent = `${list.length} live order${list.length === 1 ? '' : 's'}` + (list.length ? `, worth ${rs(list.reduce((s, o) => s + Number(o.earn), 0))}` : '');
      const html = [...list].sort((a, b) => b.earn - a.earn).map(o => `<div class="job"><div class="earn">${rs(o.earn)}</div><div class="grow"><b>${esc(o.pickup_label)}</b>
        <span>${o.away_km} km to pickup, ${o.trip_km} km trip${Number(o.item_amount) ? `, items ${rs(o.item_amount)}` : ''}</span>${o.mode === 'now' ? '<span class="tag">Urgent</span>' : ''}</div><button class="sm" data-accept="${o.id}">Accept</button></div>`).join('')
        || '<p class="mut">No open orders in this radius. Try a bigger one.</p>';
      if (html !== lastOpen) $('#open').innerHTML = lastOpen = html;
    }
    locate().then(p => { at = p; if (p) around().catch(console.error); else { $('#rtext').textContent = 'Allow location to see orders'; $('#open').innerHTML = '<p class="mut">Location is off.</p>'; } });

    async function load() {
      const [all, dues, s] = await Promise.all([
        q(db.from('orders').select('*').eq('runner_id', me.id).order('id', { ascending: false }).limit(500)),
        q(db.from('dues').select('*').eq('runner_id', me.id)), q(db.from('settings').select('*').single())]);
      const done = all.filter(o => o.status === 'completed'), earn = o => Number(o.fare) - Number(o.platform_fee);
      const sum = l => l.reduce((a, o) => a + earn(o), 0);
      const days = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i);
        return { label: d.toLocaleDateString('en-IN', { weekday: 'short' }), v: sum(done.filter(o => new Date(o.updated_at).toDateString() === d.toDateString())) }; });
      todayEarn = days[6].v;
      count($('#today'), todayEarn, rs); paintGoal();
      count($('#week'), days.reduce((a, d) => a + d.v, 0), rs); count($('#rtot'), sum(done), rs);
      count($('#jobs'), done.length, v => Math.round(v)); count($('#avg'), done.length ? Math.round(sum(done) / done.length) : 0, rs);
      count($('#km'), Math.round(done.reduce((a, o) => a + Number(o.trip_km), 0) * 10) / 10, v => v + ' km');
      const rated = done.filter(o => o.rating); $('#rating').textContent = rated.length ? (rated.reduce((a, o) => a + o.rating, 0) / rated.length).toFixed(1) + ' ★' : 'New';
      const max = Math.max(...days.map(d => d.v), 1);
      $('#chart').innerHTML = days.map(d => `<div><b>${d.v ? rs(d.v) : ''}</b><i style="height:${d.v / max * 100}%"></i><span>${d.label}</span></div>`).join('');
      const due = dues.reduce((a, r) => a + Number(r.amount), 0), lim = Number(s.dues_limit);
      $('#due').textContent = rs(due); $('#dbar').style.width = Math.min(100, Math.max(0, due / lim * 100)) + '%';
      $('#dtext').textContent = due >= lim ? 'Limit reached. Pay to accept new orders.' : `${rs(lim - due)} left before the ${rs(lim)} limit`;
      $('#hist').innerHTML = all.filter(o => ['completed', 'cancelled'].includes(o.status)).slice(0, 6).map(o => `<div class="job"><div class="grow"><b>${esc(o.details)}</b><span>${new Date(o.updated_at).toLocaleDateString('en-IN')}, ${o.trip_km} km${o.rating ? `, ${o.rating} ★` : ''}</span></div>
        <span class="tag">${o.status}</span><b>${o.status === 'completed' ? rs(earn(o)) : rs(0)}</b></div>`).join('') || '<p class="mut">Your finished jobs will show up here.</p>';

      const cards = await Promise.all(all.filter(o => ['accepted', 'picked'].includes(o.status)).map(async o => {
        const x = await rpc('order_contacts', { p_id: o.id }), p = o.status === 'picked';
        const to = p ? [o.drop_lat, o.drop_lng] : [o.pickup_lat, o.pickup_lng];
        return `<article class="track"><div class="t-top"><div><h2>${p ? 'Deliver it' : 'Go to pickup'}</h2><p>#${o.id} · ${esc(o.details)}</p><p>${esc(p ? o.drop_address : o.pickup_label)}</p>
          ${x.customer ? `<p>${esc(x.customer.name)} · <a href="tel:${esc(x.customer.phone)}">Call</a></p>` : ''}</div><div class="otp"><span>You earn</span><b>${rs(earn(o))}</b></div></div>
          <div class="row"><a class="navbtn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(to.join(','))}">Navigate</a><button class="sm" data-goto>Update status</button></div></article>`;
      }));
      const html = cards.join('');
      if (html !== lastActive) { $('#active').innerHTML = lastActive = html; el.querySelectorAll('[data-goto]').forEach(b => b.onclick = () => go('orders')); }
      if (isOnline() && at) await rpc('set_location', { p_online: true, p_lat: at[0], p_lng: at[1] });
      await around();
    }
    await every(10000, g, load);
  }
  return { runner };
})();
