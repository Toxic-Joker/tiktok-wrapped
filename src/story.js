/* story.js — Stats -> full-screen animated story. All export text goes in via textContent. */
(function (TTW) {
  'use strict';

  const SVG = 'http://www.w3.org/2000/svg';
  const nf = new Intl.NumberFormat('en-US');
  const fmt = (n) => nf.format(Math.round(n));
  const compact = (n) => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
  const hourLabel = (h) => (h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`);
  // Stats times are already shifted to local time, so format them as UTC.
  const dateLong = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
  const dateFull = (ms) => new Date(ms).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
  const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;

  /* ---------- tiny DOM builder ---------- */
  function el(tag, props, ...kids) {
    const e = document.createElement(tag);
    applyProps(e, props);
    for (const k of kids.flat()) if (k || k === '0') e.append(k.nodeType ? k : String(k));
    return e;
  }
  function svg(tag, attrs, ...kids) {
    const e = document.createElementNS(SVG, tag);
    applyProps(e, attrs);
    for (const k of kids.flat()) if (k) e.append(k.nodeType ? k : String(k));
    return e;
  }
  function applyProps(e, props) {
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.setAttribute('class', v);
      else if (k === 'vars') for (const [n, val] of Object.entries(v)) e.style.setProperty(n, val);
      else if (k === 'text') e.textContent = v;
      else e.setAttribute(k, v);
    }
  }
  let riseIdx = 0;
  /** Mark a node to animate in; successive calls stagger. */
  const R = (node, extra) => {
    node.classList.add('rise');
    if (extra) node.classList.add(extra);
    node.style.setProperty('--i', riseIdx++);
    return node;
  };
  const count = (n, cls = 'huge') => el('p', { class: cls, 'data-count': Math.round(n) }, fmt(n));

  /* ---------- charts ---------- */
  function clockChart(hours, peak, dark) {
    const max = Math.max(...hours, 1);
    const c = 150, r0 = 52, len = 88;
    const ink = dark ? '#08080c' : '#f7f5f2';
    const g = svg('svg', { viewBox: '0 0 300 300', class: 'chart', role: 'img', 'aria-label': `Activity by hour, peak at ${hourLabel(peak)}` });
    g.append(svg('circle', { cx: c, cy: c, r: r0 - 6, fill: 'none', stroke: ink, 'stroke-opacity': 0.25, 'stroke-width': 1.5 }));
    hours.forEach((v, i) => {
      const h = Math.max(3, (v / max) * len);
      const rect = svg('rect', {
        class: 'clock-bar', x: c - 4.2, y: c - r0 - h, width: 8.4, height: h, rx: 4.2,
        fill: i === peak ? '#fe2c55' : ink, 'fill-opacity': i === peak ? 1 : 0.35 + 0.55 * (v / max),
      });
      rect.style.setProperty('--i', i);
      g.append(svg('g', { transform: `rotate(${i * 15} ${c} ${c})` }, rect));
    });
    const lbl = (txt, x, y) => svg('text', { x, y, fill: ink, 'fill-opacity': 0.7, 'font-size': 12, 'font-weight': 700, 'text-anchor': 'middle', 'dominant-baseline': 'middle' }, txt);
    g.append(lbl('12a', c, c - r0 + 14), lbl('6a', c + r0 - 16, c), lbl('12p', c, c + r0 - 14), lbl('6p', c - r0 + 16, c));
    return g;
  }

  function growthChart(monthly, before, lastMonth, dark) {
    const pts = [];
    let acc = before;
    for (let m = 0; m <= lastMonth; m++) { acc += monthly[m]; pts.push(acc); }
    const W = 300, H = 170, pad = 8;
    const max = Math.max(...pts, 1), min = Math.min(before, ...pts);
    const x = (i) => pad + (i / Math.max(1, pts.length - 1)) * (W - pad * 2);
    const y = (v) => H - pad - ((v - min) / Math.max(1, max - min)) * (H - pad * 2 - 20);
    const line = pts.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const ink = dark ? '#08080c' : '#ffffff';
    const id = 'gg' + Math.random().toString(36).slice(2, 7);
    const s = svg('svg', { viewBox: `0 0 ${W} ${H + 18}`, class: 'chart', role: 'img', 'aria-label': `Followers grew from ${fmt(before)} to ${fmt(acc)}` },
      svg('defs', null, svg('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 },
        svg('stop', { offset: '0', 'stop-color': ink, 'stop-opacity': 0.45 }),
        svg('stop', { offset: '1', 'stop-color': ink, 'stop-opacity': 0 }))),
      svg('path', { class: 'fade', d: `${line} L${x(pts.length - 1)},${H} L${x(0)},${H} Z`, fill: `url(#${id})` }),
      svg('path', { class: 'draw', d: line, fill: 'none', stroke: ink, 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', pathLength: 1 }),
      svg('circle', { class: 'fade', cx: x(pts.length - 1), cy: y(acc), r: 8, fill: '#25f4ee', stroke: ink, 'stroke-width': 3.5 }),
    );
    s.querySelector('.draw').style.setProperty('--len', 1);
    TTW.MONTHS.slice(0, lastMonth + 1).forEach((m, i) => {
      if (pts.length > 6 && i % 2) return;
      s.append(svg('text', { x: x(i), y: H + 14, fill: ink, 'fill-opacity': 0.65, 'font-size': 11, 'font-weight': 700, 'text-anchor': 'middle' }, m));
    });
    return s;
  }

  function barsH(rows) {
    const max = Math.max(...rows.map((r) => r.value), 1);
    return el('div', { class: 'bars-h' }, rows.map((r, i) =>
      el('div', { class: 'row' },
        el('div', { class: 'lbl' }, el('span', { text: r.label }), el('span', { text: r.note })),
        el('div', { class: 'track' }, el('div', { class: 'fill', vars: { '--w': r.value / max, '--i': i } })))));
  }

  /* ---------- slides ---------- */
  function buildSlides(st) {
    const S = [];
    const y = st.meta.year;
    const add = (theme, kids, opts = {}) => {
      S.push({ theme, kids, duration: opts.duration || 6500, interactive: !!opts.interactive, onShow: opts.onShow, music: opts.music || { energy: 2 } });
    };
    const w = st.watch, c = st.creator;
    const slide = (fn) => { riseIdx = 0; return fn(); };

    add('t-ink', slide(() => [
      R(el('p', { class: 'kicker muted', text: st.meta.userName ? `hey @${st.meta.userName}` : 'hey you' })),
      R(el('p', { class: 'huge glitch', text: String(y) }), 'pop'),
      R(el('p', { class: 'unit', text: 'wrapped.' })),
      R(el('p', { class: 'body', text: "You've been busy. Let's look at what your phone saw this year." })),
      R(el('p', { class: 'note', text: 'Tap to continue · hold to pause' })),
    ]), { duration: 5000, music: { energy: 1 } });

    if (w.count) {
      add('t-red', slide(() => [
        R(el('p', { class: 'kicker', text: `Since ${dateLong(w.first)}, you watched` })),
        R(count(w.count), 'pop'),
        R(el('p', { class: 'unit', text: 'videos' })),
        R(el('p', { class: 'body', text: w.activeDays === w.days ? `That's about ${fmt(w.perDay)} a day. You didn't skip a single day.` : `That's about ${fmt(w.perDay)} a day, on ${fmt(w.activeDays)} of those ${fmt(w.days)} days.` })),
        R(el('p', { class: 'note', text: 'TikTok only exports your last few months of watch history.' })),
      ]), { music: { energy: 3, hit: true } });

      const hours = w.estMinutes / 60;
      add('t-cyan', slide(() => [
        R(el('p', { class: 'kicker', text: 'Which adds up to roughly' })),
        R(count(hours), 'pop'),
        R(el('p', { class: 'unit', text: 'hours of scrolling' })),
        R(el('p', { class: 'body', text: `${fmt(hours / 24)} full days. Or ${fmt(hours / 2)} movies, back to back. Worth it? Don't answer that.` })),
        R(el('p', { class: 'note', text: 'Estimated from the gaps between videos in your watch history.' })),
      ]), { music: { energy: 3, hit: true } });

      if (w.biggestDay) add('t-violet', slide(() => [
        R(el('p', { class: 'kicker', text: 'Your most unhinged day' })),
        R(el('p', { class: 'huge small', text: dateFull(w.biggestDay.date) }), 'pop'),
        R(el('p', { class: 'body', text: `${fmt(w.biggestDay.count)} videos in one day.` })),
        w.longestSession && R(el('div', { class: 'tiles' },
          el('div', { class: 'tile wide' },
            el('b', { text: `${Math.floor(w.longestSession.minutes / 60)}h ${w.longestSession.minutes % 60}m` }),
            el('span', { text: `your longest sitting: ${fmt(w.longestSession.count)} videos without a 20-minute break` })))),
      ]), { music: { energy: 4, hit: true } });

      add('t-ink', slide(() => [
        R(el('p', { class: 'kicker', text: 'Your prime time' })),
        R(el('p', { class: 'huge mid glitch', text: hourLabel(w.peakHour) }), 'pop'),
        R(clockChart(w.hours, w.peakHour, false)),
        R(el('p', { class: 'body', text: `${TTW.WEEKDAYS[w.peakWeekday]}s were your heaviest day. ${w.nightPct}% of your scrolling happened between midnight and 5 AM.` })),
      ]), { duration: 8000, music: { energy: 2 } });
    }

    if (st.likes.count || st.likes.favorites) {
      add('t-sunset', slide(() => [
        R(el('p', { class: 'kicker', text: 'You double-tapped' })),
        R(count(st.likes.count), 'pop'),
        R(el('p', { class: 'unit', text: 'times' })),
        R(el('div', { class: 'tiles' },
          el('div', { class: 'tile' }, el('b', { text: fmt(st.likes.favorites) }), el('span', { text: 'videos saved' })),
          el('div', { class: 'tile' }, el('b', { text: fmt(st.likes.sounds) }), el('span', { text: 'sounds saved' })))),
      ]), { music: { energy: 3, hit: true } });
    }

    if (st.searches.count) {
      add('t-lime', slide(() => [
        R(el('p', { class: 'kicker', text: `You searched ${plural(st.searches.count, 'time', 'times')}. Your top searches:` })),
        R(el('ol', { class: 'rank' }, st.searches.top.map((t, i) =>
          el('li', null, el('span', { class: 'n', text: i + 1 }), el('span', { class: 't', text: t.term }), el('span', { class: 'c', text: `×${t.count}` }))))),
        st.searches.first && R(el('p', { class: 'body' }, 'Your first search of the year: ', el('b', { text: `“${st.searches.first.term}”` }))),
      ]), { duration: 8000, music: { energy: 2 } });
    }

    if (st.shares.count) {
      add('t-cyan', slide(() => [
        R(el('p', { class: 'kicker', text: 'Videos you sent to someone' })),
        R(count(st.shares.count), 'pop'),
        R(el('p', { class: 'body', text: st.shares.topMethod ? `${st.shares.topMethodPct}% went ${st.shares.topMethod}. Your friends' notifications never stood a chance.` : 'Sharing is caring.' })),
      ]), { music: { energy: 3, hit: true } });
    }

    if (st.dms.top.length) {
      add('t-violet', slide(() => [
        R(el('p', { class: 'kicker', text: 'Your inner circle' })),
        R(el('p', { class: 'huge mid', text: `@${st.dms.top[0].name}` }), 'pop'),
        R(barsH(st.dms.top.map((p) => ({ label: `@${p.name}`, note: `${fmt(p.count)} msgs`, value: p.count })))),
        R(el('p', { class: 'body', text: `${fmt(st.dms.total)} DMs across ${plural(st.dms.people, 'chat', 'chats')}${st.dms.groupTotal ? `, plus ${fmt(st.dms.groupTotal)} in group chats` : ''}.` })),
      ]), { duration: 8000, music: { energy: 2 } });
    }

    if (st.comments.count) {
      const e = st.comments.topEmoji[0];
      add('t-red', slide(() => [
        R(el('p', { class: 'kicker', text: `You left ${plural(st.comments.count, 'comment', 'comments')}` })),
        e ? R(el('p', { class: 'huge emoji', text: e.emoji }), 'pop') : R(count(st.comments.count), 'pop'),
        e && R(el('p', { class: 'body', text: `Your signature emoji, used ${plural(e.count, 'time', 'times')}.` })),
        st.comments.topEmoji.length > 1 && R(el('p', { class: 'body' }, 'Runners-up: ', el('span', { class: 'emoji', text: st.comments.topEmoji.slice(1).map((x) => x.emoji).join('  ') }))),
      ]), { music: { energy: 3, hit: true } });
    }

    if (c.posts) {
      add('t-ink', slide(() => [
        R(el('p', { class: 'kicker', text: 'And then you stopped just watching.' })),
        R(count(c.posts), 'pop'),
        R(el('p', { class: 'unit', text: c.posts === 1 ? 'post' : 'posts' })),
        c.postStreak > 1 && R(el('div', { class: 'tiles' },
          el('div', { class: 'tile' }, el('b', { text: fmt(c.postStreak) }), el('span', { text: 'day posting streak' })),
          el('div', { class: 'tile' }, el('b', { text: compact(c.postLikes) }), el('span', { text: 'likes on those posts' })))),
        c.postHour != null && R(el('p', { class: 'body', text: `Favorite time to post: ${hourLabel(c.postHour)}.` })),
      ]), { music: { energy: 2, build: true } });

      if (c.topPost && c.topPost.likes) add('t-gold', slide(() => [
        R(el('p', { class: 'kicker', text: 'Your biggest hit' })),
        R(count(c.topPost.likes), 'pop'),
        R(el('p', { class: 'unit', text: 'likes' })),
        c.topPost.title && R(el('p', { class: 'quote', text: `“${c.topPost.title}”` })),
        R(el('p', { class: 'body', text: `Posted ${dateLong(c.topPost.date)}. That's ${Math.round((c.topPost.likes / Math.max(1, c.avgLikes)))}× your average post.` })),
      ]), { music: { energy: 4, hit: true } });
    }

    if (c.followersGained) {
      const lastMonth = Math.max(...c.monthlyFollowers.map((v, i) => (v ? i : 0)));
      add('t-red', slide(() => [
        R(el('p', { class: 'kicker', text: 'New followers this year' })),
        R(el('p', { class: 'huge', 'data-count': c.followersGained, 'data-prefix': '+' }, `+${fmt(c.followersGained)}`), 'pop'),
        R(growthChart(c.monthlyFollowers, c.followersBefore, lastMonth, false)),
        R(el('p', { class: 'body', text: c.followersBefore ? `You started the year with ${fmt(c.followersBefore)}. That's ${fmt(c.followersGained / Math.max(1, c.followersBefore))}× growth.` : 'Every single one of them, new this year.' })),
      ]), { duration: 8000, music: { energy: 4, hit: true } });
    }

    const lv = st.live;
    if (lv.hosted || lv.watched) {
      add('t-violet', slide(() => [
        R(el('p', { class: 'kicker', text: lv.hosted ? 'You went LIVE' : 'You tuned into' })),
        R(count(lv.hosted || lv.watched), 'pop'),
        R(el('p', { class: 'unit', text: lv.hosted ? (lv.hosted === 1 ? 'time' : 'times') : 'LIVEs' })),
        lv.hosted ? R(el('div', { class: 'tiles' },
          el('div', { class: 'tile' }, el('b', { text: fmt(lv.hostedViews) }), el('span', { text: 'viewers' })),
          el('div', { class: 'tile' }, el('b', { text: `${Math.floor(lv.hostedMinutes / 60)}h ${lv.hostedMinutes % 60}m` }), el('span', { text: 'on air' })),
          lv.watched ? el('div', { class: 'tile wide' }, el('b', { text: fmt(lv.watched) }), el('span', { text: `other LIVEs watched, ${fmt(lv.liveComments)} comments dropped` })) : null)) : null,
        !lv.hosted && R(el('p', { class: 'body', text: `and dropped ${plural(lv.liveComments, 'comment', 'comments')} in them.` })),
      ]), { music: { energy: 3 } });
    }

    add('t-holo', slide(() => [
      R(el('p', { class: 'kicker', text: `Your ${y} TikTok personality` })),
      R(el('p', { class: 'huge small', text: st.persona.title }), 'pop'),
      R(el('p', { class: 'body', text: st.persona.blurb })),
      st.persona.traits.length && R(el('div', { class: 'traits' }, el('span', { text: 'with a side of' }), st.persona.traits.map((t) => el('span', { text: t })))),
    ]), { duration: 7500, music: { energy: 4, hit: true } });

    // Summary: share card
    riseIdx = 0;
    const img = el('img', { class: 'card-img', alt: `Your ${y} Wrapped summary card` });
    const dl = el('a', { class: 'btn', download: `tiktok-wrapped-${y}.png` }, 'Save image');
    const share = el('button', { class: 'btn ghost', type: 'button', hidden: '' }, 'Share');
    const replay = el('button', { class: 'btn ghost', type: 'button', 'data-act': 'replay' }, 'Replay');
    add('t-ink summary', [R(el('p', { class: 'kicker', text: "That's a wrap. Here's your card:" })), R(img, 'pop'), R(el('div', { class: 'actions' }, dl, share, replay))], {
      duration: Infinity, interactive: true, music: { energy: 1 },
      onShow: async () => {
        if (img.src) return;
        const blob = await TTW.renderCard(st);
        const url = URL.createObjectURL(blob);
        img.src = url; dl.href = url;
        const file = new File([blob], `tiktok-wrapped-${y}.png`, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          share.hidden = false;
          share.onclick = () => navigator.share({ files: [file], title: `My ${y} Wrapped` }).catch(() => {});
        }
      },
    });
    return S;
  }

  /* ---------- player ---------- */
  function countUp(node) {
    const to = +node.dataset.count, prefix = node.dataset.prefix || '';
    if (!Number.isFinite(to) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const start = performance.now() + 250, dur = 1600;
    const tick = (now) => {
      const p = Math.min(1, Math.max(0, (now - start) / dur));
      const eased = 1 - Math.pow(2, -10 * p);
      node.textContent = prefix + fmt(to * (p >= 1 ? 1 : eased));
      if (p < 1 && node.isConnected) requestAnimationFrame(tick);
    };
    node.textContent = prefix + '0';
    requestAnimationFrame(tick);
  }

  function play(st, { onClose }) {
    const story = document.getElementById('story');
    const stage = document.getElementById('stage');
    const slidesEl = document.getElementById('slides');
    const barsEl = document.getElementById('bars');
    document.getElementById('story-year').textContent = st.meta.year;
    slidesEl.replaceChildren(); barsEl.replaceChildren();

    const slides = buildSlides(st);
    const nodes = slides.map((s, i) => el('section', { class: `slide ${s.theme}`, 'aria-label': `Slide ${i + 1} of ${slides.length}` }, s.kids));
    const fills = slides.map(() => el('i'));
    slidesEl.append(...nodes);
    barsEl.append(...fills.map((f) => el('div', { class: 'bar' }, f)));

    let idx = -1, elapsed = 0, paused = false, last = 0, raf = 0, holdTimer = 0, held = false, firstScene = true;
    const muteBtn = document.getElementById('mute');
    const syncMute = () => { story.classList.toggle('muted', TTW.music.muted); muteBtn.setAttribute('aria-label', TTW.music.muted ? 'Unmute music' : 'Mute music'); };
    muteBtn.onclick = () => { TTW.music.setMuted(!TTW.music.muted); syncMute(); };
    syncMute();

    function go(i) {
      if (i < 0) i = 0;
      if (i >= slides.length) return;
      if (idx >= 0) nodes[idx].classList.remove('active');
      idx = i; elapsed = 0;
      const n = nodes[idx];
      void n.offsetWidth; // restart CSS animations on revisit
      n.classList.add('active');
      fills.forEach((f, j) => { f.parentElement.classList.toggle('done', j < idx); f.style.transform = j < idx ? '' : 'scaleX(0)'; });
      stage.classList.toggle('interactive', slides[idx].interactive);
      stage.classList.toggle('light', /\bt-(cyan|lime|gold)\b/.test(slides[idx].theme));
      n.querySelectorAll('[data-count]').forEach(countUp);
      const m = slides[idx].music;
      TTW.music.scene({ energy: m.energy, hit: !!m.hit, first: firstScene, build: m.build ? slides[idx].duration / 1000 : 0 });
      firstScene = false;
      if (slides[idx].onShow) slides[idx].onShow();
    }
    function setPaused(p) { paused = p; TTW.music.duck(p); story.classList.toggle('paused', p); document.getElementById('pause').setAttribute('aria-label', p ? 'Play' : 'Pause'); }
    function loop(now) {
      const dt = last ? now - last : 0; last = now;
      if (!paused && !held && idx >= 0) {
        elapsed += dt;
        const dur = slides[idx].duration;
        if (Number.isFinite(dur)) {
          fills[idx].style.transform = `scaleX(${Math.min(1, elapsed / dur)})`;
          if (elapsed >= dur) go(idx + 1);
        } else fills[idx].style.transform = 'scaleX(1)';
      }
      raf = requestAnimationFrame(loop);
    }

    const next = () => go(idx + 1);
    const prev = () => go(idx - 1);

    function bindTap(btn, fn) {
      btn.onpointerdown = () => { held = false; clearTimeout(holdTimer); holdTimer = setTimeout(() => { held = true; story.classList.add('paused'); TTW.music.duck(true); }, 220); };
      btn.onpointerup = btn.onpointerleave = btn.onpointercancel = () => { clearTimeout(holdTimer); if (held) { setTimeout(() => { held = false; story.classList.toggle('paused', paused); TTW.music.duck(paused); }, 0); } };
      btn.onclick = (e) => { if (held) { e.preventDefault(); return; } fn(); };
    }
    bindTap(document.getElementById('next'), next);
    bindTap(document.getElementById('prev'), prev);

    // swipe (touch) — left/right navigates, down closes
    let sx = 0, sy = 0;
    stage.ontouchstart = (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; };
    stage.ontouchend = (e) => {
      const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) { held = false; dx < 0 ? next() : prev(); }
      else if (dy > 110 && Math.abs(dy) > Math.abs(dx)) close();
    };

    function onKey(e) {
      if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') prev();
      else if (e.key === ' ' || e.key === 'k') { e.preventDefault(); setPaused(!paused); }
      else if (e.key === 'Escape') close();
      else if (e.key === 'm') muteBtn.click();
    }
    const onVis = () => { if (document.hidden) setPaused(true); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onVis);
    document.getElementById('pause').onclick = () => setPaused(!paused);
    document.getElementById('close').onclick = () => close();
    slidesEl.onclick = (e) => { if (e.target.closest('[data-act="replay"]')) { TTW.music.start(); firstScene = true; setPaused(false); go(0); } };

    function close() {
      cancelAnimationFrame(raf);
      TTW.music.stop();
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVis);
      story.hidden = true;
      document.body.style.overflow = '';
      onClose && onClose();
    }

    story.hidden = false;
    document.body.style.overflow = 'hidden';
    TTW.music.start();
    setPaused(false);
    go(0);
    raf = requestAnimationFrame(loop);
    document.getElementById('next').focus({ preventScroll: true });
  }

  TTW.play = play;
  TTW.fmt = fmt;
  TTW.hourLabel = hourLabel;
})(window.TTW);
