/* analyze.js — turns a TikTok JSON export into a Stats object. Pure: no DOM, no network.
   Browser: window.TTW.analyze(raw, opts). Node: require('./analyze.js').analyze(raw, opts). */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TTW = Object.assign(root.TTW || {}, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DAY = 86400000;
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  /** "2026-12-04 10:28:48[ UTC]" -> UTC epoch ms, or NaN. */
  function parseTs(s) {
    if (typeof s !== 'string') return NaN;
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
    if (!m) return NaN;
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
  }

  /** Safe deep get: get(obj, 'a', 'b') -> obj.a.b or undefined. */
  function get(o, ...path) {
    for (const k of path) {
      if (o == null || typeof o !== 'object') return undefined;
      o = o[k];
    }
    return o;
  }
  /** Export text field -> trimmed string; TikTok uses 'N/A' for empty. */
  const clean = (v) => { const t = String(v == null ? '' : v).trim(); return /^(n\/a|none|null)$/i.test(t) ? '' : t; };
  const arr = (v) => (Array.isArray(v) ? v : []);
  const num = (v) => {
    const n = parseFloat(String(v == null ? '' : v).replace(/,/g, ''));
    return Number.isFinite(n) ? n : 0;
  };

  function countBy(items, keyFn) {
    const m = new Map();
    for (const it of items) {
      const k = keyFn(it);
      if (k == null || k === '') continue;
      m.set(k, (m.get(k) || 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }
  const argmax = (a) => a.reduce((best, v, i) => (v > a[best] ? i : best), 0);

  /** Everything a section needs about time, given local-shifted ms. */
  function parts(localMs) {
    const d = new Date(localMs);
    return {
      year: d.getUTCFullYear(),
      month: d.getUTCMonth(),
      hour: d.getUTCHours(),
      weekday: d.getUTCDay(),
      dayKey: Math.floor(localMs / DAY),
    };
  }

  function makeClock(tzOffset) {
    const shift = tzOffset * 60000;
    return {
      local: (s) => {
        const t = parseTs(s);
        return Number.isNaN(t) ? NaN : t + shift;
      },
    };
  }

  /** Records -> local ms values within `year`, sorted ascending. */
  function timesIn(records, dateKey, clock, year) {
    const out = [];
    for (const r of records) {
      const t = clock.local(r && r[dateKey]);
      if (!Number.isNaN(t) && new Date(t).getUTCFullYear() === year) out.push(t);
    }
    return out.sort((a, b) => a - b);
  }
  function filterIn(records, dateKey, clock, year) {
    return records.filter((r) => {
      const t = clock.local(r && r[dateKey]);
      return !Number.isNaN(t) && new Date(t).getUTCFullYear() === year;
    });
  }

  function longestDayRun(times) {
    const days = [...new Set(times.map((t) => Math.floor(t / DAY)))].sort((a, b) => a - b);
    let best = 0, cur = 0, prev = null;
    for (const d of days) {
      cur = prev !== null && d === prev + 1 ? cur + 1 : 1;
      best = Math.max(best, cur);
      prev = d;
    }
    return best;
  }

  /* ---------------- sections ---------------- */

  function sections(raw) {
    const A = get(raw, 'Your Activity') || {};
    const L = get(raw, 'Likes and Favorites') || {};
    const P = get(raw, 'Profile And Settings') || {};
    return {
      watch: arr(get(A, 'Watch History', 'VideoList')),
      searches: arr(get(A, 'Searches', 'SearchList')),
      shares: arr(get(A, 'Share History', 'ShareHistoryList')),
      likes: arr(get(L, 'Like List', 'ItemFavoriteList')),
      favVideos: arr(get(L, 'Favorite Videos', 'FavoriteVideoList')),
      favSounds: arr(get(L, 'Favorite Sounds', 'FavoriteSoundList')),
      favEffects: arr(get(L, 'Favorite Effects', 'FavoriteEffectsList')),
      comments: arr(get(raw, 'Comment', 'Comments', 'CommentsList')),
      chats: get(raw, 'Direct Message', 'Direct Messages', 'ChatHistory') || {},
      groupChats: get(raw, 'Direct Message', 'Group Chat', 'GroupChat') || {},
      posts: arr(get(raw, 'Post', 'Posts', 'VideoList')),
      fans: arr(get(P, 'Follower', 'FansList')),
      profile: get(P, 'Profile Info', 'ProfileMap') || {},
      livesHosted: arr(get(raw, 'TikTok Live', 'Go Live History', 'GoLiveList')),
      livesWatched: Object.values(get(raw, 'TikTok Live', 'Watch Live History', 'WatchLiveMap') || {}),
    };
  }

  /** Years that have any activity, newest first. */
  function availableYears(raw, tzOffset = 0) {
    const s = sections(raw);
    const clock = makeClock(tzOffset);
    const years = new Set();
    const scan = (list, key) => {
      for (const r of list) {
        const t = clock.local(r && r[key]);
        if (!Number.isNaN(t)) {
          const y = new Date(t).getUTCFullYear();
          if (y >= 2016) years.add(y); // TikTok launched 2016; earlier = placeholder dates
        }
      }
    };
    scan(s.watch, 'Date'); scan(s.likes, 'date'); scan(s.posts, 'Date');
    scan(s.searches, 'Date'); scan(s.shares, 'Date'); scan(s.comments, 'date');
    return [...years].sort((a, b) => b - a);
  }

  function watchStats(list, clock, year) {
    const t = timesIn(list, 'Date', clock, year);
    const hours = Array(24).fill(0), weekdays = Array(7).fill(0), months = Array(12).fill(0);
    const perDay = new Map();
    for (const x of t) {
      const p = parts(x);
      hours[p.hour]++; weekdays[p.weekday]++; months[p.month]++;
      perDay.set(p.dayKey, (perDay.get(p.dayKey) || 0) + 1);
    }
    let estSeconds = 0;
    let longest = null, sStart = 0, sCount = 0;
    for (let i = 0; i < t.length; i++) {
      const gap = i < t.length - 1 ? (t[i + 1] - t[i]) / 1000 : Infinity;
      estSeconds += gap <= 180 ? gap : 30;
      if (sCount === 0) sStart = t[i];
      sCount++;
      if (gap > 20 * 60) {
        const minutes = (t[i] - sStart) / 60000 + 0.5;
        if (!longest || minutes > longest.minutes) longest = { start: sStart, minutes: Math.round(minutes), count: sCount };
        sCount = 0;
      }
    }
    let biggestDay = null;
    for (const [k, c] of perDay) if (!biggestDay || c > biggestDay.count) biggestDay = { date: k * DAY, count: c };
    const first = t[0], last = t[t.length - 1];
    const days = t.length ? Math.floor(last / DAY) - Math.floor(first / DAY) + 1 : 0;
    const night = hours.slice(0, 5).reduce((a, b) => a + b, 0);
    return {
      count: t.length,
      first: first ?? null,
      last: last ?? null,
      days,
      activeDays: perDay.size,
      perDay: days ? Math.round(t.length / days) : 0,
      estMinutes: Math.round(estSeconds / 60),
      hours, weekdays, months,
      peakHour: t.length ? argmax(hours) : null,
      peakWeekday: t.length ? argmax(weekdays) : null,
      nightPct: t.length ? Math.round((night / t.length) * 100) : 0,
      biggestDay,
      longestSession: longest,
    };
  }

  function searchStats(list, clock, year) {
    const items = filterIn(list, 'Date', clock, year)
      .map((r) => ({ term: String(r.SearchTerm || '').trim().replace(/\s+/g, ' '), t: clock.local(r.Date) }))
      .filter((r) => r.term);
    items.sort((a, b) => a.t - b.t);
    const top = countBy(items, (r) => r.term.toLowerCase()).slice(0, 5).map(([term, count]) => ({ term, count }));
    return {
      count: items.length,
      unique: new Set(items.map((r) => r.term.toLowerCase())).size,
      top,
      first: items[0] ? { term: items[0].term, date: items[0].t } : null,
    };
  }

  const SHARE_METHODS = {
    chat_head: 'straight into DMs', chat: 'straight into DMs', chat_list: 'straight into DMs',
    chat_merge: 'straight into DMs', copy: 'copy link', more: 'other apps', sms: 'text message',
    whatsapp: 'WhatsApp', whatsapp_business: 'WhatsApp', instagram: 'Instagram', instagram_dm: 'Instagram', snapchat: 'Snapchat', facebook: 'Facebook', telegram: 'Telegram',
  };
  function shareStats(list, clock, year) {
    const items = filterIn(list, 'Date', clock, year);
    const methods = countBy(items, (r) => SHARE_METHODS[r.Method] || r.Method || 'other');
    return {
      count: items.length,
      methods: methods.map(([name, count]) => ({ name, count })),
      topMethod: methods[0] ? methods[0][0] : null,
      topMethodPct: methods[0] && items.length ? Math.round((methods[0][1] / items.length) * 100) : 0,
    };
  }

  function dmStats(chats, groupChats, userName, clock, year) {
    let sent = 0, total = 0, groupTotal = 0;
    const top = [];
    for (const [key, msgs] of Object.entries(chats)) {
      const name = key.replace(/^Chat History with /, '').replace(/:+$/, '');
      const inYear = filterIn(arr(msgs), 'Date', clock, year);
      if (!inYear.length) continue;
      total += inYear.length;
      for (const m of inYear) if (userName && m.From === userName) sent++;
      top.push({ name, count: inYear.length });
    }
    for (const msgs of Object.values(groupChats)) groupTotal += filterIn(arr(msgs), 'Date', clock, year).length;
    top.sort((a, b) => b.count - a.count);
    return { sent, total, people: top.length, groupTotal, top: top.slice(0, 3) };
  }

  const EMOJI_RE = /\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic})*/gu;
  function commentStats(list, clock, year) {
    const items = filterIn(list, 'date', clock, year);
    const emojis = [];
    let chars = 0;
    for (const c of items) {
      const text = String(c.comment || '');
      chars += [...text].length;
      for (const m of text.matchAll(EMOJI_RE)) emojis.push(m[0]);
    }
    return {
      count: items.length,
      avgLength: items.length ? Math.round(chars / items.length) : 0,
      topEmoji: countBy(emojis, (e) => e).slice(0, 3).map(([emoji, count]) => ({ emoji, count })),
    };
  }

  function creatorStats(s, clock, year) {
    const posts = filterIn(s.posts, 'Date', clock, year);
    const times = posts.map((p) => clock.local(p.Date));
    let topPost = null, postLikes = 0;
    const hours = Array(24).fill(0);
    for (const p of posts) {
      const likes = num(p.Likes);
      postLikes += likes;
      hours[parts(clock.local(p.Date)).hour]++;
      if (!topPost || likes > topPost.likes) {
        topPost = { likes, title: clean(p.Title), date: clock.local(p.Date), sound: String(p.Sound || '') };
      }
    }
    const fans = timesIn(s.fans, 'Date', clock, year);
    const monthly = Array(12).fill(0);
    for (const f of fans) monthly[parts(f).month]++;
    const before = s.fans.filter((r) => {
      const t = clock.local(r && r.Date);
      return !Number.isNaN(t) && new Date(t).getUTCFullYear() < year;
    }).length;
    return {
      posts: posts.length,
      postLikes,
      avgLikes: posts.length ? Math.round(postLikes / posts.length) : 0,
      topPost,
      postStreak: longestDayRun(times),
      postHour: posts.length ? argmax(hours) : null,
      followersGained: fans.length,
      followersBefore: before,
      monthlyFollowers: monthly,
      followerCount: num(s.profile.followerCount),
      likesReceived: num(s.profile.likesReceived),
    };
  }

  function liveStats(s, clock, year) {
    const hosted = filterIn(s.livesHosted, 'LiveStartTime', clock, year);
    let views = 0, minutes = 0, likes = 0;
    for (const l of hosted) {
      views += num(l.TotalView);
      likes += num(l.TotalLike);
      const a = parseTs(l.LiveStartTime), b = parseTs(l.LiveEndTime);
      minutes += !Number.isNaN(a) && !Number.isNaN(b) && b > a ? (b - a) / 60000 : num(l.LiveDuration) / 60;
    }
    const watched = filterIn(s.livesWatched, 'WatchTime', clock, year);
    let liveComments = 0;
    for (const w of watched) liveComments += arr(w.Comments).length;
    return { hosted: hosted.length, hostedViews: views, hostedLikes: likes, hostedMinutes: Math.round(minutes), watched: watched.length, liveComments };
  }

  const PERSONAS = {
    creator: { title: 'The Main Character', blurb: "You didn't just watch TikTok this year. You fed it." },
    night: { title: 'The 3 AM Philosopher', blurb: 'Your best scrolling happens while everyone else sleeps.' },
    courier: { title: 'The Group Chat Courier', blurb: "Nobody's DMs were safe. Every video had a recipient." },
    detective: { title: 'The Search Bar Detective', blurb: "You don't wait for the algorithm. You go find it." },
    scroller: { title: 'The Infinite Scroller', blurb: 'The For You page called. You always answered.' },
    commenter: { title: 'The Comment Section Regular', blurb: 'The real content was in the replies, and you were in them.' },
  };
  function persona(st) {
    const scores = {
      creator: st.creator.posts / 100,
      night: st.watch.nightPct / 25,
      courier: st.shares.count / 365 / 6,
      detective: st.searches.count / 365 / 3,
      scroller: st.watch.perDay / 300,
      commenter: st.comments.count / 150,
    };
    const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
    const id = ranked[0][1] > 0 ? ranked[0][0] : 'scroller';
    return { id, ...PERSONAS[id], traits: ranked.slice(1, 3).filter(([, v]) => v > 0.3).map(([k]) => PERSONAS[k].title) };
  }

  /** Main entry. opts: { year?: number, tzOffset?: minutes east of UTC } */
  function analyze(raw, opts = {}) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('This does not look like a TikTok JSON export.');
    const tzOffset = Number.isFinite(opts.tzOffset) ? opts.tzOffset : 0;
    const years = availableYears(raw, tzOffset);
    if (!years.length) throw new Error('No dated activity found. Make sure you requested the JSON format.');
    const year = years.includes(opts.year) ? opts.year : years[0];
    const clock = makeClock(tzOffset);
    const s = sections(raw);
    const userName = String(s.profile.userName || '');
    const st = {
      meta: { year, years, tzOffset, userName, displayName: String(s.profile.displayName || userName || 'you') },
      watch: watchStats(s.watch, clock, year),
      likes: {
        count: timesIn(s.likes, 'date', clock, year).length,
        favorites: timesIn(s.favVideos, 'Date', clock, year).length,
        sounds: timesIn(s.favSounds, 'Date', clock, year).length,
        effects: timesIn(s.favEffects, 'Date', clock, year).length,
      },
      searches: searchStats(s.searches, clock, year),
      shares: shareStats(s.shares, clock, year),
      dms: dmStats(s.chats, s.groupChats, userName, clock, year),
      comments: commentStats(s.comments, clock, year),
      creator: creatorStats(s, clock, year),
      live: liveStats(s, clock, year),
    };
    st.persona = persona(st);
    return st;
  }

  return { analyze, availableYears, parseTs, MONTHS, WEEKDAYS };
});
