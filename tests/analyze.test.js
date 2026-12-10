// node --test tests/   — synthetic data only, never a real export.
const test = require('node:test');
const assert = require('node:assert/strict');
const { analyze, availableYears, parseTs } = require('../src/analyze.js');

const fixture = {
  'Your Activity': {
    'Watch History': { VideoList: [
      { Date: '2026-03-01 23:00:00', Link: 'x' },
      { Date: '2026-03-01 23:01:00', Link: 'x' },
      { Date: '2026-03-01 23:02:30', Link: 'x' },
      { Date: '2026-03-02 02:00:00', Link: 'x' },
      { Date: '2025-05-05 10:00:00', Link: 'x' },
    ] },
    Searches: { SearchList: [
      { Date: '2026-01-02 10:00:00', SearchTerm: 'Cats ' },
      { Date: '2026-02-02 10:00:00', SearchTerm: 'cats' },
      { Date: '2026-02-03 10:00:00', SearchTerm: 'dogs' },
    ] },
    'Share History': { ShareHistoryList: [
      { Date: '2026-01-02 10:00:00', SharedContent: 'share_video', Method: 'chat_head' },
      { Date: '2026-01-03 10:00:00', SharedContent: 'share_video', Method: 'copy' },
    ] },
  },
  'Likes and Favorites': { 'Like List': { ItemFavoriteList: [{ date: '2026-04-01 00:00:00', link: 'x' }] } },
  Comment: { Comments: { CommentsList: [
    { date: '2026-04-04 10:00:00 UTC', comment: 'lol 😭😭 ok 😂' },
    { date: '1970-01-01 00:00:00 UTC', comment: 'placeholder' },
  ] } },
  'Direct Message': { 'Direct Messages': { ChatHistory: {
    'Chat History with bestie:': [
      { Date: '2026-05-01 10:00:00', From: 'me_user', Content: 'hi' },
      { Date: '2026-05-01 10:01:00', From: 'bestie', Content: 'yo' },
    ],
    'Chat History with old:': [{ Date: '2024-05-01 10:00:00', From: 'old', Content: 'x' }],
  } } },
  Post: { Posts: { VideoList: [
    { Date: '2026-06-01 20:00:00', Likes: '10', Title: 'first' },
    { Date: '2026-06-02 20:00:00', Likes: '1,200', Title: 'banger' },
    { Date: '2026-06-03 21:00:00', Likes: '5', Title: '' },
  ] } },
  'Profile And Settings': {
    'Profile Info': { ProfileMap: { userName: 'me_user', displayName: 'Me', followerCount: 3, likesReceived: '1215' } },
    Follower: { FansList: [
      { Date: '2025-12-31 23:00:00', UserName: 'a' },
      { Date: '2026-02-01 00:00:00', UserName: 'b' },
      { Date: '2026-07-01 00:00:00', UserName: 'c' },
    ] },
  },
};

test('parseTs handles plain and UTC-suffixed timestamps', () => {
  assert.equal(parseTs('2026-01-02 03:04:05'), Date.UTC(2026, 0, 2, 3, 4, 5));
  assert.equal(parseTs('2026-01-02 03:04:05 UTC'), Date.UTC(2026, 0, 2, 3, 4, 5));
  assert.ok(Number.isNaN(parseTs('N/A')));
  assert.ok(Number.isNaN(parseTs(undefined)));
});

test('availableYears ignores placeholder 1970 dates', () => {
  assert.deepEqual(availableYears(fixture), [2026, 2025]);
});

test('defaults to the latest year and computes core stats', () => {
  const st = analyze(fixture);
  assert.equal(st.meta.year, 2026);
  assert.equal(st.watch.count, 4);
  assert.equal(st.watch.peakHour, 23);
  assert.equal(st.watch.nightPct, 25);
  assert.equal(st.watch.days, 2);
  assert.equal(st.watch.longestSession.count, 3);
  assert.equal(st.searches.count, 3);
  assert.deepEqual(st.searches.top[0], { term: 'cats', count: 2 });
  assert.equal(st.searches.first.term, 'Cats');
  assert.equal(st.shares.topMethod, 'straight into DMs');
  assert.equal(st.likes.count, 1);
  assert.equal(st.comments.count, 1);
  assert.deepEqual(st.comments.topEmoji[0], { emoji: '😭', count: 2 });
  assert.equal(st.dms.total, 2);
  assert.equal(st.dms.sent, 1);
  assert.deepEqual(st.dms.top, [{ name: 'bestie', count: 2 }]);
  assert.equal(st.creator.posts, 3);
  assert.equal(st.creator.topPost.title, 'banger');
  assert.equal(st.creator.topPost.likes, 1200);
  assert.equal(st.creator.postStreak, 3);
  assert.equal(st.creator.followersGained, 2);
  assert.equal(st.creator.followersBefore, 1);
});

test('timezone offset shifts hours and years', () => {
  const st = analyze(fixture, { tzOffset: 120 }); // UTC+2: 23:00 -> 01:00 next day
  assert.equal(st.watch.peakHour, 1);
  assert.equal(st.creator.followersGained, 3); // 2025-12-31 23:00 UTC is 2026 locally
});

test('explicit past year works and missing sections give zeros', () => {
  const st = analyze(fixture, { year: 2025 });
  assert.equal(st.watch.count, 1);
  assert.equal(st.creator.posts, 0);
  assert.equal(st.live.hosted, 0);
});

test('rejects non-exports clearly', () => {
  assert.throws(() => analyze(null), /TikTok JSON export/);
  assert.throws(() => analyze([]), /TikTok JSON export/);
  assert.throws(() => analyze({ foo: 1 }), /No dated activity/);
});
