/* card.js — draws a 1080x1920 share card on a canvas. No friends' names, no message content. */
(function (TTW) {
  'use strict';

  const W = 1080, H = 1920;
  const FONT = '"Segoe UI Variable Display", "SF Pro Display", "Helvetica Neue", "Segoe UI", system-ui, sans-serif';
  const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  const nf = new Intl.NumberFormat('en-US');
  const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
  const big = (n) => (n >= 100000 ? compact.format(n) : nf.format(Math.round(n)));
  const hourLabel = (h) => (h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`);

  function font(ctx, size, weight = 900, family = FONT) { ctx.font = `${weight} ${size}px ${family}`; }

  function fit(ctx, text, maxW, size, weight = 900, family = FONT) {
    font(ctx, size, weight, family);
    while (size > 20 && ctx.measureText(text).width > maxW) font(ctx, (size -= 2), weight, family);
    return size;
  }

  function glow(ctx, x, y, r, color, alpha) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color.replace('A', alpha));
    g.addColorStop(1, color.replace('A', 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  function glitchText(ctx, text, x, y) {
    ctx.fillStyle = '#25f4ee'; ctx.fillText(text, x - 7, y);
    ctx.fillStyle = '#fe2c55'; ctx.fillText(text, x + 7, y);
    ctx.fillStyle = '#ffffff'; ctx.fillText(text, x, y);
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function wrap(ctx, text, maxW) {
    const words = text.split(' '), lines = [];
    let line = '';
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
    }
    if (line) lines.push(line);
    return lines;
  }

  function cells(st) {
    const w = st.watch, c = st.creator, out = [];
    if (w.count) out.push(['Videos watched', big(w.count)], ['Hours scrolled', big(w.estMinutes / 60)]);
    if (st.likes.count) out.push(['Likes given', big(st.likes.count)]);
    if (st.shares.count) out.push(['Videos shared', big(st.shares.count)]);
    if (st.searches.count) out.push(['Searches', big(st.searches.count)]);
    if (w.count) out.push(['Prime time', hourLabel(w.peakHour)]);
    if (c.posts) out.push(['Posts', big(c.posts)]);
    if (c.followersGained) out.push(['New followers', '+' + big(c.followersGained)]);
    if (c.topPost && c.topPost.likes) out.push(['Top post likes', big(c.topPost.likes)]);
    if (st.comments.topEmoji[0]) out.push(['Top emoji', st.comments.topEmoji[0].emoji, true]);
    if (st.comments.count) out.push(['Comments', big(st.comments.count)]);
    return out.slice(0, 8);
  }

  async function renderCard(st) {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');

    ctx.fillStyle = '#08080c'; ctx.fillRect(0, 0, W, H);
    glow(ctx, 960, 120, 900, 'rgba(254,44,85,A)', 0.55);
    glow(ctx, 80, 1820, 950, 'rgba(37,244,238,A)', 0.38);
    glow(ctx, 600, 900, 600, 'rgba(139,92,246,A)', 0.25);

    const L = 84, R = W - 84;
    ctx.textBaseline = 'alphabetic';

    font(ctx, 58); ctx.textAlign = 'left';
    glitchText(ctx, 'wrapped', L, 150);
    font(ctx, 30, 700); ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(247,245,242,0.65)';
    ctx.fillText('my year on TikTok', R, 145);

    ctx.textAlign = 'left';
    font(ctx, 300);
    glitchText(ctx, String(st.meta.year), L - 10, 450);

    const handle = st.meta.userName ? '@' + st.meta.userName : '';
    if (handle) { fit(ctx, handle, R - L, 52, 700); ctx.fillStyle = 'rgba(247,245,242,0.8)'; ctx.fillText(handle, L, 530); }

    // persona
    roundRect(ctx, L, 590, R - L, 270, 36);
    const pg = ctx.createLinearGradient(L, 590, R, 860);
    pg.addColorStop(0, '#25f4ee'); pg.addColorStop(0.5, '#8b5cf6'); pg.addColorStop(1, '#fe2c55');
    ctx.fillStyle = pg; ctx.fill();
    font(ctx, 28, 800); ctx.fillStyle = 'rgba(8,8,12,0.7)';
    ctx.fillText('PERSONALITY', L + 44, 660);
    let ps = fit(ctx, st.persona.title, R - L - 88, 84);
    const plines = ps < 64 ? wrap((font(ctx, 72), ctx), st.persona.title, R - L - 88) : [st.persona.title];
    if (plines.length > 1) ps = 72;
    ctx.fillStyle = '#08080c';
    plines.slice(0, 2).forEach((ln, i) => ctx.fillText(ln, L + 44, 750 + i * ps * 0.95));
    font(ctx, 30, 600); ctx.fillStyle = 'rgba(8,8,12,0.75)';
    if (plines.length === 1) wrap(ctx, st.persona.blurb, R - L - 88).slice(0, 2).forEach((ln, i) => ctx.fillText(ln, L + 44, 805 + i * 38));

    // stat grid
    const list = cells(st);
    const gx = L, gy = 920, gap = 24, cw = (R - L - gap) / 2, ch = 200;
    list.forEach(([label, value, emoji], i) => {
      const x = gx + (i % 2) * (cw + gap), y = gy + Math.floor(i / 2) * (ch + gap);
      roundRect(ctx, x, y, cw, ch, 30);
      ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.1)'; ctx.lineWidth = 2; ctx.stroke();
      font(ctx, 28, 700); ctx.fillStyle = 'rgba(247,245,242,0.62)';
      ctx.fillText(label.toUpperCase(), x + 36, y + 62);
      ctx.fillStyle = '#ffffff';
      if (emoji) font(ctx, 92, 400, EMOJI); else fit(ctx, value, cw - 72, 96);
      ctx.fillText(value, x + 34, y + 165);
    });

    font(ctx, 26, 600); ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(247,245,242,0.5)';
    ctx.fillText('computed on-device · nothing uploaded', W / 2, H - 70);

    return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('Could not draw the card'))), 'image/png'));
  }

  TTW.renderCard = renderCard;
})(window.TTW);
