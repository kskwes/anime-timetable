(() => {
'use strict';

/* ========== 定数 ========== */
const STORAGE_KEY = 'animeTimetable.v1';
const SORT_KEY = 'animeTimetable.listSort';
const SEASONS = ['冬', '春', '夏', '秋'];
const DAYS = ['月', '火', '水', '木', '金', '土', '日'];
const STATUSES = ['○', '△', '×'];
const STATUS_LABEL = { '○': '継続', '△': '様子見', '×': '切る' };
const PALETTE = ['#ef4444', '#22c55e', '#3b82f6', '#a855f7', '#f59e0b', '#ec4899', '#14b8a6', '#8b5cf6', '#f97316', '#64748b'];
const MEDIA_VER = 2;
const OLD_DEFAULT_MEDIA_IDS = ['m_danime', 'm_abema', 'm_tver', 'm_netflix'];
const MANUAL = '__manual__';
const TV_ID = 'm_tv';
const DEFAULT_MEDIA = [
  { id: 'm_prime', name: 'Amazon Prime Video', color: '#00a8e1' },
  { id: 'm_dmmtv', name: 'DMM TV', color: '#ff2d6f' },
  { id: 'm_tv', name: 'TV放送', color: '#475569' },
];

/* ========== ユーティリティ ========== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const pad = n => String(n).padStart(2, '0');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function safeUrl(u) {
  try { const x = new URL(u); return (x.protocol === 'http:' || x.protocol === 'https:') ? x.href : ''; }
  catch { return ''; }
}
const seasonOfMonth = m => SEASONS[Math.floor((m - 1) / 3)];
const seasonKey = (y, s) => `${y}-${s}`;
const seasonRank = (y, s) => y * 4 + SEASONS.indexOf(s);
const seasonLabel = (y, s) => `${y}年${s}`;
function currentSeasonNow() { const d = new Date(); return { year: d.getFullYear(), season: seasonOfMonth(d.getMonth() + 1) }; }
// 月曜=0 … 日曜=6
function weekdayIdx(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || '');
  if (!m) return null;
  return (new Date(+m[1], +m[2] - 1, +m[3]).getDay() + 6) % 7;
}
const todayIdx = () => (new Date().getDay() + 6) % 7;
function fmtMD(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || '');
  return m ? `${+m[2]}/${+m[3]}` : '';
}

/* ========== 状態 ========== */
function defaultState() {
  const c = currentSeasonNow();
  return { version: 1, mediaVer: MEDIA_VER, media: DEFAULT_MEDIA.map(m => ({ ...m })), anime: [], seasons: [seasonKey(c.year, c.season)], current: c, lastExport: '' };
}
function normSchedule(a) {
  const sc = a.schedule;
  if (!sc || !Number.isInteger(sc.day) || sc.day < 0 || sc.day > 6) return null;
  return { day: sc.day, time: String(sc.time || '') };
}
// 配信場所は作品ごとに持つ。旧データ（時間割り側に持っていた版）からの移行を兼ねる
function pickMedia(a, ids) {
  const sc = a.schedule || {};
  const fromA = ids.has(a.mediaId);
  const mediaId = fromA ? a.mediaId : (ids.has(sc.mediaId) ? sc.mediaId : '');
  const channel = mediaId === TV_ID ? String((fromA ? a.channel : sc.channel) || '') : '';
  return { mediaId, channel };
}
function normalize(s) {
  const d = defaultState();
  let media = (Array.isArray(s.media) ? s.media : d.media).map(m => ({
    id: m.id || uid(),
    name: String(m.name || '').trim() || '(名称未設定)',
    color: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : '#64748b',
  }));
  if (s.mediaVer !== MEDIA_VER) {
    // 旧バージョンの初期媒体を現在の初期媒体に置き換える（自分で追加した媒体は残す）
    const custom = media.filter(m => !OLD_DEFAULT_MEDIA_IDS.includes(m.id) && !DEFAULT_MEDIA.some(dm => dm.id === m.id));
    media = [...DEFAULT_MEDIA.map(m => ({ ...m })), ...custom];
  }
  const mediaIds = new Set(media.map(m => m.id));
  const anime = (Array.isArray(s.anime) ? s.anime : []).map(a => ({
    id: a.id || uid(),
    year: parseInt(a.year) || d.current.year,
    season: SEASONS.includes(a.season) ? a.season : d.current.season,
    title: String(a.title || ''),
    url: String(a.url || ''),
    status: STATUSES.includes(a.status) ? a.status : '○',
    airDate: String(a.airDate || ''),
    airTime: String(a.airTime || ''),
    streamDate: String(a.streamDate || ''),
    streamTime: String(a.streamTime || ''),
    aniId: parseInt(a.aniId) || 0,
    ...pickMedia(a, mediaIds),
    cover: safeUrl(a.cover),
    ended: !!a.ended,
    rating: Math.min(5, Math.max(0, parseInt(a.rating) || 0)),
    memo: String(a.memo || ''),
    watched: Math.max(0, parseInt(a.watched) || 0),
    schedule: normSchedule(a),
  }));
  const cur = s.current && SEASONS.includes(s.current.season) && parseInt(s.current.year)
    ? { year: parseInt(s.current.year), season: s.current.season } : d.current;
  return {
    version: 1, mediaVer: MEDIA_VER, media, anime,
    seasons: Array.isArray(s.seasons) ? s.seasons.filter(x => typeof x === 'string') : [],
    current: cur,
    lastExport: typeof s.lastExport === 'string' ? s.lastExport : '',
  };
}
function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return normalize(JSON.parse(raw));
  } catch (e) { console.warn('load failed', e); }
  return defaultState();
}
let state = load();
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch (e) { toast('保存に失敗しました（保存容量・プライベートモードを確認）'); }
}
function ensureSeason(y, s) {
  const k = seasonKey(y, s);
  if (!state.seasons.includes(k)) state.seasons.push(k);
}
function allSeasons() {
  const set = new Map();
  const add = (y, s) => set.set(seasonKey(y, s), { year: y, season: s });
  state.seasons.forEach(k => { const [y, s] = k.split('-'); if (SEASONS.includes(s) && +y) add(+y, s); });
  state.anime.forEach(a => add(a.year, a.season));
  add(state.current.year, state.current.season);
  return Array.from(set.values()).sort((a, b) => seasonRank(b.year, b.season) - seasonRank(a.year, a.season));
}
const mediaOf = id => state.media.find(m => m.id === id) || null;
const animeInCurrent = () => state.anime.filter(a => a.year === state.current.year && a.season === state.current.season);
const animeById = id => state.anime.find(a => a.id === id);

/* ========== トースト・シート ========== */
let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}
function openSheet(id) {
  $$('.sheet').forEach(s => { s.hidden = s.id !== id; });
  $('#backdrop').hidden = false;
  document.body.classList.add('lock');
  const body = $('#' + id + ' .sheet-body'); if (body) body.scrollTop = 0;
}
function closeSheets() {
  $$('.sheet').forEach(s => { s.hidden = true; });
  $('#backdrop').hidden = true;
  document.body.classList.remove('lock');
}

/* ========== 描画: 共通パーツ ========== */
function counterHtml(a) {
  return `<div class="counter">
    <button type="button" class="cbtn" data-act="dec" aria-label="1話戻す">−</button>
    <span class="count"><b data-count="${a.id}">${a.watched}</b>話まで</span>
    <button type="button" class="cbtn plus" data-act="inc" aria-label="1話進める">＋1</button>
  </div>`;
}
function titleHtml(a) {
  const u = safeUrl(a.url);
  return u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(a.title)}</a>` : esc(a.title);
}
function imgHtml(url, cls) {
  return url ? `<img class="${cls}" src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : '';
}
function chipHtml(m, channel) {
  if (!m) return '';
  const ch = m.id === TV_ID && channel ? `（${channel}）` : '';
  return `<span class="chip" style="--c:${m.color}">${esc(m.name + ch)}</span>`;
}
function updateCounts(id) {
  const a = animeById(id); if (!a) return;
  $$(`[data-count="${id}"]`).forEach(el => { el.textContent = a.watched; });
}

/* ========== 描画: ヘッダー ========== */
function renderHeader() {
  const sel = $('#seasonSelect');
  sel.innerHTML = allSeasons().map(s => {
    const k = seasonKey(s.year, s.season);
    const cur = s.year === state.current.year && s.season === state.current.season;
    return `<option value="${k}"${cur ? ' selected' : ''}>${seasonLabel(s.year, s.season)}</option>`;
  }).join('');
}

/* ========== 描画: 登録一覧 ========== */
// 並び順（すべて昇順・同じ日付/曜日は時間順・×は常に最後）
// 配信日が未入力の作品は、初回放送の日時で代用する
function sortKey(a, mode) {
  const sd = a.streamDate || a.airDate, st = a.streamTime || a.airTime;
  if (mode === 'first') return [a.airDate || '9999-99-99', a.airTime || '99:99'];
  if (mode === 'stream') return [sd || '9999-99-99', st || '99:99'];
  const w = weekdayIdx(sd);
  return [w === null ? 7 : w, st || '99:99'];
}
function makeOrder(mode) {
  return (a, b) => {
    const grp = x => x.status === '×' ? 2 : x.ended ? 1 : 0; // 放送中 → 終了 → ×
    const ga = grp(a), gb = grp(b);
    if (ga !== gb) return ga - gb;
    const ka = sortKey(a, mode), kb = sortKey(b, mode);
    if (ka[0] !== kb[0]) return ka[0] < kb[0] ? -1 : 1;
    if (ka[1] !== kb[1]) return ka[1] < kb[1] ? -1 : 1;
    return a.title.localeCompare(b.title, 'ja');
  };
}
const listOrder = makeOrder('weekday');
let listSort = 'weekday';
try { const v = localStorage.getItem(SORT_KEY); if (['weekday', 'first', 'stream'].includes(v)) listSort = v; } catch (e) { /* ignore */ }
function listItemHtml(a) {
  const sm = mediaOf(a.mediaId);
  const wd = weekdayIdx(a.airDate);
  const air = a.airDate
    ? `初回 ${fmtMD(a.airDate)}（${DAYS[wd]}）${a.airTime ? ' ' + esc(a.airTime) : ''}`
    : '初回放送日未設定';
  const sw = weekdayIdx(a.streamDate);
  const strm = (a.streamDate || a.streamTime)
    ? `配信 ${a.streamDate ? fmtMD(a.streamDate) + (sw !== null ? `（${DAYS[sw]}）` : '') : ''}${a.streamTime ? ' ' + esc(a.streamTime) : ''}`
    : '';
  const off = a.status === '×';
  const done = a.ended && !off;
  const extra = (a.rating || a.memo)
    ? `<div class="card-note">${a.rating ? `<span class="stars-view">${'★'.repeat(a.rating)}${'☆'.repeat(5 - a.rating)}</span>` : ''}${a.memo ? `<p>${esc(a.memo)}</p>` : ''}</div>`
    : '';
  const schedLabel = done ? '終了（時間割りから除外）' : a.schedule ? `時間割り: ${DAYS[a.schedule.day]} ${esc(a.schedule.time || '--:--')}` : '＋時間割り';
  return `<article class="card${off ? ' dim' : ''}${a.cover ? ' has-cover' : ''}" data-id="${a.id}">${imgHtml(a.cover, 'card-cover')}<div class="card-main">
    <div class="card-top">
      ${done ? '<span class="badge" data-s="終" title="終了">終</span>' : `<span class="badge" data-s="${a.status}" title="${STATUS_LABEL[a.status]}">${a.status}</span>`}
      <div class="card-title">${titleHtml(a)}</div>
    </div>
    <div class="card-meta"><span>${air}</span>${strm ? `<span>${strm}</span>` : ''}${chipHtml(sm, a.channel)}</div>
    ${extra}
    <div class="card-bottom">
      ${counterHtml(a)}
      <div class="card-actions">
        <button type="button" class="mini${a.schedule && !off && !done ? ' on' : ''}" data-act="schedule"${off || done ? ' disabled' : ''}>${schedLabel}</button>
        <button type="button" class="mini" data-act="edit">編集</button>
      </div>
    </div>
  </div></article>`;
}
function renderList() {
  const items = animeInCurrent().sort(makeOrder(listSort));
  const c = s => items.filter(a => a.status === s && (s === '×' || !a.ended)).length;
  const ended = items.filter(a => a.ended && a.status !== '×').length;
  $('#listSummary').textContent = items.length
    ? `全${items.length}作品　○ ${c('○')}　△ ${c('△')}　× ${c('×')}　終了 ${ended}`
    : '';
  $('#animeList').innerHTML = items.length
    ? items.map(listItemHtml).join('')
    : `<div class="empty">${esc(seasonLabel(state.current.year, state.current.season))}の登録はまだありません。<br>右下の「＋ アニメを登録」から追加してください。</div>`;
}

/* ========== 描画: 時間割り ========== */
let dayIdx = todayIdx();
function slotHtml(a) {
  const m = mediaOf(a.mediaId);
  const c = m ? m.color : '#9ca3af';
  return `<div class="slot" data-id="${a.id}" style="--c:${c};--c-bg:${c}1f">
    <div class="slot-time">${esc(a.schedule.time || '--:--')}</div>
    ${imgHtml(a.cover, 'slot-cover')}
    <div class="slot-body">
      <div class="slot-title">${titleHtml(a)}</div>
      <div class="slot-sub">${chipHtml(m, a.channel) || '<span class="chip" style="--c:#9ca3af">配信場所未設定</span>'}</div>
    </div>
    ${counterHtml(a)}
  </div>`;
}
function updateDayTabs() {
  $$('#dayTabs .day-tab').forEach(b => b.classList.toggle('active', +b.dataset.day === dayIdx));
}
function alignPager() {
  const p = $('#dayPager');
  if (p.clientWidth) p.scrollLeft = (dayIdx + 1) * p.clientWidth;
}
function renderTimetable() {
  const items = animeInCurrent().filter(a => a.schedule && a.status !== '×' && !a.ended);
  const byDay = DAYS.map((_, d) => items
    .filter(a => a.schedule.day === d)
    .sort((a, b) => (a.schedule.time || '99:99').localeCompare(b.schedule.time || '99:99') || a.title.localeCompare(b.title, 'ja')));
  $('#dayTabs').innerHTML = DAYS.map((n, d) =>
    `<button type="button" class="day-tab${d === todayIdx() ? ' today' : ''}" data-day="${d}">${n}${byDay[d].length ? `<i>${byDay[d].length}</i>` : ''}</button>`).join('');
  $('#legend').innerHTML = state.media.map(m => chipHtml(m)).join('');
  const paneHtml = d => `<div class="day-pane" data-day="${d}">
      <h3 class="pane-title">${DAYS[d]}曜日${d === todayIdx() ? '<span class="today-mark">今日</span>' : ''}</h3>
      ${byDay[d].length ? byDay[d].map(slotHtml).join('') : '<p class="empty-day">この曜日の予定はありません</p>'}
    </div>`;
  // 日(複製) → 月〜日 → 月(複製)。端の複製までスワイプしたら、反対側の本物へ瞬時にジャンプする
  $('#dayPager').innerHTML = [6, 0, 1, 2, 3, 4, 5, 6, 0].map(paneHtml).join('');
  updateDayTabs();
  alignPager();
}

function render() {
  renderHeader();
  renderList();
  renderTimetable();
}

/* ========== ビュー切替 ========== */
function setView(v) {
  document.body.dataset.view = v;
  $$('.view').forEach(el => el.classList.toggle('active', el.id === v + 'View'));
  $$('.view-tabs button').forEach(b => b.classList.toggle('active', b.dataset.view === v));
  if (v === 'timetable') alignPager();
  window.scrollTo(0, 0);
}

/* ========== 登録・編集シート ========== */
let editingId = null;
let pendingAniId = 0;
let pendingCover = '';
let formRating = 0;
let searchResultsData = [];

function fillMediaSelect(selectedId) {
  $('#fMedia').innerHTML = '<option value="">（未設定）</option>' +
    state.media.map(m => `<option value="${m.id}"${m.id === selectedId ? ' selected' : ''}>${esc(m.name)}</option>`).join('') +
    `<option value="${MANUAL}">手動入力…</option>`;
  $('#fMediaManual').value = '';
  updateMediaFields();
}
function updateMediaFields() {
  const v = $('#fMedia').value;
  $('#fMediaManualWrap').hidden = v !== MANUAL;
  $('#fChannelWrap').hidden = v !== TV_ID;
}
function updateWeekdayField() {
  const w = weekdayIdx($('#fDate').value);
  $('#fWeekday').value = w === null ? '—' : DAYS[w] + '曜日';
  const sw = weekdayIdx($('#fStreamDate').value);
  $('#fStreamWeekday').value = sw === null ? '—' : DAYS[sw] + '曜日';
}
function renderStars() {
  $$('#fStars button').forEach(b => b.classList.toggle('on', +b.dataset.star <= formRating));
}
function setEndedRadio(v) {
  const r = $(`#fEndedSeg input[value="${v ? 1 : 0}"]`); if (r) r.checked = true;
}
function setStatusRadio(v) {
  const r = $(`#fStatusSeg input[value="${v}"]`); if (r) r.checked = true;
}
function openAnimeSheet(id) {
  editingId = id || null;
  pendingAniId = 0;
  pendingCover = '';
  const a = id ? animeById(id) : null;
  $('#animeSheetTitle').textContent = a ? 'アニメを編集' : 'アニメを登録';
  $('#searchBox').hidden = !!a;
  $('#deleteBtn').hidden = !a;
  $('#searchInput').value = '';
  $('#searchStatus').textContent = '';
  $('#searchResults').innerHTML = '';
  searchResultsData = [];
  $('#fYear').value = a ? a.year : state.current.year;
  $('#fSeason').value = a ? a.season : state.current.season;
  $('#fTitle').value = a ? a.title : '';
  $('#fUrl').value = a ? a.url : '';
  setStatusRadio(a ? a.status : '○');
  $('#fDate').value = a ? a.airDate : '';
  $('#fTime').value = a ? a.airTime : '';
  $('#fStreamDate').value = a ? a.streamDate : '';
  $('#fStreamTime').value = a ? a.streamTime : '';
  fillMediaSelect(a ? a.mediaId : '');
  $('#fChannel').value = a ? a.channel : '';
  $('#fWatched').value = a ? a.watched : 0;
  setEndedRadio(a ? a.ended : false);
  formRating = a ? a.rating : 0;
  renderStars();
  $('#fMemo').value = a ? a.memo : '';
  updateWeekdayField();
  openSheet('animeSheet');
}

/* ---- AniList 検索 ---- */
function jstParts(unix) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const p = Object.fromEntries(f.formatToParts(new Date(unix * 1000)).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
async function anilistQuery(query, variables) {
  const res = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || json.errors) throw new Error('anilist ' + res.status);
  return json.data.Page.media;
}
async function searchAniList(q) {
  const base = 'id season seasonYear format title{native romaji} startDate{year month day} externalLinks{url site type} coverImage{large}';
  const withSchedule = `query($s:String){Page(perPage:10){media(search:$s,type:ANIME,sort:SEARCH_MATCH){${base} airingSchedule(perPage:1){nodes{episode airingAt}}}}}`;
  const plain = `query($s:String){Page(perPage:10){media(search:$s,type:ANIME,sort:SEARCH_MATCH){${base}}}}`;
  try { return await anilistQuery(withSchedule, { s: q }); }
  catch (e) { return await anilistQuery(plain, { s: q }); }
}
function parseAniResult(m) {
  const title = (m.title && (m.title.native || m.title.romaji)) || '(タイトル不明)';
  let date = '', time = '';
  const nodes = m.airingSchedule && m.airingSchedule.nodes;
  const ep1 = nodes && nodes.find(n => n.episode === 1);
  if (ep1) { const p = jstParts(ep1.airingAt); date = p.date; time = p.time; }
  else if (m.startDate && m.startDate.year && m.startDate.month && m.startDate.day) {
    date = `${m.startDate.year}-${pad(m.startDate.month)}-${pad(m.startDate.day)}`;
  }
  let year = null, season = null;
  if (date) { year = +date.slice(0, 4); season = seasonOfMonth(+date.slice(5, 7)); }
  else if (m.seasonYear && m.season) {
    year = m.seasonYear; season = { WINTER: '冬', SPRING: '春', SUMMER: '夏', FALL: '秋' }[m.season] || null;
  }
  const links = Array.isArray(m.externalLinks) ? m.externalLinks : [];
  const official = links.find(l => l && /^official\s*site$/i.test(l.site || '') && safeUrl(l.url));
  return { id: m.id, title, url: official ? official.url : '', date, time, year, season, format: m.format || '', cover: (m.coverImage && m.coverImage.large) || '' };
}
async function doSearch() {
  const q = $('#searchInput').value.trim();
  if (!q) return;
  const st = $('#searchStatus'), ul = $('#searchResults');
  st.textContent = '検索中…'; ul.innerHTML = '';
  try {
    const list = (await searchAniList(q)).map(parseAniResult);
    searchResultsData = list;
    st.textContent = list.length ? '候補をタップすると下のフォームに入力されます' : '見つかりませんでした。手動で入力できます。';
    ul.innerHTML = list.map((r, i) => {
      const when = r.year && r.season ? seasonLabel(r.year, r.season) : '時期不明';
      const info = [when, r.date ? `初回 ${r.date}${r.time ? ' ' + r.time : ''}` : '', r.format].filter(Boolean).join(' ・ ');
      return `<li><button type="button" data-ridx="${i}">${esc(r.title)}<small>${esc(info)}</small></button></li>`;
    }).join('');
  } catch (e) {
    st.textContent = '検索に失敗しました。通信状況を確認するか、手動で入力してください。';
  }
}
function applySearchResult(i) {
  const r = searchResultsData[i]; if (!r) return;
  pendingAniId = r.id || 0;
  pendingCover = r.cover || '';
  $('#fTitle').value = r.title;
  $('#fUrl').value = r.url; // 公式サイトのみ。無い場合は空にする
  if (r.date) $('#fDate').value = r.date;
  if (r.time) $('#fTime').value = r.time;
  if (r.year) $('#fYear').value = r.year;
  if (r.season) $('#fSeason').value = r.season;
  updateWeekdayField();
  $('#searchResults').innerHTML = '';
  $('#searchStatus').textContent = '入力しました。配信場所・URLなどを確認して保存してください。';
  $('#animeForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function saveAnimeForm(e) {
  e.preventDefault();
  const data = {
    year: parseInt($('#fYear').value),
    season: $('#fSeason').value,
    title: $('#fTitle').value.trim(),
    url: $('#fUrl').value.trim(),
    status: ($('#fStatusSeg input:checked') || {}).value || '○',
    airDate: $('#fDate').value,
    airTime: $('#fTime').value,
    streamDate: $('#fStreamDate').value,
    streamTime: $('#fStreamTime').value,
    mediaId: $('#fMedia').value,
    watched: Math.max(0, parseInt($('#fWatched').value) || 0),
    ended: (($('#fEndedSeg input:checked') || {}).value) === '1',
    rating: formRating,
    memo: $('#fMemo').value.trim(),
  };
  if (!data.title || !data.year) return;
  if (data.url && !safeUrl(data.url)) { toast('URLは http:// か https:// で始めてください'); return; }
  if (data.mediaId === MANUAL) {
    const name = $('#fMediaManual').value.trim();
    if (!name) { toast('配信場所の名前を入力してください'); return; }
    let m = state.media.find(x => x.name.toLowerCase() === name.toLowerCase());
    if (!m) { m = { id: uid(), name, color: PALETTE[state.media.length % PALETTE.length] }; state.media.push(m); }
    data.mediaId = m.id;
  }
  data.channel = data.mediaId === TV_ID ? $('#fChannel').value.trim() : '';
  if (pendingAniId) data.aniId = pendingAniId;
  if (pendingCover) data.cover = safeUrl(pendingCover);
  if (editingId) {
    const a = animeById(editingId); if (!a) return;
    Object.assign(a, data);
  } else {
    state.anime.push({ id: uid(), ...data, schedule: null });
  }
  ensureSeason(data.year, data.season);
  state.current = { year: data.year, season: data.season };
  save(); closeSheets(); render();
  toast('保存しました');
}

/* ========== 作品ピッカー（クールの一覧から選ぶ） ========== */
const SEASON_CACHE_KEY = 'animeTimetable.seasonCache.v2';
const ANI_SEASON = { '冬': 'WINTER', '春': 'SPRING', '夏': 'SUMMER', '秋': 'FALL' };
const FORMAT_LABEL = { TV: 'TV', TV_SHORT: 'TVショート', ONA: '配信', MOVIE: '映画', OVA: 'OVA', SPECIAL: '特別編', MUSIC: '音楽' };
const pick = { items: [], selected: new Set(), open: new Set(), loading: false };
const carry = { selected: new Set() };

function readCache() {
  try { return JSON.parse(localStorage.getItem(SEASON_CACHE_KEY)) || {}; } catch (e) { return {}; }
}
function writeCache(c) {
  try {
    const keys = Object.keys(c).sort((a, b) => (c[b].fetchedAt || 0) - (c[a].fetchedAt || 0));
    keys.slice(6).forEach(k => { delete c[k]; });
    localStorage.setItem(SEASON_CACHE_KEY, JSON.stringify(c));
  } catch (e) { /* 容量不足などは無視（毎回取得するだけ） */ }
}
const foldText = s => String(s || '').normalize('NFKC').toLowerCase()
  .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
const isTvFormat = f => f === 'TV' || f === 'TV_SHORT';

async function anilistData(query, variables) {
  const res = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || json.errors) { const err = new Error('anilist ' + res.status); err.status = res.status; throw err; }
  return json.data;
}
const anilistPage = async (query, variables) => (await anilistData(query, variables)).Page;
function trailerUrl(t) {
  if (!t || !t.id) return '';
  const id = encodeURIComponent(t.id);
  if (t.site === 'youtube') return `https://www.youtube.com/watch?v=${id}`;
  if (t.site === 'dailymotion') return `https://www.dailymotion.com/video/${id}`;
  return '';
}
function parseSeasonItem(m) {
  const r = parseAniResult(m);
  const t = m.title || {};
  const links = Array.isArray(m.externalLinks) ? m.externalLinks : [];
  const x = links.find(l => l && /^(twitter|x)$/i.test(l.site || '') && safeUrl(l.url));
  const studios = ((m.studios && m.studios.nodes) || []).map(s => s && s.name).filter(Boolean);
  const edges = (m.relations && m.relations.edges) || [];
  return {
    id: m.id, title: r.title, url: r.url, date: r.date, time: r.time, format: r.format,
    alt: [t.native, t.romaji, t.english].filter(Boolean).join(' '),
    cover: safeUrl(r.cover), thumb: safeUrl(m.coverImage && m.coverImage.medium) || safeUrl(r.cover),
    studio: studios.slice(0, 2).join('・'),
    sequel: edges.some(e => e && e.relationType === 'PREQUEL'),
    pv: trailerUrl(m.trailer), x: x ? x.url : '',
  };
}
async function fetchSeasonList(year, season, onProgress) {
  const core = 'id season seasonYear format title{native romaji english} startDate{year month day} externalLinks{url site} coverImage{medium large}';
  const extras = ' studios(isMain:true){nodes{name}} relations{edges{relationType}} trailer{id site}';
  const sched = ' airingSchedule(perPage:1){nodes{episode airingAt}}';
  // 取得に失敗したら、項目を減らして順に再試行する（全部入り → スタジオ等なし → 最小）
  const levels = [core + extras + sched, core + sched, core];
  const q = f => `query($y:Int,$s:MediaSeason,$p:Int){Page(page:$p,perPage:20){pageInfo{hasNextPage} media(season:$s,seasonYear:$y,type:ANIME,sort:POPULARITY_DESC){${f}}}}`;
  let lv = 0;
  const map = new Map();
  for (let page = 1; page <= 12; page++) {
    const vars = { y: year, s: ANI_SEASON[season], p: page };
    let data;
    for (;;) {
      try { data = await anilistPage(q(levels[lv]), vars); break; }
      catch (e) {
        if (page === 1 && e.status !== 429 && lv < levels.length - 1) { lv++; continue; }
        throw e;
      }
    }
    data.media.forEach(m => { if (!map.has(m.id)) map.set(m.id, parseSeasonItem(m)); });
    if (onProgress) onProgress(map.size);
    if (!data.pageInfo.hasNextPage) break;
  }
  return Array.from(map.values());
}

const sameWork = (a, aniId, title) => (aniId && a.aniId === aniId) || a.title === title;
const isRegistered = it => animeInCurrent().some(a => sameWork(a, it.id, it.title));

function pickVisible() {
  const q = foldText($('#pickSearch').value.trim());
  const tvOnly = $('#pickTvOnly').checked;
  let list = pick.items.map((it, rank) => ({ it, rank }))
    .filter(({ it }) => (!tvOnly || isTvFormat(it.format)) && (!q || foldText(it.alt).includes(q)));
  if ($('#pickSort').value === 'day') {
    const key = it => [weekdayIdx(it.date) ?? 7, it.time || '99:99'];
    list.sort((a, b) => {
      const ka = key(a.it), kb = key(b.it);
      return ka[0] - kb[0] || ka[1].localeCompare(kb[1]) || a.rank - b.rank;
    });
  }
  return list.map(x => x.it);
}
function pickInfo(it) {
  const w = weekdayIdx(it.date);
  const when = it.date ? `初回 ${fmtMD(it.date)}（${DAYS[w]}）${it.time ? ' ' + it.time : ''}` : '初回放送日未定';
  return [when, it.studio, FORMAT_LABEL[it.format] || it.format].filter(Boolean).join(' ・ ');
}
function updatePickCount() {
  const n = pick.items.filter(it => pick.selected.has(it.id) && !isRegistered(it)).length;
  const b = $('#pickAdd');
  b.disabled = n === 0;
  b.textContent = n ? `選択した${n}件を登録` : '選択した作品を登録';
}
function renderPicker() {
  const list = pickVisible();
  $('#pickList').innerHTML = list.length
    ? list.map(it => {
        const done = isRegistered(it);
        const sel = pick.selected.has(it.id);
        const open = pick.open.has(it.id);
        const links = [['公式サイト', it.url], ['PV', it.pv], ['公式X', it.x]].filter(l => l[1]);
        const detail = links.length
          ? links.map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${n}</a>`).join('')
          : '<span class="hint">リンク情報がありません</span>';
        return `<div class="pick-card${done ? ' done' : ''}">
          <div class="pick-top">
            <label class="pick-row">
              <input type="checkbox" data-pid="${it.id}"${done ? ' checked disabled' : sel ? ' checked' : ''}>
              ${imgHtml(it.thumb, 'thumb')}
              <span class="pick-main"><b>${esc(it.title)}${it.sequel ? '<span class="tag">続編</span>' : ''}</b><small>${esc(pickInfo(it))}</small></span>
              ${done ? '<em class="pick-badge">登録済み</em>' : ''}
            </label>
            <button type="button" class="pick-more" data-more="${it.id}" aria-expanded="${open}">${open ? '閉じる' : '詳細'}</button>
          </div>
          <div class="pick-detail"${open ? '' : ' hidden'}>${detail}</div>
        </div>`;
      }).join('')
    : `<p class="empty">${pick.loading ? '' : pick.items.length ? '条件に合う作品がありません。' : 'このクールの作品が見つかりませんでした。'}</p>`;
  updatePickCount();
}
function setPickStatus(fetchedAt) {
  const d = new Date(fetchedAt);
  $('#pickStatus').textContent = `${pick.items.length}件（${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())} 取得）。放送日・時間はAniListの情報で、変更されることがあります。`;
}
async function loadPickList(force) {
  if (pick.loading) return;
  const { year, season } = state.current;
  const key = seasonKey(year, season);
  const cache = readCache();
  if (!force && cache[key] && Array.isArray(cache[key].items)) {
    pick.items = cache[key].items;
    setPickStatus(cache[key].fetchedAt);
    renderPicker();
    return;
  }
  pick.loading = true;
  $('#pickReload').disabled = true;
  $('#pickStatus').textContent = '読み込み中…';
  try {
    const items = await fetchSeasonList(year, season, n => { $('#pickStatus').textContent = `読み込み中… ${n}件`; });
    pick.items = items;
    const c = readCache(); c[key] = { fetchedAt: Date.now(), items }; writeCache(c);
    setPickStatus(Date.now());
  } catch (e) {
    $('#pickStatus').textContent = '取得に失敗しました。通信状況を確認して「更新」を押してください。' +
      (pick.items.length ? '（保存済みの一覧を表示中）' : '');
  } finally {
    pick.loading = false;
    $('#pickReload').disabled = false;
    renderPicker();
  }
}
function openPicker() {
  pick.items = [];
  pick.selected.clear();
  pick.open.clear();
  $('#pickSearch').value = '';
  $('#pickerTitle').textContent = `${seasonLabel(state.current.year, state.current.season)}のアニメを選ぶ`;
  openSheet('pickerSheet');
  renderPicker();
  loadPickList(false);
}
function registerPicked() {
  const { year, season } = state.current;
  const chosen = pick.items.filter(it => pick.selected.has(it.id) && !isRegistered(it));
  if (!chosen.length) return;
  chosen.forEach(it => state.anime.push({
    id: uid(), year, season, title: it.title, url: it.url, status: '○',
    airDate: it.date, airTime: it.time, watched: 0, schedule: null, aniId: it.id, cover: it.cover || '',
  }));
  ensureSeason(year, season);
  save(); closeSheets(); render();
  toast(`${chosen.length}件を登録しました`);
}

/* ---- 前のクールから引き継ぐ ---- */
function carrySourceItems() {
  const v = $('#carrySrc').value; if (!v) return [];
  const [y, s] = v.split('-');
  return state.anime.filter(a => a.year === +y && a.season === s).sort(listOrder);
}
function renderCarry(resetSelection) {
  const items = carrySourceItems();
  if (resetSelection) {
    carry.selected = new Set(items.filter(a => a.status === '○' && !a.ended && !animeInCurrent().some(c => sameWork(c, a.aniId, a.title))).map(a => a.id));
  }
  $('#carryList').innerHTML = items.length
    ? items.map(a => {
        const done = animeInCurrent().some(c => sameWork(c, a.aniId, a.title));
        const sc = a.schedule ? `時間割り ${DAYS[a.schedule.day]} ${a.schedule.time || '--:--'}` : '時間割り未設定';
        return `<label class="pick-item${done || a.status === '×' ? ' done' : ''}">
          <input type="checkbox" data-cid="${a.id}"${done ? ' checked disabled' : carry.selected.has(a.id) ? ' checked' : ''}>
          <span class="pick-main"><b>${esc(a.title)}</b><small>${a.ended ? '終了' : a.status + ' ' + STATUS_LABEL[a.status]} ・ ${a.watched}話まで ・ ${esc(sc)}</small></span>
          ${done ? '<em class="pick-badge">登録済み</em>' : ''}
        </label>`;
      }).join('')
    : '<p class="empty">このクールに記録がありません。</p>';
  updateCarryCount();
}
function updateCarryCount() {
  const n = carry.selected.size;
  const b = $('#carryAdd');
  b.disabled = n === 0;
  b.textContent = n ? `選択した${n}件を引き継ぐ` : '選択した作品を引き継ぐ';
}
function openCarry() {
  const cur = state.current;
  const counts = s => state.anime.filter(a => a.year === s.year && a.season === s.season).length;
  const sources = allSeasons().filter(s => !(s.year === cur.year && s.season === cur.season) && counts(s) > 0);
  if (!sources.length) { toast('引き継げる他のクールの記録がありません'); return; }
  const rank = seasonRank(cur.year, cur.season);
  const def = sources.find(s => seasonRank(s.year, s.season) < rank) || sources[0];
  $('#carrySrc').innerHTML = sources.map(s => {
    const k = seasonKey(s.year, s.season);
    return `<option value="${k}"${s === def ? ' selected' : ''}>${seasonLabel(s.year, s.season)}（${counts(s)}件）</option>`;
  }).join('');
  openSheet('carrySheet');
  renderCarry(true);
}
function carryRegister() {
  const { year, season } = state.current;
  const chosen = carrySourceItems().filter(a => carry.selected.has(a.id) && !animeInCurrent().some(c => sameWork(c, a.aniId, a.title)));
  if (!chosen.length) return;
  chosen.forEach(a => state.anime.push({
    id: uid(), year, season, title: a.title, url: a.url, status: '○',
    airDate: a.airDate, airTime: a.airTime, streamDate: a.streamDate, streamTime: a.streamTime, mediaId: a.mediaId || '', channel: a.channel || '', watched: a.watched,
    schedule: a.schedule ? { ...a.schedule } : null, aniId: a.aniId || 0, cover: a.cover || '',
  }));
  ensureSeason(year, season);
  save(); closeSheets(); render();
  toast(`${chosen.length}件を引き継ぎました`);
}

function bindPicker() {
  $('#pickSearch').addEventListener('input', renderPicker);
  $('#pickTvOnly').addEventListener('change', renderPicker);
  $('#pickSort').addEventListener('change', renderPicker);
  $('#pickReload').addEventListener('click', () => loadPickList(true));
  $('#pickList').addEventListener('change', e => {
    const c = e.target.closest('[data-pid]'); if (!c) return;
    const id = +c.dataset.pid;
    if (c.checked) pick.selected.add(id); else pick.selected.delete(id);
    updatePickCount();
  });
  $('#pickList').addEventListener('click', e => {
    const b = e.target.closest('[data-more]'); if (!b) return;
    const id = +b.dataset.more;
    const open = !pick.open.has(id);
    if (open) pick.open.add(id); else pick.open.delete(id);
    b.setAttribute('aria-expanded', open);
    b.textContent = open ? '閉じる' : '詳細';
    b.closest('.pick-card').querySelector('.pick-detail').hidden = !open;
  });
  $('#pickAdd').addEventListener('click', registerPicked);
  $('#pickOther').addEventListener('click', () => openAnimeSheet(null));
  $('#pickCarry').addEventListener('click', openCarry);
  $('#carrySrc').addEventListener('change', () => renderCarry(true));
  $('#carryList').addEventListener('change', e => {
    const c = e.target.closest('[data-cid]'); if (!c) return;
    if (c.checked) carry.selected.add(c.dataset.cid); else carry.selected.delete(c.dataset.cid);
    updateCarryCount();
  });
  $('#carryAdd').addEventListener('click', carryRegister);
}

/* ========== 登録済みの作品の画像を取得 ========== */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const cv = { groups: [], running: false };
const CV_FIELDS = 'id title{native romaji english} startDate{year} format coverImage{medium large}';

function cvCand(m) {
  const t = m.title || {};
  return {
    id: m.id,
    title: t.native || t.romaji || t.english || '',
    alts: [t.native, t.romaji, t.english].filter(Boolean),
    year: (m.startDate && m.startDate.year) || '',
    format: FORMAT_LABEL[m.format] || m.format || '',
    thumb: safeUrl(m.coverImage && m.coverImage.medium),
    cover: safeUrl(m.coverImage && m.coverImage.large),
  };
}
// 作品番号のある作品：番号で一括取得して、そのまま付ける（確実なので確認なし）
async function cvPhaseA(list) {
  const ids = [...new Set(list.map(a => a.aniId))];
  let applied = 0;
  for (let i = 0; i < ids.length; i += 50) {
    const page = await anilistPage('query($ids:[Int]){Page(perPage:50){media(id_in:$ids,type:ANIME){id coverImage{large}}}}', { ids: ids.slice(i, i + 50) });
    page.media.forEach(m => {
      const url = safeUrl(m.coverImage && m.coverImage.large); if (!url) return;
      state.anime.forEach(a => { if (a.aniId === m.id && !a.cover) { a.cover = url; applied++; } });
    });
    save();
    if (i + 50 < ids.length) await sleep(800);
  }
  return applied;
}
// 作品番号のない作品：タイトルで検索（5件ずつまとめて問い合わせ）
async function cvSearchBatch(titles) {
  const vars = {};
  const decl = titles.map((_, i) => `$s${i}:String`).join(',');
  const body = titles.map((t, i) => { vars['s' + i] = t; return `q${i}:Page(perPage:3){media(search:$s${i},type:ANIME,sort:SEARCH_MATCH){${CV_FIELDS}}}`; }).join(' ');
  const data = await anilistData(`query(${decl}){${body}}`, vars);
  return titles.map((_, i) => ((data['q' + i] || {}).media || []).map(cvCand).filter(c => c.cover));
}
async function cvSearchAll(titles, onProgress) {
  const out = new Map();
  let stopped = false;
  for (let i = 0; i < titles.length && !stopped; i += 5) {
    const chunk = titles.slice(i, i + 5);
    let res = null;
    try { res = await cvSearchBatch(chunk); }
    catch (e) {
      if (e.status === 429) { stopped = true; break; }
      res = [];
      for (const t of chunk) {   // まとめて失敗したときは1件ずつ
        try { res.push((await cvSearchBatch([t]))[0]); }
        catch (e2) { if (e2.status === 429) { stopped = true; break; } res.push([]); }
        await sleep(700);
      }
      if (stopped) break;
    }
    chunk.forEach((t, j) => out.set(t, res[j] || []));
    onProgress(Math.min(i + 5, titles.length), titles.length);
    await sleep(900);   // AniListの回数制限（1分90回）に収める
  }
  return { out, stopped };
}
function cvRowHtml(g, gi) {
  const c = g.cands[g.sel];
  const exact = c && c.alts.some(x => foldText(x) === foldText(g.title));
  const opts = g.cands.map((x, i) => `<option value="${i}"${i === g.sel ? ' selected' : ''}>${esc(x.title)}（${esc(String(x.year || '年不明'))}・${esc(x.format)}）</option>`).join('')
    + `<option value="-1"${g.sel < 0 ? ' selected' : ''}>付けない</option>`;
  return `<div class="cv-row" data-gi="${gi}">
    <div class="cv-old">${esc(g.title)}</div>
    <div class="cv-new">${c ? imgHtml(c.thumb || c.cover, 'thumb') : '<span class="thumb"></span>'}
      <div class="cv-pick"><select data-cvsel>${opts}</select>${c && !exact ? '<small class="cv-warn">⚠ タイトルが一致しません。確認してください</small>' : ''}</div>
    </div>
  </div>`;
}
function updateCvCount() {
  const n = cv.groups.filter(g => g.sel >= 0).length;
  const b = $('#cvApply');
  b.disabled = n === 0;
  b.textContent = n ? `選択した${n}件を適用` : '適用';
}
async function openCovers() {
  if (cv.running) return;
  const miss = state.anime.filter(a => !a.cover);
  const withId = miss.filter(a => a.aniId), noId = miss.filter(a => !a.aniId);
  if (!miss.length) { toast('画像のない作品はありません'); return; }
  cv.running = true; cv.groups = [];
  $('#cvList').innerHTML = ''; $('#cvMissing').textContent = '';
  updateCvCount();
  openSheet('coverSheet');
  const st = t => { $('#cvStatus').textContent = t; };
  st('取得中…');
  const notes = [];
  let missing = [];
  try {
    if (withId.length) {
      st(`作品番号のある${withId.length}件の画像を取得中…`);
      const n = await cvPhaseA(withId);
      notes.push(`作品番号のある作品に${n}件の画像を付けました。`);
      render();
    }
    if (noId.length) {
      const titles = [...new Set(noId.map(a => a.title))];
      const { out, stopped } = await cvSearchAll(titles, (d, t) => st(`番号のない作品を検索中… ${d}/${t}`));
      cv.groups = titles.filter(t => (out.get(t) || []).length).map(t => ({ title: t, cands: out.get(t), sel: 0 }));
      missing = titles.filter(t => out.has(t) && !(out.get(t) || []).length);
      notes.push(`番号のない作品は、候補を確認して「適用」を押してください。`);
      if (stopped) notes.push('AniListの回数制限に達したため途中で止まりました。少し待ってから、もう一度「画像を取得」を押すと続きを取得します。');
    }
  } catch (e) {
    notes.push('取得に失敗しました。通信状況を確認して、もう一度お試しください。');
  } finally { cv.running = false; }
  st(notes.join(' '));
  $('#cvList').innerHTML = cv.groups.map(cvRowHtml).join('');
  $('#cvMissing').textContent = missing.length ? `候補が見つからなかった作品（画像なしのままです）: ${missing.join('、')}` : '';
  updateCvCount();
}
function applyCovers() {
  let n = 0;
  cv.groups.forEach(g => {
    const c = g.cands[g.sel]; if (g.sel < 0 || !c) return;
    state.anime.forEach(a => { if (!a.aniId && !a.cover && a.title === g.title) { a.cover = c.cover; a.aniId = c.id; n++; } });
  });
  save(); closeSheets(); render();
  toast(`${n}件に画像を付けました`);
}
function bindCovers() {
  $('#fetchCoversBtn').addEventListener('click', openCovers);
  $('#cvList').addEventListener('change', e => {
    const sel = e.target.closest('[data-cvsel]'); if (!sel) return;
    const row = sel.closest('.cv-row');
    const gi = +row.dataset.gi;
    cv.groups[gi].sel = +sel.value;
    row.outerHTML = cvRowHtml(cv.groups[gi], gi);
    updateCvCount();
  });
  $('#cvApply').addEventListener('click', applyCovers);
}

/* ========== 時間割り登録シート ========== */
let schedId = null;
function openScheduleSheet(id) {
  const a = animeById(id); if (!a) return;
  schedId = id;
  $('#schedTitle').textContent = a.title;
  const day = a.schedule ? a.schedule.day : (weekdayIdx(a.streamDate) ?? weekdayIdx(a.airDate) ?? todayIdx());
  const r = $(`#schedDays input[value="${day}"]`); if (r) r.checked = true;
  $('#schedTime').value = a.schedule ? a.schedule.time : (a.streamTime || a.airTime);
  const fmtDT = (d, t) => {
    const w = weekdayIdx(d);
    return `${d ? fmtMD(d) + (w !== null ? `（${DAYS[w]}）` : '') : ''}${t ? ' ' + t : ''}`.trim();
  };
  $('#schedFirst').textContent = [
    (a.airDate || a.airTime) ? `初回放送: ${fmtDT(a.airDate, a.airTime)}` : '',
    (a.streamDate || a.streamTime) ? `配信: ${fmtDT(a.streamDate, a.streamTime)}` : '',
  ].filter(Boolean).join('　');
  const sm = mediaOf(a.mediaId);
  $('#schedMedia').innerHTML = sm
    ? `配信場所: ${chipHtml(sm, a.channel)}（時間割りでこの色になります。変更は「編集」から）`
    : '配信場所が未設定です。「編集」で設定すると色分けされます。';
  $('#schedRemove').hidden = !a.schedule;
  openSheet('scheduleSheet');
}
function saveSchedule() {
  const a = animeById(schedId); if (!a) return;
  const d = $('#schedDays input:checked');
  a.schedule = { day: d ? +d.value : todayIdx(), time: $('#schedTime').value };
  save(); closeSheets(); render();
  toast(`時間割りに登録しました（${DAYS[a.schedule.day]}曜）`);
}
function removeSchedule() {
  const a = animeById(schedId); if (!a) return;
  a.schedule = null;
  save(); closeSheets(); render();
  toast('時間割りから外しました');
}

/* ========== クール追加 ========== */
function openSeasonSheet() {
  const list = allSeasons();
  let y = state.current.year, s = SEASONS.indexOf(state.current.season) + 1;
  if (list.length) {
    const top = list[0];
    y = top.year; s = SEASONS.indexOf(top.season) + 1;
  }
  if (s > 3) { s = 0; y += 1; }
  $('#sYear').value = y;
  $('#sSeason').value = SEASONS[s];
  openSheet('seasonSheet');
}
function addSeason() {
  const y = parseInt($('#sYear').value), s = $('#sSeason').value;
  if (!y || !SEASONS.includes(s)) return;
  ensureSeason(y, s);
  state.current = { year: y, season: s };
  save(); closeSheets(); render();
}

/* ========== 配信場所管理 ========== */
function renderMediaSheet() {
  $('#mediaRows').innerHTML = state.media.length
    ? state.media.map(m => `<div class="media-row" data-mid="${m.id}">
        <input type="color" value="${m.color}" data-mfield="color" aria-label="色">
        <input type="text" value="${esc(m.name)}" data-mfield="name" aria-label="名前" autocomplete="off">
        <button type="button" class="cbtn danger-text" data-mdel>削除</button>
      </div>`).join('')
    : '<p class="hint">配信場所がありません。下から追加してください。</p>';
}
function onMediaChange(e) {
  const input = e.target.closest('[data-mfield]'); if (!input) return;
  const m = mediaOf(input.closest('.media-row').dataset.mid); if (!m) return;
  if (input.dataset.mfield === 'name') {
    const v = input.value.trim();
    if (!v) { input.value = m.name; return; }
    m.name = v;
  } else {
    m.color = input.value;
  }
  save(); render();
}
function onMediaClick(e) {
  const del = e.target.closest('[data-mdel]'); if (!del) return;
  const m = mediaOf(del.closest('.media-row').dataset.mid); if (!m) return;
  const used = state.anime.filter(a => a.mediaId === m.id).length;
  if (!confirm(`「${m.name}」を削除しますか？${used ? `\n（${used}件のアニメの配信場所が未設定になります）` : ''}`)) return;
  state.media = state.media.filter(x => x.id !== m.id);
  state.anime.forEach(a => { if (a.mediaId === m.id) { a.mediaId = ''; a.channel = ''; } });
  save(); renderMediaSheet(); render();
}
function addMedia() {
  const input = $('#newMediaName');
  const name = input.value.trim();
  if (!name) return;
  state.media.push({ id: uid(), name, color: PALETTE[state.media.length % PALETTE.length] });
  input.value = '';
  save(); renderMediaSheet(); render();
}

/* ========== 設定・バックアップ ========== */
function openSettings() {
  $('#lastExport').textContent = state.lastExport
    ? `最終書き出し: ${new Date(state.lastExport).toLocaleString('ja-JP')}`
    : 'まだ書き出していません。';
  openSheet('settingsSheet');
}
async function exportData() {
  const now = new Date();
  state.lastExport = now.toISOString();
  save();
  const json = JSON.stringify(state, null, 2);
  const name = `anime-timetable-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}.json`;
  try {
    const file = new File([json], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
      toast('書き出しました'); return;
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return;
  }
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast('書き出しました');
}
async function importData(e) {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const obj = JSON.parse(await f.text());
    if (!obj || !Array.isArray(obj.anime)) throw new Error('format');
    if (!confirm(`${obj.anime.length}件のアニメを含むデータを読み込みます。\n現在のデータは置き換えられます。よろしいですか？`)) return;
    state = normalize(obj);
    save(); closeSheets(); render();
    toast('読み込みました');
  } catch (err) {
    toast('読み込めませんでした（ファイル形式が違います）');
  }
}
function renderSeasonList() {
  $('#seasonRows').innerHTML = allSeasons().map(s => {
    const n = state.anime.filter(a => a.year === s.year && a.season === s.season).length;
    const cur = s.year === state.current.year && s.season === state.current.season;
    return `<div class="media-row" data-sk="${seasonKey(s.year, s.season)}">
      <span class="season-name">${esc(seasonLabel(s.year, s.season))}${cur ? '（表示中）' : ''}<small>${n}件</small></span>
      <button type="button" class="cbtn danger-text" data-sdel>削除</button>
    </div>`;
  }).join('');
}
function deleteSeason(year, season) {
  const n = state.anime.filter(a => a.year === year && a.season === season).length;
  if (!confirm(`${seasonLabel(year, season)}の記録（${n}件）をすべて削除します。元に戻せません。よろしいですか？`)) return;
  state.anime = state.anime.filter(a => !(a.year === year && a.season === season));
  state.seasons = state.seasons.filter(k => k !== seasonKey(year, season));
  if (state.current.year === year && state.current.season === season) {
    const rest = allSeasons().filter(s => !(s.year === year && s.season === season));
    state.current = rest[0] ? { year: rest[0].year, season: rest[0].season } : currentSeasonNow();
  }
  save(); render(); renderSeasonList();
  toast('削除しました');
}

/* ========== イベント ========== */
function bindEvents() {
  // ビュー切替
  $$('.view-tabs button').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));

  // 登録一覧の並び順
  $('#listSort').value = listSort;
  $('#listSort').addEventListener('change', e => {
    listSort = e.target.value;
    try { localStorage.setItem(SORT_KEY, listSort); } catch (err) { /* ignore */ }
    renderList();
  });

  // クール
  $('#seasonSelect').addEventListener('change', e => {
    const [y, s] = e.target.value.split('-');
    state.current = { year: +y, season: s };
    save(); render();
  });
  $('#addSeasonBtn').addEventListener('click', openSeasonSheet);
  $('#seasonAddBtn').addEventListener('click', addSeason);

  // シートの開閉
  $('#fab').addEventListener('click', openPicker);
  $('#menuBtn').addEventListener('click', openSettings);
  $('#backdrop').addEventListener('click', closeSheets);
  $$('[data-close]').forEach(b => b.addEventListener('click', closeSheets));

  // カード・スロット内の操作（話数・編集・時間割り）
  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-act]'); if (!btn) return;
    const host = btn.closest('[data-id]'); if (!host) return;
    const id = host.dataset.id, a = animeById(id); if (!a) return;
    switch (btn.dataset.act) {
      case 'inc': a.watched += 1; save(); updateCounts(id); break;
      case 'dec': if (a.watched > 0) { a.watched -= 1; save(); updateCounts(id); } break;
      case 'edit': openAnimeSheet(id); break;
      case 'schedule': openScheduleSheet(id); break;
    }
  });

  // 時間割り: タブとスワイプ
  $('#dayTabs').addEventListener('click', e => {
    const b = e.target.closest('.day-tab'); if (!b) return;
    const p = $('#dayPager');
    dayIdx = +b.dataset.day; updateDayTabs();
    p.scrollTo({ left: (dayIdx + 1) * p.clientWidth, behavior: 'smooth' });
  });
  const pager = $('#dayPager');
  let settleTimer;
  const settle = () => {
    const w = pager.clientWidth; if (!w) return;
    const i = Math.round(pager.scrollLeft / w);
    if (i <= 0) pager.scrollLeft = 7 * w;       // 先頭の複製（日）→ 本物の日
    else if (i >= 8) pager.scrollLeft = w;      // 末尾の複製（月）→ 本物の月
  };
  pager.addEventListener('scroll', () => {
    const w = pager.clientWidth; if (!w) return;
    const i = Math.round(pager.scrollLeft / w);
    const d = (i + 6) % 7;                      // 0→日, 1→月 … 7→日, 8→月
    if (d !== dayIdx) { dayIdx = d; updateDayTabs(); }
    clearTimeout(settleTimer);
    settleTimer = setTimeout(settle, 120);
  });
  window.addEventListener('resize', alignPager);

  // 登録フォーム
  $('#animeForm').addEventListener('submit', saveAnimeForm);
  $('#fDate').addEventListener('change', () => {
    const v = $('#fDate').value;
    updateWeekdayField();
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
      $('#fYear').value = +v.slice(0, 4);
      $('#fSeason').value = seasonOfMonth(+v.slice(5, 7));
    }
  });
  $('#deleteBtn').addEventListener('click', () => {
    const a = animeById(editingId); if (!a) return;
    if (!confirm(`「${a.title}」を削除しますか？`)) return;
    state.anime = state.anime.filter(x => x.id !== editingId);
    save(); closeSheets(); render(); toast('削除しました');
  });
  $('#fMedia').addEventListener('change', () => {
    updateMediaFields();
    if ($('#fMedia').value === MANUAL) $('#fMediaManual').focus();
  });
  $('#fStreamDate').addEventListener('change', updateWeekdayField);
  $('#fStars').addEventListener('click', e => {
    const b = e.target.closest('[data-star]'); if (!b) return;
    const n = +b.dataset.star;
    formRating = formRating === n ? 0 : n;
    renderStars();
  });
  $('#searchBtn').addEventListener('click', doSearch);
  $('#searchInput').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); doSearch(); } });
  $('#searchResults').addEventListener('click', e => {
    const b = e.target.closest('[data-ridx]'); if (b) applySearchResult(+b.dataset.ridx);
  });

  // 時間割り登録
  $('#schedSave').addEventListener('click', saveSchedule);
  $('#schedRemove').addEventListener('click', removeSchedule);

  // 配信場所
  $('#openMediaBtn').addEventListener('click', () => { renderMediaSheet(); openSheet('mediaSheet'); });
  $('#mediaRows').addEventListener('change', onMediaChange);
  $('#mediaRows').addEventListener('click', onMediaClick);
  $('#newMediaBtn').addEventListener('click', addMedia);
  $('#newMediaName').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addMedia(); } });

  // バックアップ等
  $('#exportBtn').addEventListener('click', exportData);
  $('#importBtn').addEventListener('click', () => $('#importFile').click());
  $('#importFile').addEventListener('change', importData);
  $('#manageSeasonBtn').addEventListener('click', () => { renderSeasonList(); openSheet('seasonListSheet'); });
  $('#seasonRows').addEventListener('click', e => {
    const b = e.target.closest('[data-sdel]'); if (!b) return;
    const [y, sn] = b.closest('[data-sk]').dataset.sk.split('-');
    deleteSeason(+y, sn);
  });
}

/* ========== 初期化 ========== */
function init() {
  // 静的パーツの生成
  const seasonOpts = SEASONS.map(s => `<option value="${s}">${s}</option>`).join('');
  $('#fSeason').innerHTML = seasonOpts;
  $('#sSeason').innerHTML = seasonOpts;
  $('#fStatusSeg').innerHTML = STATUSES.map((s, i) =>
    `<label><input type="radio" name="fStatus" value="${s}"${i === 0 ? ' checked' : ''}><span>${s} ${STATUS_LABEL[s]}</span></label>`).join('');
  $('#fStars').innerHTML = [1, 2, 3, 4, 5].map(n => `<button type="button" data-star="${n}" aria-label="星${n}">★</button>`).join('');
  $('#schedDays').innerHTML = DAYS.map((d, i) =>
    `<label><input type="radio" name="schedDay" value="${i}"><span>${d}</span></label>`).join('');

  bindEvents();
  bindPicker();
  bindCovers();
  render();

  setView('timetable'); // 起動時は常に時間割りを表示

  // ブラウザによるデータ自動削除を起きにくくする（対応ブラウザのみ）
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // PWA
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
init();
})();
