/**
 * 2027 NFL DRAFT WAR ROOM — Multi-Position Prospect Comparison & Showcase
 * Single-file React component · Tailwind CSS · lucide-react
 *
 * DATA (all real, all free — see WARROOM_DATA at the bottom of this file)
 * - 2026 stats: ESPN college box scores via SportsDataverse (CC BY 4.0), regular season through Nov 29, 2026.
 *   Players are matched by ESPN athlete ID, never by name alone.
 * - Measurables: ESPN listed height/weight. Arm/hand/40 arrive after the combine (import them then).
 * - Ranks: NFL Draft Buzz composite top 100 with each outlet's rank (ESPN, CBS, PFF, PFN, SI), Dec 5, 2026.
 *   Paste any other analyst's board (Brugler, PlayerProfiler…) and it is stored as its own rank source.
 * - Historical comps: 2017–2026 Round 1–2 picks (nflverse draft data) with their final college season
 *   (same ESPN box-score source) and combine results (nflverse).
 * - Every bar / hexagon point = a real stat normalized against the cohort. No subjective grades.
 */
import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  Search, Crown, Database, X, Upload, Plus, Download, Camera, Users, LayoutGrid,
  Trash2, Check, Wifi, Pencil, Monitor, Smartphone, Palette, RefreshCw, Swords,
  ChevronDown, ChevronUp, FileJson, Link2, Info, Hexagon, BarChart3, ListOrdered,
  Copy, Save, GripVertical, FolderDown, History, Sparkles, Zap, ExternalLink, Send,
} from 'lucide-react';

/* ───────────────────────── 1. POSITION SCHEMAS ───────────────────────── */

const STAT_DEFS = {
  passYds: { l: 'Pass Yds' },
  passTD: { l: 'Pass TD' },
  int: { l: 'INT Thrown', short: 'INT', lower: true },
  cmpPct: { l: 'Comp %', dec: 1, suf: '%' },
  ypa: { l: 'Yds / Att', short: 'YPA', dec: 1 },
  rushYds: { l: 'Rush Yds' },
  rushTD: { l: 'Rush TD' },
  ypc: { l: 'Yds / Carry', short: 'YPC', dec: 1 },
  rec: { l: 'Receptions', short: 'Rec' },
  recYds: { l: 'Rec Yds' },
  ypr: { l: 'Yds / Rec', short: 'YPR', dec: 1 },
  recTD: { l: 'Rec TD' },
  fum: { l: 'Fumbles', lower: true },
  starts: { l: 'Starts' },
  snaps: { l: 'Pass-Pro Snaps', short: 'PP Snaps' },
  sacksAllowed: { l: 'Sacks Allowed', short: 'Sk Alw', lower: true },
  pressAllowed: { l: 'Pressures Allowed', short: 'Prs Alw', lower: true },
  penalties: { l: 'Penalties', short: 'Pen', lower: true },
  sacks: { l: 'Sacks', dec: 1 },
  tfl: { l: 'TFL', dec: 1 },
  pressures: { l: 'QB Hurries', short: 'Hurries' },
  tackles: { l: 'Tackles', short: 'Tkl' },
  ff: { l: 'Forced Fum', short: 'FF' },
  defInt: { l: 'Interceptions', short: 'INT' },
  pbu: { l: 'Passes Defended', short: 'PD' },
  games: { l: 'Games (box score)', short: 'G' },
  cmpAllowed: { l: 'Comp % Allowed', short: 'Cmp% Alw', dec: 1, suf: '%', lower: true },
  // measurables (real numbers, used to round out 6-axis hexagons)
  htM: { l: 'Height', short: 'Ht', meas: 'ht' },
  wtM: { l: 'Weight', short: 'Wt', meas: 'wt' },
  armM: { l: 'Arm Length', short: 'Arm', meas: 'arm' },
  // outlet ranks (lower is better) — used for O-line hexagons, which have no free box-score stats
  rkESPN: { l: 'ESPN Rank', short: 'ESPN', rank: 'ESPN', lower: true },
  rkCBS: { l: 'CBS Rank', short: 'CBS', rank: 'CBS', lower: true },
  rkPFF: { l: 'PFF Rank', short: 'PFF', rank: 'PFF', lower: true },
  rkPFN: { l: 'PFN Rank', short: 'PFN', rank: 'PFN', lower: true },
  // team-context "style" stats (built from ESPN box scores + team totals)
  ydShare: { l: 'Share of Team Rec Yds', short: 'Yd Share', dec: 1, suf: '%' },
  tdShare: { l: 'Share of Team Rec TDs', short: 'TD Share', dec: 1, suf: '%' },
  dom: { l: 'Dominator (yd + TD share)', short: 'Dominator', dec: 1, suf: '%' },
  yptpa: { l: 'Yds per Team Pass Att', short: 'YPTPA', dec: 2 },
  rel50: { l: 'Games with 50+ Rec Yds', short: '50+ Yd Gms', dec: 0, suf: '%' },
  rushShare: { l: 'Share of Team Rush Yds', short: 'Rush Share', dec: 1, suf: '%' },
  // derived
  tdInt: {
    l: 'TD : INT', derived: (s) => (s.passTD == null || s.int == null ? NaN : s.passTD / Math.max(1, s.int)),
    show: (s) => (s.passTD == null || s.int == null ? '—' : `${s.passTD}:${s.int}`),
  },
  scrim: {
    l: 'Scrimmage Yds', short: 'Scrim',
    derived: (s) => (s.rushYds == null && s.recYds == null ? NaN : (+s.rushYds || 0) + (+s.recYds || 0)),
  },
  intRate: { l: 'INT Rate', short: 'INT %', dec: 1, suf: '%', lower: true, derived: (s) => (s.att > 0 && s.int != null ? (100 * s.int) / s.att : NaN) },
  tdRate: { l: 'TD Rate', short: 'TD %', dec: 1, suf: '%', derived: (s) => (s.att > 0 && s.passTD != null ? (100 * s.passTD) / s.att : NaN) },
  fumTouch: { l: 'Fumbles Lost per 100 Touches', short: 'Fum/100', dec: 1, lower: true, derived: (s) => ((s.car || 0) + (s.rec || 0) > 0 ? (100 * (s.fum || 0)) / ((s.car || 0) + (s.rec || 0)) : NaN) },
  tdPG: { l: 'Total TDs / Game', short: 'TD/G', dec: 2, derived: (s) => (s.games > 0 ? ((s.rushTD || 0) + (s.recTD || 0)) / s.games : NaN) },
  splashPG: { l: 'TFL + INT / Game', short: 'Splash/G', dec: 2, derived: (s) => (s.games > 0 ? ((s.tfl || 0) + (s.defInt || 0)) / s.games : NaN) },
  scrim_pg: { l: 'Scrimmage Yds / G', short: 'Scrim/G', dec: 1, derived: (s) => (s.games > 0 && (s.rushYds != null || s.recYds != null) ? ((+s.rushYds || 0) + (+s.recYds || 0)) / s.games : NaN) },
};
// Per-game versions of every counting stat: key + '_pg' (e.g. sacks_pg)
const COUNT_KEYS = ['passYds', 'passTD', 'int', 'rushYds', 'rushTD', 'car', 'rec', 'recYds', 'recTD', 'fum', 'sacks', 'tfl', 'pressures', 'tackles', 'pbu', 'defInt'];
STAT_DEFS.car = { l: 'Carries', short: 'Car' };
for (const k of COUNT_KEYS) {
  const d = STAT_DEFS[k];
  STAT_DEFS[`${k}_pg`] = { l: `${d.l} / Game`, short: `${d.short || d.l}/G`, dec: k === 'passYds' || k === 'recYds' || k === 'rushYds' ? 1 : 2, lower: d.lower, derived: (s) => (s.games > 0 && s[k] != null ? s[k] / s.games : NaN) };
}
/** Totals ↔ per-game: swap a counting stat for its per-game twin. */
const rk = (key, rate) => (rate === 'pg' ? (key === 'scrim' ? 'scrim_pg' : STAT_DEFS[`${key}_pg`] ? `${key}_pg` : key) : key);

const REC_STATS = ['rec', 'recYds', 'ypr', 'recTD'];

/* Style hexagons: each axis = a style NAME on top of ONE real stat (shown under it). Rates/shares, not totals,
   so missed games don't punish a player. O-line has no free production stats → measurables + outlet ranks. */
const STYLE = {
  QB: [['ypa', 'Efficiency'], ['cmpPct', 'Accuracy'], ['intRate', 'Ball Security'], ['tdRate', 'Scoring'], ['rushYds_pg', 'Dual-Threat'], ['passYds_pg', 'Volume']],
  RB: [['car_pg', 'Workload'], ['ypc', 'Explosiveness'], ['rec_pg', 'Receiving'], ['tdPG', 'Scoring'], ['fumTouch', 'Ball Security'], ['rushShare', 'Bell-Cow']],
  WR: [['ydShare', 'Alpha'], ['yptpa', 'Efficiency'], ['ypr', 'Big Play'], ['tdShare', 'Finisher'], ['rel50', 'Reliability'], ['rec_pg', 'Volume']],
  TE: [['ydShare', 'Alpha'], ['yptpa', 'Efficiency'], ['ypr', 'Big Play'], ['tdShare', 'Finisher'], ['rel50', 'Reliability'], ['rec_pg', 'Volume']],
  OT: [['htM', 'Height'], ['wtM', 'Mass'], ['rkESPN', 'ESPN Board'], ['rkCBS', 'CBS Board'], ['rkPFF', 'PFF Board'], ['rkPFN', 'PFN Board']],
  IOL: [['htM', 'Height'], ['wtM', 'Mass'], ['rkESPN', 'ESPN Board'], ['rkCBS', 'CBS Board'], ['rkPFF', 'PFF Board'], ['rkPFN', 'PFN Board']],
  EDGE: [['sacks_pg', 'Finisher'], ['tfl_pg', 'Backfield'], ['pressures_pg', 'Pressure*'], ['tackles_pg', 'Tackle Volume'], ['pbu_pg', 'Deflections'], ['wtM', 'Frame']],
  DL: [['sacks_pg', 'Finisher'], ['tfl_pg', 'Backfield'], ['pressures_pg', 'Pressure*'], ['tackles_pg', 'Tackle Volume'], ['pbu_pg', 'Deflections'], ['wtM', 'Frame']],
  LB: [['tackles_pg', 'Tackle Volume'], ['tfl_pg', 'Backfield'], ['sacks_pg', 'Blitz Finisher'], ['pbu_pg', 'Coverage Plays'], ['defInt_pg', 'Ball Hawk'], ['wtM', 'Frame']],
  CB: [['defInt_pg', 'Ball Hawk'], ['pbu_pg', 'Disruption'], ['tackles_pg', 'Involvement'], ['splashPG', 'Splash Plays'], ['wtM', 'Frame'], ['htM', 'Height']],
  S: [['defInt_pg', 'Ball Hawk'], ['pbu_pg', 'Disruption'], ['tackles_pg', 'Involvement'], ['splashPG', 'Splash Plays'], ['wtM', 'Frame'], ['htM', 'Height']],
};
const STYLE_NOTE = { EDGE: '*ESPN logs QB hurries unevenly', DL: '*ESPN logs QB hurries unevenly' };

// kpis = hero stat cards · bars = table columns & input fields · radar = style hexagon axes
const SCHEMAS = {
  QB: { name: 'Quarterback', kpis: ['passYds', 'tdInt', 'ypa', 'cmpPct'], bars: ['passYds', 'passTD', 'int', 'cmpPct', 'ypa', 'rushYds'] },
  RB: { name: 'Running Back', kpis: ['rushYds', 'ypc', 'rushTD', 'scrim'], bars: ['rushYds', 'ypc', 'rushTD', 'rec', 'recYds', 'fum'] },
  WR: { name: 'Wide Receiver', kpis: REC_STATS, bars: ['rec', 'recYds', 'ypr', 'recTD', 'ydShare', 'yptpa'] },
  TE: { name: 'Tight End', kpis: REC_STATS, bars: ['rec', 'recYds', 'ypr', 'recTD', 'ydShare', 'yptpa'] },
  OT: { name: 'Offensive Tackle', kpis: ['htM', 'wtM'], bars: ['rkESPN', 'rkCBS', 'rkPFF', 'rkPFN'] },
  IOL: { name: 'Interior O-Line', kpis: ['htM', 'wtM'], bars: ['rkESPN', 'rkCBS', 'rkPFF', 'rkPFN'] },
  EDGE: { name: 'Edge Rusher', kpis: ['sacks', 'tfl', 'tackles', 'pressures'], bars: ['sacks', 'tfl', 'pressures', 'tackles', 'pbu'] },
  DL: { name: 'Defensive Line', kpis: ['sacks', 'tfl', 'tackles', 'pressures'], bars: ['sacks', 'tfl', 'pressures', 'tackles', 'pbu'] },
  LB: { name: 'Linebacker', kpis: ['tackles', 'tfl', 'sacks', 'pbu'], bars: ['tackles', 'tfl', 'sacks', 'pbu', 'defInt'] },
  CB: { name: 'Cornerback', kpis: ['defInt', 'pbu', 'tackles', 'htM'], bars: ['defInt', 'pbu', 'tackles', 'tfl'] },
  S: { name: 'Safety', kpis: ['tackles', 'defInt', 'pbu', 'tfl'], bars: ['tackles', 'defInt', 'pbu', 'tfl'] },
};
for (const pos of Object.keys(SCHEMAS)) { SCHEMAS[pos].radar = STYLE[pos].map(([k]) => k); SCHEMAS[pos].styles = STYLE[pos].map(([, n]) => n); }

/* Archetypes: transparent rules on cohort percentiles (pc = percentile 0–100 within the 2027 class at the position).
   First matching rule wins. Production styles only — box scores can't see alignment or route trees. */
const ARCHETYPES = {
  WR: [
    ['Alpha X', 'Top 20% share of team receiving yards and 6\'2"+', (pc, p) => pc('ydShare') >= 80 && (p.ht || 0) >= 74],
    ['Alpha Playmaker', 'Top 20% share of team receiving yards', (pc) => pc('ydShare') >= 80],
    ['Vertical Threat', 'Top 20% yards per catch', (pc) => pc('ypr') >= 80],
    ['Red-Zone Finisher', 'Top 20% share of team receiving TDs', (pc) => pc('tdShare') >= 80],
    ['Volume Possession', 'Top 25% catches per game, below-median yards per catch', (pc) => pc('rec_pg') >= 75 && pc('ypr') < 50],
    ['Steady Producer', 'Top 25% in games with 50+ yards', (pc) => pc('rel50') >= 75],
    ['Balanced Receiver', 'No single style in the top 20–25% of the class', () => true],
  ],
  TE: [
    ['Featured Target', 'Top 25% share of team receiving yards', (pc) => pc('ydShare') >= 75],
    ['Seam Stretcher', 'Top 25% yards per catch', (pc) => pc('ypr') >= 75],
    ['Red-Zone Finisher', 'Top 25% share of team receiving TDs', (pc) => pc('tdShare') >= 75],
    ['Developing Receiver', 'No receiving style in the top 25% of the class', () => true],
  ],
  QB: [
    ['Gunslinger', 'Top 25% yards per attempt, bottom 40% INT avoidance', (pc) => pc('ypa') >= 75 && pc('intRate') < 40],
    ['Efficient Point Guard', 'Top 30% yards per attempt and INT avoidance', (pc) => pc('ypa') >= 70 && pc('intRate') >= 70],
    ['Dual-Threat', 'Top 20% rushing yards per game', (pc) => pc('rushYds_pg') >= 80],
    ['Volume Passer', 'Top 20% passing yards per game', (pc) => pc('passYds_pg') >= 80],
    ['Accurate Distributor', 'Top 20% completion %', (pc) => pc('cmpPct') >= 80],
    ['Balanced Passer', 'No style in the top 20–30% of the class', () => true],
  ],
  RB: [
    ['Bell-Cow', 'Top 20% share of team rushing yards and top 30% carries per game', (pc) => pc('rushShare') >= 80 && pc('car_pg') >= 70],
    ['Home-Run Hitter', 'Top 20% yards per carry', (pc) => pc('ypc') >= 80],
    ['Receiving Back', 'Top 20% catches per game', (pc) => pc('rec_pg') >= 80],
    ['Goal-Line Finisher', 'Top 20% total TDs per game', (pc) => pc('tdPG') >= 80],
    ['Balanced Back', 'No single style in the top 20% of the class', () => true],
  ],
  EDGE: [
    ['Sack Artist', 'Top 20% sacks per game', (pc) => pc('sacks_pg') >= 80],
    ['Backfield Disruptor', 'Top 20% TFL per game', (pc) => pc('tfl_pg') >= 80],
    ['High-Motor Tackler', 'Top 20% tackles per game', (pc) => pc('tackles_pg') >= 80],
    ['Balanced Rusher', 'No single style in the top 20% of the class', () => true],
  ],
  DL: [
    ['Interior Rusher', 'Top 20% sacks per game', (pc) => pc('sacks_pg') >= 80],
    ['Backfield Disruptor', 'Top 20% TFL per game', (pc) => pc('tfl_pg') >= 80],
    ['Run-Stopping Anchor', 'Top 20% tackles per game', (pc) => pc('tackles_pg') >= 80],
    ['Balanced Lineman', 'No single style in the top 20% of the class', () => true],
  ],
  LB: [
    ['Tackling Machine', 'Top 20% tackles per game', (pc) => pc('tackles_pg') >= 80],
    ['Blitzer', 'Top 20% sacks per game', (pc) => pc('sacks_pg') >= 80],
    ['Coverage Linebacker', 'Top 20% passes defended per game', (pc) => pc('pbu_pg') >= 80],
    ['Backfield Hunter', 'Top 20% TFL per game', (pc) => pc('tfl_pg') >= 80],
    ['Box Linebacker', 'No style in the top 20% of the class', () => true],
  ],
  CB: [
    ['Ball Hawk', 'Top 15% interceptions per game', (pc) => pc('defInt_pg') >= 85],
    ['Disruptor', 'Top 20% passes defended per game', (pc) => pc('pbu_pg') >= 80],
    ['Active Tackler', 'Top 20% tackles per game (can also mean he was targeted often)', (pc) => pc('tackles_pg') >= 80],
    ['Coverage Corner', 'No style in the top 15–20% of the class', () => true],
  ],
  S: [
    ['Ball Hawk', 'Top 15% interceptions per game', (pc) => pc('defInt_pg') >= 85],
    ['Box Enforcer', 'Top 20% tackles and top 40% TFL per game', (pc) => pc('tackles_pg') >= 80 && pc('tfl_pg') >= 60],
    ['Coverage Safety', 'Top 20% passes defended per game', (pc) => pc('pbu_pg') >= 80],
    ['Splash Playmaker', 'Top 20% TFL + INT per game', (pc) => pc('splashPG') >= 80],
    ['Versatile Safety', 'No style in the top 15–20% of the class', () => true],
  ],
  OT: [['Mauler Frame', 'Top 20% weight among OTs', (pc) => pc('wtM') >= 80], ['Long Frame', 'Top 20% height among OTs', (pc) => pc('htM') >= 80]],
  IOL: [['Mauler Frame', 'Top 20% weight among IOL', (pc) => pc('wtM') >= 80]],
};
function archetype(cohorts, p) {
  if (!p || p.hist) return null;
  const pc = (k) => percentile(cohorts, p, k) ?? -1;
  for (const [name, rule, test] of ARCHETYPES[p.pos] || []) if (test(pc, p)) return { name, rule };
  return null;
}
/** First college season at/above the dominator threshold (WR/TE). Year 1 = first season he appears in a box score. */
function breakout(p, thr = 20) {
  if (!['WR', 'TE'].includes(p?.pos) || !p.career?.length) return null;
  const c = [...p.career].sort((a, b) => a.s - b.s);
  if (p.hist && c[0].s <= 2016) return { unknown: true }; // careers before 2016 aren't in the data
  const i = c.findIndex((x) => (x.dom ?? -1) >= thr);
  if (i < 0) return { none: true, best: Math.max(...c.map((x) => x.dom ?? 0)) };
  const res = { yr: i + 1, s: c[i].s, dom: c[i].dom };
  if (p.hist && p.age) res.age = Math.round((p.age - (p.year - c[i].s) - 0.6) * 10) / 10; // ≈ age at season start (from draft age)
  return res;
}
const POS_LIST = Object.keys(SCHEMAS);
// Positional value order (approx. NFL top-contract APY by position, high → low)
const POS_VALUE_ORDER = ['QB', 'EDGE', 'OT', 'WR', 'CB', 'DL', 'S', 'TE', 'IOL', 'LB', 'RB'];
const POS_ALIASES = { DE: 'EDGE', OLB: 'EDGE', ED: 'EDGE', DT: 'DL', NT: 'DL', IDL: 'DL', T: 'OT', LT: 'OT', RT: 'OT', G: 'IOL', OG: 'IOL', C: 'IOL', OL: 'IOL', ILB: 'LB', MLB: 'LB', FS: 'S', SS: 'S', SAF: 'S', DB: 'CB', HB: 'RB', FB: 'RB' };
const PEER_COLORS = ['#60A5FA', '#C084FC', '#34D399'];

/* ───────────────────────── 2. REAL DATABASE ─────────────────────────
   WARROOM_DATA (bottom of file) is generated by scripts/build_data.py from free public data. */
const DATA_VERSION = 'v3-2026-12-05';
const starterDb = () => WARROOM_DATA.current.map((r, i) => normalizeProspect({ ...r, src: 'espn' }, i));
const HIST_DB = () => (HIST_CACHE.v ||= WARROOM_DATA.historical.map((r) => ({ ...r, rank: 900, hist: true, src: 'espn', color: '#94A3B8', conf: `${r.year} Draft`, cls: `Rd ${r.round}` })));
const HIST_CACHE = {};
const fmtThrough = (d) => { try { return new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); } catch { return d; } };
const dataCredit = () => `Stats: ESPN box scores via SportsDataverse (CC BY 4.0) · 2026 season thru ${fmtThrough(WARROOM_DATA?.statsThrough || '2026-11-29')} · Ranks: NFL Draft Buzz composite (Dec 5)`;
const LOG_KEYS = () => WARROOM_DATA.logKeys || {};

/* ───────────────────────── 3. HELPERS ───────────────────────── */

function slug(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
function normName(s) { return slug(s).replace(/-(jr|sr|ii|iii|iv|v)$/, ''); }
const lsGet = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } };

function fmtHt(inches) {
  if (!inches || !isFinite(inches)) return '—';
  const ft = Math.floor(inches / 12); const inch = Math.round((inches % 12) * 10) / 10;
  return `${ft}'${inch}"`;
}
function parseHt(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return v < 10 ? Math.round(v * 12) : v;
  const s = String(v).trim();
  const m = s.match(/^(\d)\s*['\-\s]\s*(\d{1,2}(?:\.\d+)?)/);
  if (m) return +m[1] * 12 + +m[2];
  if (/^\d{4}$/.test(s)) return +s[0] * 12 + +s.slice(1, 3) + (+s[3]) / 8; // scout format 6025
  const n = parseFloat(s); return isNaN(n) ? null : (n < 10 ? Math.round(n * 12) : n);
}
function fmtFrac(x) {
  if (!x || !isFinite(x)) return '—';
  const whole = Math.floor(x); const r = Math.round((x - whole) * 8);
  const fr = { 0: '', 1: ' 1/8', 2: ' 1/4', 3: ' 3/8', 4: ' 1/2', 5: ' 5/8', 6: ' 3/4', 7: ' 7/8', 8: '' }[r];
  return `${r === 8 ? whole + 1 : whole}${fr}"`;
}
const ordinal = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const lastName = (n) => { const parts = String(n).split(' ').filter((x) => !/^(jr\.?|sr\.?|ii|iii|iv|v)$/i.test(x)); return parts[parts.length - 1] || n; };

function statVal(p, key) {
  const d = STAT_DEFS[key]; const s = p?.stats || {};
  if (!d) return NaN;
  if (d.meas) { const m = p?.[d.meas]; return m == null || m === '' ? NaN : Number(m); }
  if (d.rank) { const r = p?.ranks?.[d.rank]; return r == null ? NaN : Number(r); }
  if (d.derived) return d.derived(s);
  const v = s[key]; return v == null || v === '' ? NaN : Number(v);
}
function fmtVal(p, key) {
  const d = STAT_DEFS[key]; if (!d) return '—';
  if (d.show) return d.show(p?.stats || {});
  const v = statVal(p, key); if (!isFinite(v)) return '—';
  if (key === 'htM') return fmtHt(v);
  if (key === 'armM') return fmtFrac(v);
  if (d.rank) return `#${v}`;
  const out = d.dec != null && !Number.isInteger(v) ? v.toFixed(d.dec) : v.toLocaleString();
  return out + (d.suf || '');
}
const statLabel = (k, short) => (short ? STAT_DEFS[k]?.short || STAT_DEFS[k]?.l : STAT_DEFS[k]?.l) || k;
const inputKeysFor = (pos) => [...new Set([...(SCHEMAS[pos]?.bars || []), ...(SCHEMAS[pos]?.radar || [])])].filter((k) => { const d = STAT_DEFS[k]; return d && !d.derived && !d.meas && !d.rank; });

function buildCohorts(db) {
  const out = {};
  for (const pos of POS_LIST) {
    const group = db.filter((p) => p.pos === pos);
    const base = [...SCHEMAS[pos].bars, ...SCHEMAS[pos].kpis, ...SCHEMAS[pos].radar];
    const keys = [...new Set([...base, ...base.map((k) => rk(k, 'pg')), 'ydShare', 'tdShare', 'dom'])];
    out[pos] = { n: group.length, stats: {} };
    for (const k of keys) {
      const vals = group.map((p) => statVal(p, k)).filter((v) => isFinite(v));
      out[pos].stats[k] = { vals, min: vals.length ? Math.min(...vals) : 0, max: vals.length ? Math.max(...vals) : 0 };
    }
  }
  return out;
}
/** Normalize a real stat against its position cohort → 0..1 (cohort best = 1). */
function normStat(cohorts, p, key) {
  const v = statVal(p, key); const c = cohorts[p.pos]?.stats[key];
  if (!isFinite(v) || !c || !c.vals.length) return 0;
  if (STAT_DEFS[key]?.lower) {
    if (c.max === c.min) return 1;
    return 0.12 + 0.88 * ((c.max - v) / (c.max - c.min));
  }
  return c.max > 0 ? Math.max(0, v / c.max) : 0;
}
function percentile(cohorts, p, key) {
  const v = statVal(p, key); const c = cohorts[p.pos]?.stats[key];
  if (!isFinite(v) || !c || !c.vals.length) return null;
  const lower = STAT_DEFS[key]?.lower;
  const beaten = c.vals.filter((x) => (lower ? x >= v : x <= v)).length;
  return Math.round((100 * beaten) / c.vals.length);
}

const rankTxt = (p) => (p?.rank && p.rank < 900 ? `#${p.rank}` : '—');
const yy = (n) => `'${String(n).slice(-2)}`;
/** Closest historical Rd 1–2 picks by final-season production (same position), real stats only. */
function nearestHist(hero, hist, cohorts, k = 5) {
  if (!hero || hero.hist) return [];
  const keys = (SCHEMAS[hero.pos]?.radar || []).filter((x) => !STAT_DEFS[x]?.rank);
  const need = ['OT', 'IOL'].includes(hero.pos) ? 2 : 3;
  const out = [];
  for (const h of hist) {
    if (h.pos !== hero.pos) continue;
    let sum = 0, n = 0;
    for (const key of keys) {
      const a = statVal(hero, key), b = statVal(h, key); const c = cohorts[hero.pos]?.stats[key];
      if (!isFinite(a) || !isFinite(b) || !c) continue;
      const scale = Math.max(Math.abs(c.max - c.min), Math.abs(c.max), 1e-6);
      sum += ((a - b) / scale) ** 2; n++;
    }
    if (n >= need) out.push({ p: h, d: Math.sqrt(sum / n) });
  }
  return out.sort((a, b) => a.d - b.d).slice(0, k);
}

/** Summarize what happened to a set of historical picks in the NFL (nflverse draft data). */
function compOutcome(list) {
  if (!list?.length) return null;
  const judged = list.filter((h) => h.year <= 2023);
  return {
    n: list.length, avgPick: Math.round(list.reduce((a, h) => a + h.pick, 0) / list.length),
    starters: list.filter((h) => (h.nfl?.st || 0) >= 2).length, pb: list.reduce((a, h) => a + (h.nfl?.pb || 0), 0),
    recent: list.length - judged.length,
  };
}

/** The prospect's strongest KPI by percentile within their own position cohort. */
function bestKpi(cohorts, p) {
  let top = null;
  for (const k of SCHEMAS[p.pos]?.kpis || []) { const pc = percentile(cohorts, p, k); if (pc != null && (!top || pc > top.pc)) top = { k, pc }; }
  return top;
}
function download(name, text, type = 'application/json') {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const csvCell = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

function normalizeProspect(raw, i = 0) {
  if (!raw || !raw.name) return null;
  const BASE = ['career', 'log', 'nfl', 'age', 'ranks', 'meas', 'hist', 'round', 'pick', 'team', 'season', 'id', 'name', 'pos', 'position', 'school', 'team', 'conf', 'conference', 'year', 'class_year', 'rank', 'ht', 'height', 'wt', 'weight', 'cls', 'class', 'throws', 'hand', 'arm', 'color', 'tags', 'stats', 'src', 'espnId', 'espn_id'];
  let pos = String(raw.pos || raw.position || '').toUpperCase().trim();
  pos = POS_ALIASES[pos] || pos; if (!SCHEMAS[pos]) pos = 'WR';
  const stats = { ...(raw.stats || {}) };
  for (const [k, v] of Object.entries(raw)) if (!BASE.includes(k) && v !== '' && v != null && !isNaN(Number(v))) stats[k] = Number(v);
  for (const k of Object.keys(stats)) { const n = Number(stats[k]); if (isNaN(n)) delete stats[k]; else stats[k] = n; }
  let tags = raw.tags; if (typeof tags === 'string') tags = tags.split(/[|;]/).map((t) => t.trim()).filter(Boolean);
  return {
    id: raw.id || slug(raw.name), name: String(raw.name).trim(), pos,
    school: raw.school || raw.team || '—', conf: raw.conf || raw.conference || '—',
    year: Number(raw.year || raw.class_year) || 2027, rank: Number(raw.rank) || 900 + i,
    ht: parseHt(raw.ht ?? raw.height), wt: Number(raw.wt ?? raw.weight) || null, cls: raw.cls || raw.class || '—',
    throws: raw.throws ? String(raw.throws).toUpperCase()[0] : undefined,
    hand: raw.hand ? Number(raw.hand) : undefined, arm: raw.arm ? Number(raw.arm) : undefined,
    color: raw.color || '#F5B82E', tags: (tags || []).slice(0, 3), stats, src: raw.src || 'import',
    espnId: raw.espnId || raw.espn_id || (String(raw.id || '').startsWith('espn-') ? String(raw.id).slice(5) : undefined),
    ranks: raw.ranks && typeof raw.ranks === 'object' ? { ...raw.ranks } : undefined,
    career: Array.isArray(raw.career) ? raw.career : undefined,
    log: Array.isArray(raw.log) ? raw.log : undefined,
  };
}
function parseCSV(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  const clean = rows.filter((r) => r.some((x) => x.trim() !== ''));
  if (clean.length < 2) return [];
  const head = clean[0].map((h) => h.trim());
  return clean.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
}
function parseImport(text) {
  const t = text.trim(); if (!t) return [];
  if (t.startsWith('[') || t.startsWith('{')) {
    const j = JSON.parse(t); const arr = Array.isArray(j) ? j : j.prospects || j.players || j.data || [j];
    return arr.map(normalizeProspect).filter(Boolean);
  }
  return parseCSV(t).map(normalizeProspect).filter(Boolean);
}
function mergeInto(db, incoming) {
  const map = new Map(db.map((p) => [p.id, p]));
  for (const p of incoming) {
    const prev = map.get(p.id);
    map.set(p.id, prev ? { ...prev, ...p, stats: { ...prev.stats, ...p.stats }, tags: p.tags?.length ? p.tags : prev.tags } : p);
  }
  return [...map.values()];
}

/* PNG export: loads html-to-image from jsDelivr on demand (no install needed) */
function loadHtmlToImage() {
  if (typeof window !== 'undefined' && window.htmlToImage) return Promise.resolve(window.htmlToImage);
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/html-to-image@1.11.11/dist/html-to-image.js';
    s.onload = () => (window.htmlToImage ? res(window.htmlToImage) : rej(new Error('html-to-image failed to load')));
    s.onerror = () => rej(new Error('Could not load html-to-image'));
    document.head.appendChild(s);
  });
}

/* ESPN public stats feed (no key) → schema mapping. Category decides INT thrown vs INT made. */
const ESPN_MAP = {
  passingYards: 'passYds', passingTouchdowns: 'passTD', completionPct: 'cmpPct', yardsPerPassAttempt: 'ypa',
  rushingYards: 'rushYds', rushingTouchdowns: 'rushTD', yardsPerRushAttempt: 'ypc',
  receptions: 'rec', receivingYards: 'recYds', yardsPerReception: 'ypr', receivingTouchdowns: 'recTD',
  totalTackles: 'tackles', sacks: 'sacks', tacklesForLoss: 'tfl', passesDefended: 'pbu', fumblesForced: 'ff', fumblesLost: 'fum',
};
const ESPN_BASE = 'https://site.web.api.espn.com/apis/common/v3';
const numOf = (v) => { const n = Number(String(v ?? '').replace(/,/g, '')); return isFinite(n) ? n : NaN; };
function parseEspnStats(json, year) {
  const out = {};
  for (const cat of json?.categories || []) {
    const names = cat.names || [];
    const rows = cat.statistics || [];
    const row = rows.find((r) => String(r.season?.year) === String(year)) || null;
    if (!row) continue;
    names.forEach((n, i) => {
      let key = ESPN_MAP[n];
      if (n === 'interceptions') key = /pass/i.test(cat.name || '') ? 'int' : 'defInt';
      const v = numOf(row.stats?.[i]);
      if (key && isFinite(v)) out[key] = v;
    });
  }
  return out;
}
/** "1. Jeremiah Smith, WR, Ohio State" / "1 Jeremiah Smith WR Ohio State" / "Jeremiah Smith" (rank = line #) */
function parseRankList(text) {
  const out = [];
  text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).forEach((line, idx) => {
    const m = line.match(/^#?\s*(\d{1,3})\s*[.):\-]?\s+(.*)$/);
    const rank = m ? +m[1] : idx + 1;
    const parts = (m ? m[2] : line).split(/\s*[,|\t]\s*|\s+[-–—]\s+/).map((x) => x.trim()).filter(Boolean);
    let name = parts[0] || '', pos, school;
    for (const part of parts.slice(1)) {
      const up = part.toUpperCase(); const ps = POS_ALIASES[up] || up;
      if (!pos && SCHEMAS[ps]) pos = ps; else if (!school) school = part;
    }
    if (!pos) { // "Jeremiah Smith WR Ohio State" with no commas
      const words = name.split(/\s+/);
      const i = words.findIndex((w, j) => j >= 2 && SCHEMAS[POS_ALIASES[w.toUpperCase()] || w.toUpperCase()]);
      if (i > 0) { pos = POS_ALIASES[words[i].toUpperCase()] || words[i].toUpperCase(); school = school || words.slice(i + 1).join(' ') || undefined; name = words.slice(0, i).join(' '); }
    }
    if (name) out.push({ rank, name, pos, school });
  });
  return out;
}

/* CollegeFootballData → schema mapping */
const CFBD_MAP = {
  passing: { YDS: 'passYds', TD: 'passTD', INT: 'int', PCT: 'cmpPct', YPA: 'ypa' },
  rushing: { YDS: 'rushYds', TD: 'rushTD', YPC: 'ypc' },
  receiving: { REC: 'rec', YDS: 'recYds', TD: 'recTD', YPR: 'ypr' },
  defensive: { TOT: 'tackles', TFL: 'tfl', SACKS: 'sacks', PD: 'pbu', 'QB HUR': 'pressures' },
  interceptions: { INT: 'defInt' },
  fumbles: { LOST: 'fum' },
};

/* ───────────────────────── 4. THEMES ───────────────────────── */
function themeVars(theme, heroColor) {
  if (theme === 'light') return { '--bg': '#EEF1F6', '--surface': '#FFFFFF', '--surface2': '#F5F7FA', '--text': '#0B0F17', '--muted': '#5B6576', '--line': 'rgba(11,15,23,0.10)', '--accent': '#B8860B', '--accentText': '#FFFFFF', '--track': 'rgba(11,15,23,0.07)' };
  const accent = theme === 'team' ? heroColor || '#F5B82E' : '#F5B82E';
  return { '--bg': '#0B0F17', '--surface': '#131A26', '--surface2': '#0F1520', '--text': '#EEF2F8', '--muted': '#8A96A8', '--line': 'rgba(255,255,255,0.08)', '--accent': accent, '--accentText': '#0B0F17', '--track': 'rgba(255,255,255,0.06)' };
}

/* ───────────────────────── 5. UI ATOMS ───────────────────────── */
const Btn = ({ children, onClick, active, gold, className = '', title, disabled }) => (
  <button
    title={title} onClick={onClick} disabled={disabled}
    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold uppercase tracking-wider transition disabled:opacity-40 ${className}`}
    style={gold ? { background: 'var(--accent)', color: 'var(--accentText)' } : { background: active ? 'var(--surface2)' : 'var(--surface)', color: 'var(--text)', border: `1px solid ${active ? 'var(--accent)' : 'var(--line)'}` }}
  >{children}</button>
);
const Field = ({ label, children }) => (
  <label className="flex flex-col gap-1 text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--muted)' }}>{label}{children}</label>
);
const inputCls = 'w-full rounded-lg px-3 py-2 text-sm font-medium normal-case tracking-normal outline-none';
const inputStyle = { background: 'var(--surface2)', color: 'var(--text)', border: '1px solid var(--line)' };
const PosChip = ({ pos, color }) => (
  <span className="rounded px-1.5 py-0.5 text-[10px] font-black tracking-wider" style={{ background: color || 'var(--accent)', color: '#0B0F17' }}>{pos}</span>
);

function StatBar({ name, color, n, value, note, hero }) {
  return (
    <div className="flex items-center gap-2">
      <div className="w-24 shrink-0 truncate text-[11px] font-bold uppercase tracking-wide" style={{ color: hero ? 'var(--text)' : 'var(--muted)' }}>{name}</div>
      <div className="relative h-[18px] flex-1 overflow-hidden rounded-sm" style={{ background: 'var(--track)' }}>
        <div className="absolute inset-y-0 left-0 rounded-sm" style={{ width: `${Math.max(2, Math.min(1, n) * 100)}%`, background: hero ? `linear-gradient(90deg, color-mix(in srgb, ${color} 60%, transparent), ${color})` : color, opacity: hero ? 1 : 0.85, boxShadow: hero ? `0 0 12px color-mix(in srgb, ${color} 35%, transparent)` : 'none' }} />
        {note && <div className="absolute inset-y-0 left-2 flex items-center text-[10px] font-bold tracking-wide" style={{ color: 'var(--text)', textShadow: '0 1px 2px rgba(0,0,0,0.35)' }}>{note}</div>}
      </div>
      <div className="w-16 shrink-0 text-right text-sm font-black tabular-nums" style={{ color: hero ? color : 'var(--text)' }}>{value}</div>
    </div>
  );
}

function StyleChip({ arch }) {
  return (
    <span title={`Rule: ${arch.rule}`} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-black uppercase tracking-wider" style={{ background: 'color-mix(in srgb, var(--accent) 16%, transparent)', color: 'var(--accent)', border: '1px solid color-mix(in srgb, var(--accent) 45%, transparent)' }}>
      <Sparkles size={11} /> {arch.name}
    </span>
  );
}
function BreakoutChip({ bo, thr }) {
  const txt = bo.unknown ? 'Breakout: pre-2016 data' : bo.none ? `No ${thr}% breakout yet (best ${bo.best?.toFixed(0)}%)` : `Breakout Yr ${bo.yr} · ${yy(bo.s)}${bo.age ? ` · ≈${bo.age}` : ''}`;
  const tip = bo.yr ? `First season at ${thr}%+ dominator (share of team receiving yards & TDs): ${bo.s}, ${bo.dom}%. Year 1 = first season in a box score.` : `Breakout = first season with ${thr}%+ dominator rating.`;
  return (
    <span title={tip} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-black uppercase tracking-wider tabular-nums" style={{ background: 'var(--surface2)', border: '1px solid var(--line)', color: bo.yr && bo.yr <= 2 ? '#34D399' : 'var(--muted)' }}>
      <Zap size={11} /> {txt}
    </span>
  );
}

/* ───────────────────────── 6. HERO CARD ───────────────────────── */
function HeroCard({ p, cohorts, editable, onTags, poster, rate = 'total', thr = 20, onOpen }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(p?.tags || []);
  useEffect(() => { setDraft(p?.tags || []); setEditing(false); }, [p?.id]);
  if (!p) return <div className="flex min-h-[300px] items-center justify-center rounded-2xl p-8 text-sm" style={{ background: 'var(--surface)', color: 'var(--muted)' }}>Crown a prospect from the database to begin.</div>;
  const schema = SCHEMAS[p.pos]; const n = cohorts[p.pos]?.n || 0;
  const meas = [
    ['Height', fmtHt(p.ht)], ['Weight', p.wt ? `${p.wt} lb` : '—'], ['Class', p.cls || '—'],
    p.pos === 'QB' && p.hand ? ['Hand · Throws', `${fmtFrac(p.hand)} · ${p.throws === 'L' ? 'LH' : p.throws === 'R' ? 'RH' : '—'}`]
      : p.arm ? ['Arm Length', fmtFrac(p.arm)]
        : ['Games', p.stats?.games ? String(p.stats.games) : '—'],
  ];
  const srcRanks = Object.entries(p.ranks || {});
  const arch = archetype(cohorts, p); const bo = breakout(p, thr);
  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-2xl" style={{ background: 'var(--surface)', border: '1px solid var(--line)' }}>
      {/* ghost position watermark */}
      <div className="pointer-events-none absolute -right-4 -top-6 select-none text-[180px] font-black italic leading-none" style={{ color: 'var(--text)', opacity: 0.04 }}>{p.pos}</div>
      <div className="absolute inset-x-0 top-0 h-1" style={{ background: 'var(--accent)' }} />
      <div className="relative p-5 pb-3">
        <div className="mb-3 flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.14em] sm:text-[11px] sm:tracking-[0.18em]" style={{ background: 'var(--accent)', color: 'var(--accentText)' }}>
            <Crown size={13} strokeWidth={3} /> My #1 Overall Pick
          </span>
          <span className="rounded-md px-2 py-1 text-[11px] font-bold uppercase tracking-widest tabular-nums" style={{ border: '1px solid var(--line)', color: 'var(--muted)' }}>{p.rank < 900 ? `Consensus #${p.rank}` : 'Unranked'}</span>
          {editable && <span className="hidden text-[10px] font-bold uppercase tracking-wider sm:inline" style={{ color: 'var(--muted)' }}>· Top of your big board</span>}
        </div>
        <div onClick={() => onOpen?.(p.id)} className={`font-black uppercase italic leading-[0.95] tracking-tight ${poster ? 'text-6xl' : 'text-3xl sm:text-5xl'} ${onOpen ? 'cursor-pointer hover:opacity-90' : ''}`} style={{ color: 'var(--text)' }} title={onOpen ? 'Open player page' : undefined}>{p.name}</div>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
          <span className="h-3 w-3 rounded-full" style={{ background: p.color }} />
          <span style={{ color: 'var(--accent)' }}>{p.pos}</span><span>·</span><span>{p.school}</span><span>·</span><span>{p.conf}</span><span>·</span><span className="tabular-nums">{p.year} Class</span>
        </div>
      </div>
      {(arch || bo) && (
        <div className="relative mx-5 mb-2 flex flex-wrap gap-1.5">
          {arch && <StyleChip arch={arch} />}
          {bo && <BreakoutChip bo={bo} thr={thr} />}
        </div>
      )}
      {srcRanks.length > 0 && (
        <div className="relative mx-5 mb-3 flex flex-wrap gap-1.5">
          {srcRanks.map(([src, r]) => (
            <span key={src} className="rounded px-2 py-0.5 text-[10px] font-black uppercase tracking-wider tabular-nums" style={{ background: 'var(--surface2)', border: '1px solid var(--line)', color: 'var(--muted)' }}>
              {src} <span style={{ color: 'var(--text)' }}>#{r}</span>
            </span>
          ))}
        </div>
      )}
      {/* measurables bar */}
      <div className={`relative mx-5 grid overflow-hidden rounded-xl ${poster ? 'grid-cols-4' : 'grid-cols-2 sm:grid-cols-4'}`} style={{ background: 'var(--surface2)', border: '1px solid var(--line)' }}>
        {meas.map(([l, v], i) => (
          <div key={l} className="px-3 py-2.5" style={{ borderLeft: i ? '1px solid var(--line)' : 'none', borderTop: !poster && i > 1 ? '1px solid var(--line)' : 'none' }}>
            <div className="text-[9px] font-bold uppercase tracking-[0.18em]" style={{ color: 'var(--muted)' }}>{l}</div>
            <div className="mt-0.5 text-lg font-black tabular-nums" style={{ color: 'var(--text)' }}>{v}</div>
          </div>
        ))}
      </div>
      {/* KPI cards */}
      <div className="relative grid flex-1 grid-cols-2 gap-3 p-5">
        {schema.kpis.map((k0) => {
          const k = rk(k0, rate); const pct = percentile(cohorts, p, k);
          return (
            <div key={k} className={`flex flex-col rounded-xl p-3.5 ${poster ? 'justify-center gap-2 px-5' : 'justify-center gap-1.5'}`} style={{ background: 'var(--surface2)', border: '1px solid var(--line)', borderLeft: '3px solid var(--accent)' }}>
              <div className="text-[10px] font-bold uppercase tracking-[0.18em]" style={{ color: 'var(--muted)' }}>{statLabel(k)}</div>
              <div className={`my-1 font-black tabular-nums leading-none ${poster === '16:9' ? 'text-7xl' : poster ? 'text-5xl' : 'text-3xl sm:text-5xl'}`} style={{ color: 'var(--text)' }}>{fmtVal(p, k)}</div>
              <div className="text-[10px] font-bold uppercase tracking-wider tabular-nums" style={{ color: 'var(--muted)' }}>
                {pct == null ? 'No data' : <><span style={{ color: 'var(--accent)' }}>{ordinal(pct)} pct</span> · {n} {p.pos}s</>}
              </div>
            </div>
          );
        })}
      </div>
      {/* scouting tags */}
      <div className="relative flex flex-wrap items-center gap-2 px-5 pb-5">
        {!editing && (p.tags || []).map((t) => (
          <span key={t} className="rounded-full px-3 py-1 text-[11px] font-black uppercase tracking-wider" style={{ border: '1px solid var(--accent)', color: 'var(--accent)' }}>{t}</span>
        ))}
        {editing && [0, 1, 2].map((i) => (
          <input key={i} value={draft[i] || ''} maxLength={22} placeholder={`Tag ${i + 1}`}
            onChange={(e) => { const d = [...draft]; d[i] = e.target.value; setDraft(d); }}
            className="w-32 rounded-full px-3 py-1 text-xs font-bold uppercase outline-none" style={inputStyle} />
        ))}
        {editable && (editing
          ? <button onClick={() => { onTags(draft.map((t) => (t || '').trim()).filter(Boolean)); setEditing(false); }} className="rounded-full p-1.5" style={{ background: 'var(--accent)', color: 'var(--accentText)' }} title="Save tags"><Check size={14} /></button>
          : <button onClick={() => setEditing(true)} className="rounded-full p-1.5" style={{ color: 'var(--muted)', border: '1px solid var(--line)' }} title="Edit scouting tags"><Pencil size={12} /></button>)}
      </div>
    </div>
  );
}

/* ───────────────────────── 7. COMPARISON ENGINE ───────────────────────── */
function buildMetrics(mode, players, db, cohorts, view, rate = 'total') {
  if (mode === 'same') {
    const pos = players[0].pos; const radar = view === 'radar';
    const keys = radar ? SCHEMAS[pos].radar : SCHEMAS[pos].bars.map((k) => rk(k, rate));
    return keys.map((k, i) => ({
      key: k, label: radar ? `${SCHEMAS[pos].styles[i]} · ${statLabel(k)}` : statLabel(k), short: radar ? SCHEMAS[pos].styles[i] : statLabel(k, true), stat: statLabel(k, true),
      sub: STAT_DEFS[k].lower ? 'Lower is better' : null,
      values: players.map((p) => ({ v: fmtVal(p, k), n: normStat(cohorts, p, k) })),
    }));
  }
  const maxRank = Math.max(...db.map((p) => p.rank).filter((r) => r < 900), 1);
  const maxHt = Math.max(...db.map((p) => p.ht || 0), 1);
  const maxWt = Math.max(...db.map((p) => p.wt || 0), 1);
  const posRank = (p) => { const g = db.filter((x) => x.pos === p.pos).sort((a, b) => a.rank - b.rank); return { r: g.findIndex((x) => x.id === p.id) + 1, n: g.length }; };
  return [
    { key: 'rank', label: 'Consensus Big Board Rank', short: 'Consensus', values: players.map((p) => ({ v: rankTxt(p), n: (maxRank - Math.min(p.rank, maxRank) + 1) / maxRank })) },
    { key: 'posrank', label: 'Rank Within Position', short: 'Pos Rank', values: players.map((p) => { const r = posRank(p); return { v: `${p.pos}${r.r}`, n: (r.n - r.r + 1) / r.n }; }) },
    { key: 'pv', label: 'Positional Value Tier', short: 'Pos Value', sub: 'NFL top-APY order', values: players.map((p) => { const i = POS_VALUE_ORDER.indexOf(p.pos); return { v: `T${i + 1}`, n: (POS_VALUE_ORDER.length - i) / POS_VALUE_ORDER.length, note: p.pos }; }) },
    { key: 'prod', label: 'Best Production Percentile', short: 'Production', sub: 'vs own position cohort', values: players.map((p) => { const b = bestKpi(cohorts, p); return b ? { v: ordinal(b.pc), n: b.pc / 100, note: `${fmtVal(p, b.k)} ${statLabel(b.k, true)}` } : { v: '—', n: 0 }; }) },
    { key: 'ht', label: 'Height', short: 'Height', values: players.map((p) => ({ v: fmtHt(p.ht), n: (p.ht || 0) / maxHt })) },
    { key: 'wt', label: 'Weight', short: 'Weight', values: players.map((p) => ({ v: p.wt ? `${p.wt}` : '—', n: (p.wt || 0) / maxWt })) },
  ];
}

/** Filled hexagon (radar) chart. Every vertex = a real stat ÷ cohort best — no invented grades. */
function RadarChart({ axes, series, maxH }) {
  const S = 400, cx = S / 2, cy = S / 2 + 6, R = 138, N = axes.length;
  const pt = (i, r) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / N; return [cx + Math.cos(a) * R * r, cy + Math.sin(a) * R * r]; };
  const poly = (r) => axes.map((_, i) => pt(i, r).join(',')).join(' ');
  const ordered = [...series.slice(1), series[0]].sort((a, b) => (a.lit ? 1 : 0) - (b.lit ? 1 : 0)); // hero / spotlight on top
  return (
    <svg viewBox={`-70 -6 ${S + 140} ${S + 12}`} className="mx-auto block w-full" style={{ maxHeight: maxH }}>
      {[0.25, 0.5, 0.75, 1].map((r) => (
        <polygon key={r} points={poly(r)} style={{ fill: r === 1 ? 'var(--surface2)' : 'none', stroke: 'var(--line)', strokeWidth: r === 1 ? 1.5 : 1 }} />
      ))}
      {axes.map((_, i) => { const [x, y] = pt(i, 1); return <line key={i} x1={cx} y1={cy} x2={x} y2={y} style={{ stroke: 'var(--line)' }} />; })}
      {[0.5, 1].map((r) => { const [x, y] = pt(0, r); return <text key={r} x={x + 5} y={y + 11} style={{ fill: 'var(--muted)', fontSize: 9, fontWeight: 700 }}>{r === 1 ? 'BEST' : '50%'}</text>; })}
      {ordered.map((s) => (
        <g key={s.name}>
          <polygon points={s.values.map((n, i) => pt(i, Math.max(0.04, Math.min(1, n))).join(',')).join(' ')}
            style={{ fill: s.color, fillOpacity: s.dim ? 0 : s.lit ? 0.38 : s.hero ? 0.3 : 0.12, stroke: s.color, strokeOpacity: s.dim ? 0.3 : 1, strokeDasharray: s.dim ? '4 4' : 'none', strokeWidth: s.lit ? 3.5 : s.hero ? 3 : 2, strokeLinejoin: 'round', transition: 'all .3s ease' }} />
          {!s.dim && s.values.map((n, i) => { const [x, y] = pt(i, Math.max(0.04, Math.min(1, n))); return <circle key={i} cx={x} cy={y} r={s.hero || s.lit ? 4.5 : 3} style={{ fill: s.color, stroke: 'var(--surface)', strokeWidth: 1.5 }} />; })}
        </g>
      ))}
      {axes.map((ax, i) => {
        const [x, y] = pt(i, 1.17); const anchor = Math.abs(x - cx) < 8 ? 'middle' : x > cx ? 'start' : 'end';
        return (
          <g key={ax.key}>
            <text x={x} y={y - 8} textAnchor={anchor} style={{ fill: 'var(--text)', fontSize: 12, fontWeight: 900, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{ax.short}</text>
            <text x={x} y={y + 7} textAnchor={anchor} style={{ fill: 'var(--accent)', fontSize: 13, fontWeight: 900 }}>{ax.heroVal}{ax.lower ? ' ↓' : ''}</text>
            {ax.stat && ax.stat !== ax.short && <text x={x} y={y + 19} textAnchor={anchor} style={{ fill: 'var(--muted)', fontSize: 9, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>{ax.stat}</text>}
          </g>
        );
      })}
    </svg>
  );
}

function ComparePanel({ hero, peers, mode, db, cohorts, editable, onRemove, onMode, onAdd, poster, fmt, view, onView, focusId, onFocus, histComps = [], histPool = [], onAddHist, rate = 'total', onRate, onOpen }) {
  if (!hero) return null;
  const players = [hero, ...peers];
  const colors = ['var(--accent)', ...PEER_COLORS];
  const metrics = buildMetrics(mode, players, db, cohorts, view, rate);
  const outcome = compOutcome(histComps.map((c) => c.p));
  const cohortN = mode === 'same' ? cohorts[hero.pos]?.n : db.length;
  const focus = players.some((p) => p.id === focusId) ? focusId : null;
  const isDim = (p) => focus && p.id !== focus && p.id !== hero.id;
  const radarH = poster ? (fmt === '4:5' ? 385 : 440) : 440;
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl" style={{ background: 'var(--surface)', border: '1px solid var(--line)' }}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
        <div className="flex items-center gap-2">
          {mode === 'same' ? <Swords size={18} style={{ color: 'var(--accent)' }} /> : <LayoutGrid size={18} style={{ color: 'var(--accent)' }} />}
          <div className="text-sm font-black uppercase italic tracking-[0.14em]" style={{ color: 'var(--text)' }}>
            {mode === 'same' ? `Head-to-Head · ${SCHEMAS[hero.pos].name}s` : 'Cross-Position Big Board'}
          </div>
        </div>
        {editable && (
          <div className="flex gap-2">
            {view === 'bars' && onRate && (
              <div className="flex overflow-hidden rounded-lg text-[10px] font-black uppercase tracking-wider" style={{ border: '1px solid var(--line)' }}>
                {[['total', 'Totals'], ['pg', 'Per G']].map(([m, l]) => (
                  <button key={m} onClick={() => onRate(m)} className="px-2.5 py-1.5" style={m === rate ? { background: 'var(--accent)', color: 'var(--accentText)' } : { color: 'var(--muted)' }}>{l}</button>
                ))}
              </div>
            )}
            <div className="flex overflow-hidden rounded-lg text-[10px] font-black uppercase tracking-wider" style={{ border: '1px solid var(--line)' }}>
              {[['radar', 'Style', Hexagon], ['bars', 'Bars', BarChart3]].map(([m, l, I]) => (
                <button key={m} onClick={() => onView(m)} className="inline-flex items-center gap-1 px-2.5 py-1.5" style={m === view ? { background: 'var(--accent)', color: 'var(--accentText)' } : { color: 'var(--muted)' }}><I size={12} />{l}</button>
              ))}
            </div>
            <div className="flex overflow-hidden rounded-lg text-[10px] font-black uppercase tracking-wider" style={{ border: '1px solid var(--line)' }}>
              {[['same', 'Same Pos'], ['cross', 'Cross-Pos']].map(([m, l]) => (
                <button key={m} onClick={() => onMode(m)} className="px-2.5 py-1.5" style={m === mode ? { background: 'var(--accent)', color: 'var(--accentText)' } : { color: 'var(--muted)' }}>{l}</button>
              ))}
            </div>
          </div>
        )}
      </div>
      {/* player chips = legend */}
      <div className="grid grid-cols-2 gap-2 px-5 pt-3 sm:grid-cols-4">
        {players.map((p, i) => (
          <div key={p.id} role="button" tabIndex={0} onClick={() => onFocus?.(focus === p.id ? null : p.id)} title={editable ? 'Tap to spotlight on the chart' : undefined}
            className={`relative rounded-lg px-2.5 py-2 transition ${editable ? 'cursor-pointer' : ''}`}
            style={{ background: 'var(--surface2)', borderTop: `3px solid ${colors[i]}`, opacity: isDim(p) ? 0.4 : 1, boxShadow: focus === p.id ? `0 0 0 2px ${i === 0 ? 'var(--accent)' : colors[i]}` : 'none' }}>
            <div className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-widest tabular-nums" style={{ color: 'var(--muted)' }}>
              {i === 0 && <Crown size={10} style={{ color: 'var(--accent)' }} />}
              {p.hist ? <><History size={10} /> {p.season} season · Rd{p.round} #{p.pick}</> : <>{rankTxt(p)} · {p.pos}</>}
            </div>
            <div className="truncate text-sm font-black uppercase leading-tight" style={{ color: 'var(--text)' }}>{p.name}</div>
            <div className="truncate text-[10px] font-semibold uppercase tracking-wide" style={{ color: 'var(--muted)' }}>{p.school}{p.hist ? ` · ${p.team} ${yy(p.year)}` : ''}</div>
            {editable && onOpen && <button onClick={(e) => { e.stopPropagation(); onOpen(p.id); }} className="absolute bottom-1 right-1 rounded p-0.5" style={{ color: 'var(--muted)' }} title="Player page"><Info size={11} /></button>}
            {editable && i > 0 && <button onClick={(e) => { e.stopPropagation(); onRemove(p.id); }} className="absolute right-1 top-1 rounded p-0.5" style={{ color: 'var(--muted)' }} title="Remove"><X size={12} /></button>}
          </div>
        ))}
        {editable && players.length < 4 && (
          <button onClick={onAdd} className="flex min-h-[62px] items-center justify-center gap-1 rounded-lg text-[10px] font-black uppercase tracking-wider" style={{ border: '1px dashed var(--line)', color: 'var(--muted)' }}><Plus size={14} /> Add Peer</button>
        )}
      </div>

      {editable && mode === 'same' && (histComps.length > 0 || histPool.length > 0) && (
        <div className="mx-5 mt-3 rounded-lg px-3 py-2" style={{ background: 'var(--surface2)', border: '1px dashed var(--line)' }}>
          <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.16em]" style={{ color: 'var(--muted)' }}>
            <History size={12} style={{ color: 'var(--accent)' }} /> Historical comps · closest final-season style, Rd 1–2 picks 2017–26
          </div>
          {outcome && (
            <div className="mb-2 text-[11px] font-bold tabular-nums" style={{ color: 'var(--text)' }}>
              What happened: avg pick <span style={{ color: 'var(--accent)' }}>{outcome.avgPick}</span> · <span style={{ color: 'var(--accent)' }}>{outcome.starters}/{outcome.n}</span> multi-year NFL starters · <span style={{ color: 'var(--accent)' }}>{outcome.pb}</span> Pro Bowls{outcome.recent ? <span style={{ color: 'var(--muted)' }}> · {outcome.recent} drafted 2024+ (too early to judge)</span> : null}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            {histComps.map(({ p }) => (
              <button key={p.id} onClick={() => onAddHist(p.id)} disabled={peers.some((x) => x.id === p.id)}
                className="rounded-full px-2.5 py-1 text-[11px] font-bold disabled:opacity-40" style={{ border: '1px solid var(--line)', color: 'var(--text)' }}
                title={`${p.name} · ${p.school} ${p.season} · drafted ${p.year} Rd ${p.round} #${p.pick} (${p.team}) · NFL: ${p.nfl?.g ?? 0} games, ${p.nfl?.st ?? 0} seasons as starter, ${p.nfl?.pb ?? 0} Pro Bowls`}>
                + {p.name} <span style={{ color: 'var(--muted)' }}>{yy(p.season)} · #{p.pick}</span>
              </button>
            ))}
            {histPool.length > 0 && (
              <select value="" onChange={(e) => e.target.value && onAddHist(e.target.value)} className="rounded-full px-2 py-1 text-[11px] font-bold outline-none" style={inputStyle}>
                <option value="">Any past {hero.pos}…</option>
                {histPool.map((p) => <option key={p.id} value={p.id}>{p.year} #{p.pick} {p.name} ({p.school})</option>)}
              </select>
            )}
          </div>
        </div>
      )}

      {view === 'radar' ? (
        <div className="flex flex-1 flex-col justify-between gap-2 px-5 pt-2">
          <RadarChart maxH={radarH}
            axes={metrics.map((m) => ({ key: m.key, short: m.short || m.label, stat: m.stat, heroVal: m.values[0].v, lower: !!m.sub && m.sub.startsWith('Lower') }))}
            series={players.map((p, i) => ({ name: p.id, color: colors[i], hero: i === 0, lit: focus === p.id, dim: isDim(p), values: metrics.map((m) => m.values[i].n) }))} />
          {/* real numbers under the hexagon */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs tabular-nums">
              <thead><tr style={{ borderBottom: '1px solid var(--line)' }}>
                <th className="py-1.5 text-left text-[9px] font-black uppercase tracking-wider" style={{ color: 'var(--muted)' }}>Player</th>
                {metrics.map((m) => <th key={m.key} title={m.label} className="whitespace-nowrap px-1 py-1.5 text-right text-[9px] font-black uppercase tracking-wider" style={{ color: 'var(--muted)' }}>{m.short || m.label}{m.stat && m.stat !== m.short && <div className="text-[8px] font-bold opacity-70">{m.stat}</div>}</th>)}
              </tr></thead>
              <tbody>
                {players.map((p, i) => (
                  <tr key={p.id} style={{ borderBottom: '1px solid var(--line)', opacity: isDim(p) ? 0.35 : 1 }}>
                    <td className="whitespace-nowrap py-1.5 pr-2 font-black uppercase"><span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm align-middle" style={{ background: colors[i] }} />{lastName(p.name)}</td>
                    {metrics.map((m) => {
                      const top = Math.max(...m.values.map((x) => x.n));
                      return <td key={m.key} className="whitespace-nowrap px-1 py-1.5 text-right font-bold" style={{ color: m.values[i].n === top && top > 0 ? colors[i] : 'var(--text)' }}>{m.values[i].v}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className={`grid flex-1 content-start gap-x-6 gap-y-4 px-5 py-4 ${poster ? 'grid-cols-2' : 'md:grid-cols-2'}`}>
          {metrics.map((m) => (
            <div key={m.key}>
              <div className="mb-1.5 flex items-baseline justify-between border-b pb-1" style={{ borderColor: 'var(--line)' }}>
                <span className="text-[11px] font-black uppercase tracking-[0.16em]" style={{ color: 'var(--text)' }}>{m.label}</span>
                {m.sub && <span className="text-[9px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>{m.sub}</span>}
              </div>
              <div className="flex flex-col gap-1.5">
                {m.values.map((val, i) => (
                  <div key={players[i].id} style={{ opacity: isDim(players[i]) ? 0.3 : 1 }}><StatBar name={lastName(players[i].name)} color={colors[i]} hero={i === 0} n={val.n} value={val.v} note={val.note} /></div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="px-5 py-3 text-[9px] font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
        {editable && !poster ? 'Tap a player to spotlight · ' : ''}{view === 'radar' ? 'Style name over the real stat · outer edge = best in cohort' : 'Bars = stat vs cohort best'}{view === 'radar' && STYLE_NOTE[hero.pos] ? ` · ${STYLE_NOTE[hero.pos]}` : ''} (n={cohortN}){mode === 'same' ? ' · ↓ lower is better' : ''} · Real stats only, no subjective grades.
      </div>
    </div>
  );
}

/* ───────────────────────── 7b. MY BIG BOARD ───────────────────────── */
function newBoard(db, name = 'My Big Board', blank = false) {
  return { id: `board-${Date.now().toString(36)}`, name, ids: blank ? [] : [...db].sort((a, b) => a.rank - b.rank).slice(0, 25).map((p) => p.id), updated: Date.now() };
}

function BoardRowInfo({ p, i, cohorts, onOpen }) {
  const b = bestKpi(cohorts, p);
  const delta = p.rank < 900 ? p.rank - (i + 1) : null; // + = you're higher than consensus
  return (
    <>
      <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: p.color }} />
      <div className="min-w-0 flex-1">
        <div onClick={onOpen ? (e) => { e.stopPropagation(); onOpen(p.id); } : undefined} className={`text-sm font-black uppercase leading-tight sm:truncate ${onOpen ? 'cursor-pointer hover:underline' : ''}`}>{p.name}</div>
        <div className="mt-0.5 flex min-w-0 items-center gap-1.5">
          <PosChip pos={p.pos} />
          <span className="truncate text-[10px] font-semibold uppercase tracking-wide" style={{ color: 'var(--muted)' }}>{p.school}{b ? ` · ${fmtVal(p, b.k)} ${statLabel(b.k, true)}` : ''}</span>
        </div>
      </div>
      <div className="w-11 shrink-0 text-right sm:w-16">
        <div className="hidden text-[9px] font-bold uppercase tracking-wider sm:block" style={{ color: 'var(--muted)' }}>Consensus</div>
        <div className="text-xs font-black tabular-nums">
          {p.rank < 900 ? `#${p.rank}` : '—'}{' '}
          {delta != null && delta !== 0 && <span style={{ color: delta > 0 ? '#34D399' : '#F87171' }}>{delta > 0 ? `▲${delta}` : `▼${-delta}`}</span>}
        </div>
      </div>
    </>
  );
}

function MyBoardPanel({ db, byId, cohorts, boards, board, setBoards, setBoardId, updateBoard, heroId, onCrown, notify, onPoster, onSave, lastSaved, setDb, onOpen }) {
  const [q, setQ] = useState('');
  const [drag, setDrag] = useState(null);
  const players = board.ids.map((id) => byId[id]).filter(Boolean);
  const onBoard = new Set(board.ids);
  const suggestions = q.trim() ? db.filter((p) => !onBoard.has(p.id) && (p.name + ' ' + p.school + ' ' + p.pos).toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => a.rank - b.rank).slice(0, 8) : [];
  const move = (from, to) => { if (to < 0 || to >= board.ids.length || from === to) return; updateBoard((b) => { const ids = [...b.ids]; const [x] = ids.splice(from, 1); ids.splice(to, 0, x); return { ...b, ids }; }); };
  const add = (id) => { updateBoard((b) => ({ ...b, ids: [...b.ids, id] })); setQ(''); };
  const remove = (id) => updateBoard((b) => ({ ...b, ids: b.ids.filter((x) => x !== id) }));
  const exportJson = () => download(`${slug(board.name)}.json`, JSON.stringify({ type: 'warroom-board', name: board.name, exported: new Date().toISOString(), players: players.map((p, i) => ({ myRank: i + 1, ...p })) }, null, 2));
  const exportCsv = () => {
    const keys = [...new Set(players.flatMap((p) => Object.keys(p.stats || {})))];
    const head = ['myRank', 'name', 'pos', 'school', 'conf', 'year', 'rank', 'ht', 'wt', 'cls', 'tags', ...keys];
    const rows = players.map((p, i) => [i + 1, p.name, p.pos, p.school, p.conf, p.year, p.rank, p.ht, p.wt, p.cls, (p.tags || []).join('|'), ...keys.map((k) => p.stats?.[k])]);
    download(`${slug(board.name)}.csv`, [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n'), 'text/csv');
  };
  const importBoard = (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const j = JSON.parse(String(r.result));
        const list = (j.players || (Array.isArray(j) ? j : [])).slice().sort((a, b) => (a.myRank || 0) - (b.myRank || 0));
        const ps = list.map(normalizeProspect).filter(Boolean);
        if (!ps.length) throw new Error('No players in file');
        setDb((d) => mergeInto(d, ps));
        const nb = { ...newBoard(db, j.name || f.name.replace(/\.json$/i, ''), true), ids: ps.map((p) => p.id) };
        setBoards((bs) => [...bs, nb]); setBoardId(nb.id); notify(`Imported board “${nb.name}”`);
      } catch (err) { notify(`Import failed: ${err.message}`); }
    };
    r.readAsText(f); e.target.value = '';
  };
  const savedAgo = lastSaved ? new Date(lastSaved).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : null;

  return (
    <div className="rounded-2xl" style={{ background: 'var(--surface)', border: '1px solid var(--line)' }}>
      {/* board controls */}
      <div className="flex flex-wrap items-center gap-2 p-3" style={{ borderBottom: '1px solid var(--line)' }}>
        <ListOrdered size={16} style={{ color: 'var(--accent)' }} />
        <select value={board.id} onChange={(e) => setBoardId(e.target.value)} className="rounded-lg px-2 py-1.5 text-xs font-bold" style={inputStyle}>
          {boards.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.ids.length})</option>)}
        </select>
        <input value={board.name} onChange={(e) => updateBoard((b) => ({ ...b, name: e.target.value }))} className="w-44 rounded-lg px-2 py-1.5 text-sm font-black uppercase italic outline-none" style={inputStyle} title="Rename board" />
        <Btn onClick={() => { const nb = newBoard(db, `Board ${boards.length + 1}`); setBoards((bs) => [...bs, nb]); setBoardId(nb.id); }} title="New board from consensus top 25"><Plus size={13} />New</Btn>
        <Btn onClick={() => { const nb = newBoard(db, `Board ${boards.length + 1}`, true); setBoards((bs) => [...bs, nb]); setBoardId(nb.id); }} title="Start from an empty board">Blank</Btn>
        <Btn onClick={() => { const nb = { ...board, id: `board-${Date.now().toString(36)}`, name: `${board.name} copy` }; setBoards((bs) => [...bs, nb]); setBoardId(nb.id); }}><Copy size={13} />Duplicate</Btn>
        <Btn disabled={boards.length < 2} onClick={() => { if (window.confirm(`Delete “${board.name}”?`)) { const rest = boards.filter((b) => b.id !== board.id); setBoards(rest); setBoardId(rest[0].id); } }}><Trash2 size={13} /></Btn>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {savedAgo && <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider" style={{ color: '#34D399' }}><Check size={12} />Saved {savedAgo}</span>}
          <Btn gold onClick={onSave}><Save size={13} />Save</Btn>
          <Btn onClick={() => onPoster(false)}><Camera size={13} />Poster</Btn>
          <Btn onClick={() => onPoster(true)}><Download size={13} />PNG</Btn>
          <Btn onClick={exportCsv}>CSV</Btn>
          <Btn onClick={exportJson}><FileJson size={13} />JSON</Btn>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold uppercase tracking-wider" style={{ border: '1px solid var(--line)' }}>
            <Upload size={13} />Load<input type="file" accept=".json" onChange={importBoard} className="hidden" />
          </label>
        </div>
      </div>
      {/* add player */}
      <div className="relative p-3" style={{ borderBottom: '1px solid var(--line)' }}>
        <Search size={15} className="absolute left-6 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Add a prospect to your board…" className={`${inputCls} pl-9`} style={inputStyle} />
        {suggestions.length > 0 && (
          <div className="absolute inset-x-3 top-full z-20 mt-1 overflow-hidden rounded-xl shadow-2xl" style={{ background: 'var(--surface)', border: '1px solid var(--line)' }}>
            {suggestions.map((p) => (
              <button key={p.id} onClick={() => add(p.id)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:opacity-80" style={{ borderBottom: '1px solid var(--line)' }}>
                <PosChip pos={p.pos} /><span className="font-bold">{p.name}</span><span className="text-[10px] uppercase" style={{ color: 'var(--muted)' }}>{p.school} · #{p.rank}</span><Plus size={14} className="ml-auto" style={{ color: 'var(--accent)' }} />
              </button>
            ))}
          </div>
        )}
      </div>
      {/* ranked list */}
      <div>
        {!players.length && <div className="p-8 text-center text-sm" style={{ color: 'var(--muted)' }}>Your board is empty — search above to add prospects.</div>}
        {players.map((p, i) => (
          <div key={p.id} draggable onDragStart={() => setDrag(i)} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (drag != null) move(drag, i); setDrag(null); }}
            className="flex cursor-grab items-center gap-2 px-2 py-2.5 active:cursor-grabbing sm:gap-3 sm:px-3"
            style={{ borderBottom: '1px solid var(--line)', background: p.id === heroId ? 'color-mix(in srgb, var(--accent) 10%, transparent)' : drag === i ? 'var(--surface2)' : 'transparent' }}>
            <GripVertical size={14} className="hidden shrink-0 sm:block" style={{ color: 'var(--muted)' }} />
            <div className="w-7 shrink-0 text-right text-xl font-black italic tabular-nums sm:w-9 sm:text-2xl" style={{ color: 'var(--accent)' }}>{i + 1}</div>
            <BoardRowInfo p={p} i={i} cohorts={cohorts} onOpen={onOpen} />
            <div className="grid shrink-0 grid-cols-2 gap-1 sm:flex">
              <button onClick={() => move(i, i - 1)} disabled={i === 0} className="rounded-md p-1.5 disabled:opacity-25" style={{ border: '1px solid var(--line)' }} title="Move up"><ChevronUp size={13} /></button>
              <button onClick={() => move(i, i + 1)} disabled={i === players.length - 1} className="rounded-md p-1.5 disabled:opacity-25" style={{ border: '1px solid var(--line)' }} title="Move down"><ChevronDown size={13} /></button>
              <button onClick={() => onCrown(p.id)} className="rounded-md p-1.5" title="Move to #1 (your showcase pick)" style={p.id === heroId ? { background: 'var(--accent)', color: 'var(--accentText)' } : { border: '1px solid var(--line)', color: 'var(--muted)' }}><Crown size={13} /></button>
              <button onClick={() => remove(p.id)} className="rounded-md p-1.5" style={{ border: '1px solid var(--line)', color: 'var(--muted)' }} title="Remove from board"><X size={13} /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Exportable big-board graphic for Poster Mode. */
const BoardGraphic = React.forwardRef(function BoardGraphic({ board, byId, cohorts, dims, fmt, dataSource }, ref) {
  const max = fmt === '16:9' ? 16 : 20;
  const players = board.ids.map((id) => byId[id]).filter(Boolean).slice(0, max);
  const perCol = Math.ceil(max / 2);
  const cols = [players.slice(0, perCol), players.slice(perCol)];
  return (
    <div ref={ref} className="relative flex flex-col overflow-hidden rounded-2xl" style={{ width: dims.w, height: dims.h, background: 'var(--bg)', color: 'var(--text)', fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' }}>
      <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(900px 400px at 15% -10%, color-mix(in srgb, var(--accent) 18%, transparent), transparent 70%)' }} />
      <div className="relative flex items-center justify-between px-8 py-5" style={{ borderBottom: '1px solid var(--line)' }}>
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl text-xl font-black italic" style={{ background: 'var(--accent)', color: 'var(--accentText)' }}>27</div>
          <div>
            <div className="text-3xl font-black uppercase italic leading-none tracking-[0.06em]">{board.name}</div>
            <div className="mt-1 text-xs font-bold uppercase tracking-[0.3em]" style={{ color: 'var(--muted)' }}>2027 NFL Draft · Top {players.length} Big Board</div>
          </div>
        </div>
        <div className="h-8 w-48" style={{ background: 'repeating-linear-gradient(115deg, var(--accent) 0 7px, transparent 7px 16px)', opacity: 0.55 }} />
      </div>
      <div className="relative grid flex-1 grid-cols-2 gap-4 p-5" style={{ minHeight: 0 }}>
        {cols.map((col, c) => (
          <div key={c} className="flex flex-col gap-2" style={{ minHeight: 0 }}>
            {col.map((p, j) => {
              const i = c * perCol + j;
              return (
                <div key={p.id} className="flex flex-1 items-center gap-3 rounded-xl px-4" style={{ background: 'var(--surface)', border: `1px solid ${i === 0 ? 'var(--accent)' : 'var(--line)'}`, maxHeight: 92 }}>
                  <div className="w-12 shrink-0 text-right text-4xl font-black italic tabular-nums" style={{ color: 'var(--accent)' }}>{i + 1}</div>
                  <BoardRowInfo p={p} i={i} cohorts={cohorts} />
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="relative flex items-center justify-between px-8 pb-4 text-[11px] font-bold uppercase tracking-[0.2em]" style={{ color: 'var(--muted)' }}>
        <span>Data: {dataSource} · ▲▼ vs consensus</span><span style={{ color: 'var(--accent)' }}>#DraftWarRoom</span>
      </div>
    </div>
  );
});

/* ───────────────────────── 8. SHOWCASE GRAPHIC (exportable) ───────────────────────── */
const Graphic = React.forwardRef(function Graphic({ hero, peers, mode, db, cohorts, editable, poster, fmt, dims, dataSource, onTags, onRemove, onMode, onAdd, view, onView, focusId, onFocus, histComps, histPool, onAddHist, rate, onRate, thr, onOpen }, ref) {
  const sizeStyle = poster ? { width: dims.w, height: dims.h } : {};
  const stacked = poster && fmt === '4:5';
  return (
    <div ref={ref} className="relative flex flex-col overflow-hidden rounded-2xl" style={{ ...sizeStyle, background: 'var(--bg)', color: 'var(--text)', fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' }}>
      <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(900px 400px at 15% -10%, color-mix(in srgb, var(--accent) 18%, transparent), transparent 70%)' }} />
      {/* broadcast strip */}
      <div className="relative flex items-center justify-between px-6 py-3" style={{ borderBottom: '1px solid var(--line)' }}>
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg font-black italic" style={{ background: 'var(--accent)', color: 'var(--accentText)' }}>27</div>
          <div>
            <div className="text-base font-black uppercase italic leading-none tracking-[0.1em] sm:text-lg sm:tracking-[0.12em]">2027 NFL Draft · War Room</div>
            <div className="text-[9px] font-bold uppercase tracking-[0.2em] sm:text-[10px] sm:tracking-[0.3em]" style={{ color: 'var(--muted)' }}>Prospect Showcase · Big Board Live</div>
          </div>
        </div>
        <div className="hidden h-6 w-40 sm:block" style={{ background: 'repeating-linear-gradient(115deg, var(--accent) 0 6px, transparent 6px 14px)', opacity: 0.55 }} />
      </div>
      <div className={`relative grid flex-1 gap-4 p-4 ${poster ? '' : 'lg:grid-cols-2'}`} style={poster ? { gridTemplateColumns: stacked ? '1fr' : '1.02fr 1fr', gridTemplateRows: stacked ? 'auto 1fr' : '1fr', minHeight: 0 } : {}}>
        <div className={poster ? 'min-h-0' : ''}><HeroCard p={hero} cohorts={cohorts} editable={editable} onTags={onTags} poster={poster ? fmt : false} rate={rate} thr={thr} onOpen={editable ? onOpen : undefined} /></div>
        <div className={poster ? 'min-h-0' : ''}><ComparePanel hero={hero} peers={peers} mode={mode} db={db} cohorts={cohorts} editable={editable} poster={poster} fmt={fmt} view={view} onView={onView} focusId={focusId} onFocus={onFocus} histComps={histComps} histPool={histPool} onAddHist={onAddHist} rate={rate} onRate={onRate} onOpen={onOpen} onRemove={onRemove} onMode={onMode} onAdd={onAdd} /></div>
      </div>
      <div className="relative flex items-center justify-between px-6 pb-3 text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color: 'var(--muted)' }}>
        <span>Data: {dataSource}</span>
        <span style={{ color: 'var(--accent)' }}>#DraftWarRoom</span>
      </div>
    </div>
  );
});

/* ───────────────────────── 8b. PLAYER PAGE ───────────────────────── */
const CAREER_COLS = {
  QB: ['games', 'passYds', 'passTD', 'int', 'cmpPct', 'ypa', 'rushYds'], RB: ['games', 'rushYds', 'ypc', 'rushTD', 'rec', 'recYds', 'rushShare'],
  WR: ['games', 'rec', 'recYds', 'recTD', 'ydShare', 'dom'], TE: ['games', 'rec', 'recYds', 'recTD', 'ydShare', 'dom'], OT: [], IOL: [],
  EDGE: ['games', 'sacks', 'tfl', 'tackles'], DL: ['games', 'sacks', 'tfl', 'tackles'], LB: ['games', 'tackles', 'tfl', 'sacks', 'pbu'],
  CB: ['games', 'defInt', 'pbu', 'tackles'], S: ['games', 'tackles', 'defInt', 'pbu'],
};
const fmtCell = (k, v) => (v == null ? '—' : STAT_DEFS[k]?.suf ? `${v}${STAT_DEFS[k].suf}` : typeof v === 'number' ? v.toLocaleString() : v);
const isP4 = (conf) => /SEC|Big Ten|Big 12|ACC|Atlantic Coast|Southeastern|FBS Indep|Independent|Notre Dame|Pac-12/i.test(conf || '');

function SheetSection({ title, children, icon: I }) {
  return (
    <div className="rounded-xl p-3" style={{ background: 'var(--surface)', border: '1px solid var(--line)' }}>
      <div className="mb-2 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.18em]" style={{ color: 'var(--muted)' }}>{I && <I size={12} style={{ color: 'var(--accent)' }} />}{title}</div>
      {children}
    </div>
  );
}

function PlayerSheet({ p, onClose, cohorts, hist, thr, heroId, boardIds, onCrown, onToggleBoard, onCompare, onOpen }) {
  if (!p) return null;
  const arch = archetype(cohorts, p); const bo = breakout(p, thr);
  const styles = (STYLE[p.pos] || []).map(([k, name]) => ({ k, name, v: fmtVal(p, k), n: normStat(cohorts, p, k), pc: percentile(cohorts, p, k) }));
  const comps = p.hist ? [] : nearestHist(p, hist, cohorts, 6);
  const out = compOutcome(comps.map((c) => c.p));
  const logKeys = LOG_KEYS()[p.pos] || [];
  const ccols = CAREER_COLS[p.pos] || [];
  const career = [...(p.career || [])].sort((a, b) => a.s - b.s);
  const onBoard = boardIds.includes(p.id);
  const p4 = (p.log || []).filter((g) => isP4(g[3]));
  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-end" style={{ background: 'rgba(0,0,0,0.55)' }} onClick={onClose}>
      <div className="flex h-full w-full max-w-2xl flex-col overflow-y-auto shadow-2xl" style={{ background: 'var(--bg)', borderLeft: '1px solid var(--line)' }} onClick={(e) => e.stopPropagation()}>
        {/* header */}
        <div className="sticky top-0 z-10 p-4 pb-3" style={{ background: 'var(--bg)', borderBottom: '1px solid var(--line)' }}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-black uppercase tracking-widest" style={{ color: 'var(--muted)' }}>
                <PosChip pos={p.pos} /> {p.hist ? `${p.year} Draft · Rd ${p.round} #${p.pick} · ${p.team}` : `${rankTxt(p) === '—' ? 'Unranked' : `Consensus ${rankTxt(p)}`} · ${p.cls}`}
              </div>
              <div className="mt-1 text-3xl font-black uppercase italic leading-none tracking-tight">{p.name}</div>
              <div className="mt-1 text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>{p.school} · {p.conf} · {fmtHt(p.ht)} · {p.wt ? `${p.wt} lb` : '—'}</div>
            </div>
            <button onClick={onClose} className="rounded-lg p-2" style={{ border: '1px solid var(--line)' }}><X size={16} /></button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {arch && <StyleChip arch={arch} />}
            {bo && <BreakoutChip bo={bo} thr={thr} />}
            {Object.entries(p.ranks || {}).map(([src, r]) => <span key={src} className="rounded px-2 py-0.5 text-[10px] font-black uppercase tracking-wider tabular-nums" style={{ background: 'var(--surface2)', border: '1px solid var(--line)', color: 'var(--muted)' }}>{src} <span style={{ color: 'var(--text)' }}>#{r}</span></span>)}
          </div>
          {!p.hist && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Btn gold onClick={() => onCrown(p.id)} disabled={p.id === heroId}><Crown size={13} />{p.id === heroId ? 'Your #1' : 'Make #1'}</Btn>
              <Btn onClick={() => onToggleBoard(p.id)} active={onBoard}><ListOrdered size={13} />{onBoard ? 'On board ✓' : 'Add to board'}</Btn>
              {p.id !== heroId && <Btn onClick={() => onCompare(p.id)}><Users size={13} />Compare with #1</Btn>}
            </div>
          )}
        </div>
        <div className="flex flex-col gap-3 p-4">
          {/* style profile */}
          <SheetSection title={`Style profile vs ${cohorts[p.pos]?.n || 0} ${p.pos}s in the 2027 class`} icon={Hexagon}>
            <div className="grid gap-3">
              <RadarChart maxH={340}
                axes={styles.map((x) => ({ key: x.k, short: x.name, stat: statLabel(x.k, true), heroVal: x.v, lower: !!STAT_DEFS[x.k]?.lower }))}
                series={[{ name: p.id, color: 'var(--accent)', hero: true, values: styles.map((x) => x.n) }]} />
              <div className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
                {styles.map((x) => (
                  <div key={x.k} className="flex items-center justify-between gap-2 text-xs">
                    <div><div className="font-black uppercase tracking-wider">{x.name}</div><div className="text-[10px]" style={{ color: 'var(--muted)' }}>{statLabel(x.k)}</div></div>
                    <div className="text-right tabular-nums"><div className="font-black">{x.v}</div><div className="text-[10px] font-bold" style={{ color: 'var(--accent)' }}>{x.pc == null ? '—' : `${ordinal(x.pc)} pct`}</div></div>
                  </div>
                ))}
              </div>
            </div>
            {arch && <div className="mt-2 text-[10px]" style={{ color: 'var(--muted)' }}>Archetype rule: {arch.rule}. Production style from box scores, not film.</div>}
          </SheetSection>

          {/* career */}
          {career.length > 0 && ccols.length > 0 && (
            <SheetSection title="College career by season" icon={BarChart3}>
              <div className="overflow-x-auto">
                <table className="w-full text-xs tabular-nums">
                  <thead><tr style={{ borderBottom: '1px solid var(--line)' }}>
                    <th className="py-1 text-left text-[9px] font-black uppercase" style={{ color: 'var(--muted)' }}>Season</th>
                    {ccols.map((k) => <th key={k} className="px-1 py-1 text-right text-[9px] font-black uppercase" style={{ color: 'var(--muted)' }}>{statLabel(k, true)}</th>)}
                  </tr></thead>
                  <tbody>{career.map((c, i) => (
                    <tr key={c.s} style={{ borderBottom: '1px solid var(--line)', background: bo?.s === c.s ? 'color-mix(in srgb, #34D399 12%, transparent)' : 'transparent' }}>
                      <td className="whitespace-nowrap py-1 font-bold">{c.s} <span style={{ color: 'var(--muted)' }}>{c.tm || ''} · Yr {i + 1}</span></td>
                      {ccols.map((k) => <td key={k} className="px-1 py-1 text-right font-semibold">{fmtCell(k, c[k])}</td>)}
                    </tr>
                  ))}</tbody>
                </table>
              </div>
              {bo?.yr && <div className="mt-1 text-[10px]" style={{ color: '#34D399' }}>Green row = breakout season ({thr}%+ dominator).</div>}
            </SheetSection>
          )}

          {/* game log */}
          {p.log?.length > 0 && (
            <SheetSection title={`2026 game log · ${p4.length} of ${p.log.length} vs power-conference opponents`} icon={ListOrdered}>
              <div className="overflow-x-auto">
                <table className="w-full text-xs tabular-nums">
                  <thead><tr style={{ borderBottom: '1px solid var(--line)' }}>
                    <th className="py-1 text-left text-[9px] font-black uppercase" style={{ color: 'var(--muted)' }}>Wk</th>
                    <th className="py-1 text-left text-[9px] font-black uppercase" style={{ color: 'var(--muted)' }}>Opp</th>
                    {logKeys.map((k) => <th key={k} className="px-1 py-1 text-right text-[9px] font-black uppercase" style={{ color: 'var(--muted)' }}>{k === 'cmp' ? 'Cmp' : k === 'att' ? 'Att' : statLabel(k, true)}</th>)}
                  </tr></thead>
                  <tbody>{p.log.map((g, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid var(--line)' }}>
                      <td className="py-1 font-bold">{g[0]}</td>
                      <td className="whitespace-nowrap py-1 font-bold">{g[1]} <span style={{ color: g[2] === 'W' ? '#34D399' : '#F87171' }}>{g[2]}</span> {isP4(g[3]) && <span className="ml-1 rounded px-1 text-[8px] font-black" style={{ background: 'var(--surface2)', color: 'var(--muted)' }}>P4</span>}</td>
                      {logKeys.map((k, j) => <td key={k} className="px-1 py-1 text-right font-semibold">{g[4 + j] ?? '—'}</td>)}
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </SheetSection>
          )}
          {!p.hist && !p.log && <div className="text-[11px]" style={{ color: 'var(--muted)' }}>Game logs are included for the consensus top 100. Deep-pool players show season totals and breakout history.</div>}

          {/* comps + outcomes */}
          {comps.length > 0 && (
            <SheetSection title="Closest historical comps · what happened in the NFL" icon={History}>
              {out && <div className="mb-2 text-[11px] font-bold">Avg pick <span style={{ color: 'var(--accent)' }}>{out.avgPick}</span> · <span style={{ color: 'var(--accent)' }}>{out.starters}/{out.n}</span> multi-year starters · <span style={{ color: 'var(--accent)' }}>{out.pb}</span> Pro Bowls{out.recent ? <span style={{ color: 'var(--muted)' }}> · {out.recent} drafted 2024+ (too early)</span> : null}</div>}
              <div className="overflow-x-auto">
                <table className="w-full text-xs tabular-nums">
                  <thead><tr style={{ borderBottom: '1px solid var(--line)' }}>
                    {['Player', 'Final season', 'Pick', 'NFL G', 'Starter yrs', 'Pro Bowl'].map((h) => <th key={h} className="px-1 py-1 text-left text-[9px] font-black uppercase first:pl-0" style={{ color: 'var(--muted)' }}>{h}</th>)}
                  </tr></thead>
                  <tbody>{comps.map(({ p: h }) => (
                    <tr key={h.id} style={{ borderBottom: '1px solid var(--line)' }}>
                      <td className="py-1 font-bold"><button onClick={() => onOpen(h.id)} className="text-left hover:underline">{h.name}</button></td>
                      <td className="px-1 py-1">{h.school} {h.season}</td>
                      <td className="px-1 py-1">{h.year} #{h.pick}</td>
                      <td className="px-1 py-1">{h.nfl?.g ?? '—'}</td>
                      <td className="px-1 py-1">{h.nfl?.st ?? '—'}</td>
                      <td className="px-1 py-1">{h.nfl?.pb ? `★ ${h.nfl.pb}` : '—'}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
              <div className="mt-1 text-[10px]" style={{ color: 'var(--muted)' }}>Comps = closest final-season style profile at the same position. Production similarity, not a projection.</div>
            </SheetSection>
          )}
          {p.hist && p.nfl && (
            <SheetSection title="NFL career (nflverse)" icon={History}>
              <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
                {[['Games', p.nfl.g], ['Starter yrs', p.nfl.st], ['Pro Bowls', p.nfl.pb], ['All-Pro', p.nfl.ap]].map(([l, v]) => <div key={l}><div className="text-xl font-black">{v}</div><div className="text-[9px] font-bold uppercase" style={{ color: 'var(--muted)' }}>{l}</div></div>)}
              </div>
              {Object.keys(p.meas || {}).length > 0 && <div className="mt-2 text-[11px]" style={{ color: 'var(--muted)' }}>Combine: {Object.entries(p.meas).map(([k, v]) => `${k} ${v}`).join(' · ')}</div>}
            </SheetSection>
          )}
          <div className="pb-6 text-[10px]" style={{ color: 'var(--muted)' }}>{dataCredit()}. NFL outcomes: nflverse draft data.</div>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── 9. POSITION BOARD TABLE ───────────────────────── */
function PositionBoard({ db, cohorts, pos, setPos, heroId, peerIds, onCrown, onAddPeer, boardIds = [], onToggleBoard, rate = 'total', onRate, onOpen }) {
  const [sort, setSort] = useState({ k: 'rank', dir: 1 });
  const schema = SCHEMAS[pos];
  const cols = schema.bars.map((k) => rk(k, rate));
  const rows = useMemo(() => {
    const g = db.filter((p) => p.pos === pos);
    const val = (p) => (sort.k === 'rank' ? p.rank : sort.k === 'ht' ? p.ht || 0 : sort.k === 'wt' ? p.wt || 0 : statVal(p, sort.k));
    return g.sort((a, b) => { const va = val(a), vb = val(b); const fa = isFinite(va), fb = isFinite(vb); if (!fa || !fb) return fa ? -1 : fb ? 1 : 0; return (va - vb) * sort.dir; });
  }, [db, pos, sort]);
  const head = (k, l) => (
    <th className="cursor-pointer select-none whitespace-nowrap px-2 py-2 text-right text-[10px] font-black uppercase tracking-wider" style={{ color: sort.k === k ? 'var(--accent)' : 'var(--muted)' }}
      onClick={() => setSort((s) => ({ k, dir: s.k === k ? -s.dir : k === 'rank' || STAT_DEFS[k]?.lower ? 1 : -1 }))}>
      <span className="inline-flex items-center gap-0.5">{l}{sort.k === k && (sort.dir === 1 ? <ChevronUp size={11} /> : <ChevronDown size={11} />)}</span>
    </th>
  );
  return (
    <div className="rounded-2xl" style={{ background: 'var(--surface)', border: '1px solid var(--line)' }}>
      <div className="flex flex-wrap items-center gap-1.5 p-3" style={{ borderBottom: '1px solid var(--line)' }}>
        <span className="mr-2 text-xs font-black uppercase italic tracking-[0.16em]">Position Board</span>
        {onRate && (
          <div className="order-last flex overflow-hidden rounded-lg text-[10px] font-black uppercase tracking-wider sm:order-none" style={{ border: '1px solid var(--line)' }}>
            {[['total', 'Totals'], ['pg', 'Per Game']].map(([m, l]) => (
              <button key={m} onClick={() => onRate(m)} className="px-2.5 py-1" style={m === rate ? { background: 'var(--accent)', color: 'var(--accentText)' } : { color: 'var(--muted)' }}>{l}</button>
            ))}
          </div>
        )}
        {POS_LIST.map((p) => {
          const n = db.filter((x) => x.pos === p).length;
          return (
            <button key={p} onClick={() => setPos(p)} className="rounded-md px-2.5 py-1 text-[11px] font-black tracking-wider tabular-nums"
              style={p === pos ? { background: 'var(--accent)', color: 'var(--accentText)' } : { color: n ? 'var(--text)' : 'var(--muted)', border: '1px solid var(--line)', opacity: n ? 1 : 0.5 }}>
              {p} <span className="opacity-60">{n}</span>
            </button>
          );
        })}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm tabular-nums">
          <thead><tr style={{ borderBottom: '1px solid var(--line)' }}>
            {head('rank', 'Rk')}
            <th className="px-2 py-2 text-left text-[10px] font-black uppercase tracking-wider" style={{ color: 'var(--muted)' }}>Prospect</th>
            {head('ht', 'Ht')}{head('wt', 'Wt')}
            {cols.map((k) => <React.Fragment key={k}>{head(k, statLabel(k, true))}</React.Fragment>)}
            <th className="px-2 py-2" />
          </tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={20} className="p-6 text-center text-xs" style={{ color: 'var(--muted)' }}>No {schema.name}s yet — use Quick Add or Bulk Import in the Database.</td></tr>}
            {rows.map((p) => {
              const isHero = p.id === heroId; const inCmp = peerIds.includes(p.id);
              return (
                <tr key={p.id} style={{ borderBottom: '1px solid var(--line)', background: isHero ? 'color-mix(in srgb, var(--accent) 10%, transparent)' : 'transparent' }}>
                  <td className="px-2 py-2 text-right font-black" style={{ color: 'var(--accent)' }}>{p.rank < 900 ? p.rank : '—'}</td>
                  <td className="px-2 py-2">
                    <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: p.color }} />
                      <div><div onClick={() => onOpen?.(p.id)} className="cursor-pointer whitespace-nowrap font-bold hover:underline">{p.name}</div><div className="whitespace-nowrap text-[10px] uppercase tracking-wide" style={{ color: 'var(--muted)' }}>{p.school} · {p.cls}</div></div>
                    </div>
                  </td>
                  <td className="px-2 py-2 text-right">{fmtHt(p.ht)}</td>
                  <td className="px-2 py-2 text-right">{p.wt || '—'}</td>
                  {cols.map((k) => {
                    const n = normStat(cohorts, p, k);
                    return (
                      <td key={k} className="px-2 py-2 text-right">
                        <div className="font-bold">{fmtVal(p, k)}</div>
                        <div className="ml-auto mt-0.5 h-1 w-12 overflow-hidden rounded-full" style={{ background: 'var(--track)' }}><div className="h-full" style={{ width: `${n * 100}%`, background: 'var(--accent)', opacity: 0.8 }} /></div>
                      </td>
                    );
                  })}
                  <td className="px-2 py-2">
                    <div className="flex justify-end gap-1">
                      <button title="Crown as #1 pick" onClick={() => onCrown(p.id)} className="rounded-md p-1.5" style={isHero ? { background: 'var(--accent)', color: 'var(--accentText)' } : { border: '1px solid var(--line)', color: 'var(--muted)' }}><Crown size={13} /></button>
                      <button title={boardIds.includes(p.id) ? 'On my board — click to remove' : 'Add to my big board'} onClick={() => onToggleBoard(p.id)} className="rounded-md p-1.5" style={boardIds.includes(p.id) ? { color: '#34D399', border: '1px solid #34D399' } : { border: '1px solid var(--line)', color: 'var(--muted)' }}><ListOrdered size={13} /></button>
                      <button title="Add to comparison" disabled={isHero} onClick={() => onAddPeer(p.id)} className="rounded-md p-1.5 disabled:opacity-30" style={inCmp ? { background: 'var(--surface2)', color: 'var(--accent)', border: '1px solid var(--accent)' } : { border: '1px solid var(--line)', color: 'var(--muted)' }}>{inCmp ? <Check size={13} /> : <Plus size={13} />}</button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ───────────────────────── 10. DATABASE DRAWER ───────────────────────── */
function Explorer({ db, setDb, heroId, peerIds, onCrown, onAddPeer, notify, boardIds = [], onToggleBoard, onOpen }) {
  const [q, setQ] = useState(''); const [pos, setPos] = useState('ALL'); const [conf, setConf] = useState('ALL');
  const [school, setSchool] = useState('ALL'); const [year, setYear] = useState('ALL'); const [maxRank, setMaxRank] = useState(500);
  const confs = useMemo(() => [...new Set(db.map((p) => p.conf))].sort(), [db]);
  const schools = useMemo(() => [...new Set(db.filter((p) => conf === 'ALL' || p.conf === conf).map((p) => p.school))].sort(), [db, conf]);
  const years = useMemo(() => [...new Set(db.map((p) => p.year))].sort(), [db]);
  const list = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return db.filter((p) => (pos === 'ALL' || p.pos === pos) && (conf === 'ALL' || p.conf === conf) && (school === 'ALL' || p.school === school)
      && (year === 'ALL' || String(p.year) === String(year)) && (p.rank <= maxRank || maxRank >= 500)
      && (!qq || p.name.toLowerCase().includes(qq) || p.school.toLowerCase().includes(qq))).sort((a, b) => a.rank - b.rank);
  }, [db, q, pos, conf, school, year, maxRank]);
  const sel = (v, set, opts) => (
    <select value={v} onChange={(e) => set(e.target.value)} className={inputCls} style={inputStyle}>
      <option value="ALL">All</option>{opts.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );
  const exportJson = () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'draft-war-room-db.json'; a.click();
  };
  return (
    <div className="flex h-full flex-col gap-3">
      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search prospects or schools…" className={`${inputCls} pl-9`} style={inputStyle} />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Field label="Position">{sel(pos, setPos, POS_LIST)}</Field>
        <Field label="Conference">{sel(conf, (v) => { setConf(v); setSchool('ALL'); }, confs)}</Field>
        <Field label="School">{sel(school, setSchool, schools)}</Field>
        <Field label="Draft Class">{sel(year, setYear, years)}</Field>
        <Field label={`Big Board ≤ ${maxRank >= 500 ? 'Any' : maxRank}`}>
          <input type="range" min={5} max={500} step={5} value={maxRank} onChange={(e) => setMaxRank(+e.target.value)} className="mt-2" style={{ accentColor: 'var(--accent)' }} />
        </Field>
      </div>
      <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
        <span className="tabular-nums">{list.length} of {db.length} prospects</span>
        <div className="flex gap-2">
          <button onClick={exportJson} className="inline-flex items-center gap-1 hover:underline"><Download size={12} /> Export DB</button>
          <button onClick={() => { if (window.confirm('Reset to the built-in 2027 database? Your imports will be removed.')) { setDb(starterDb()); notify('Database reset to the latest built-in data'); } }} className="inline-flex items-center gap-1 hover:underline"><RefreshCw size={12} /> Reset</button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto rounded-xl" style={{ border: '1px solid var(--line)' }}>
        {list.map((p) => {
          const isHero = p.id === heroId; const inCmp = peerIds.includes(p.id);
          return (
            <div key={p.id} className="flex items-center gap-3 px-3 py-2" style={{ borderBottom: '1px solid var(--line)' }}>
              <div className="w-8 text-right text-sm font-black tabular-nums" style={{ color: 'var(--accent)' }}>{p.rank < 900 ? p.rank : '—'}</div>
              <PosChip pos={p.pos} />
              <div className="min-w-0 flex-1">
                <div onClick={() => onOpen?.(p.id)} className="cursor-pointer truncate text-sm font-bold hover:underline">{p.name} {p.src === 'cfbd' && <span className="ml-1 text-[9px] font-black uppercase" style={{ color: '#34D399' }}>CFBD</span>}</div>
                <div className="truncate text-[10px] uppercase tracking-wide" style={{ color: 'var(--muted)' }}>{p.school} · {p.conf} · {p.year} · {fmtHt(p.ht)} {p.wt || ''}</div>
              </div>
              <button title="Crown #1" onClick={() => onCrown(p.id)} className="rounded-md p-1.5" style={isHero ? { background: 'var(--accent)', color: 'var(--accentText)' } : { border: '1px solid var(--line)', color: 'var(--muted)' }}><Crown size={13} /></button>
              <button title="Add to / remove from my big board" onClick={() => onToggleBoard(p.id)} className="rounded-md p-1.5" style={boardIds.includes(p.id) ? { color: '#34D399', border: '1px solid #34D399' } : { border: '1px solid var(--line)', color: 'var(--muted)' }}><ListOrdered size={13} /></button>
              <button title="Compare" disabled={isHero} onClick={() => onAddPeer(p.id)} className="rounded-md p-1.5 disabled:opacity-30" style={{ border: `1px solid ${inCmp ? 'var(--accent)' : 'var(--line)'}`, color: inCmp ? 'var(--accent)' : 'var(--muted)' }}>{inCmp ? <Check size={13} /> : <Users size={13} />}</button>
              <button title="Delete" disabled={isHero} onClick={() => setDb((d) => d.filter((x) => x.id !== p.id))} className="rounded-md p-1.5 disabled:opacity-30" style={{ border: '1px solid var(--line)', color: 'var(--muted)' }}><Trash2 size={13} /></button>
            </div>
          );
        })}
        {!list.length && <div className="p-8 text-center text-sm" style={{ color: 'var(--muted)' }}>No prospects match these filters.</div>}
      </div>
    </div>
  );
}

const SAMPLE_CSV = `name,pos,school,conf,year,rank,ht,wt,cls,arm,tags,rec,recYds,ypr,recTD
Example Receiver,WR,Sample State,Big 12,2027,40,6-1,195,Jr,31.5,Route Runner|Hands|Slot,71,1012,14.3,8`;

/** Paste any analyst's ranked list (e.g. Brugler's top 100) → update consensus ranks and/or create a board. */
function RankPaste({ db, setDb, notify, onNewBoard }) {
  const [text, setText] = useState('');
  const [label, setLabel] = useState('Brugler');
  const [setRanks, setSetRanks] = useState(false);
  const [makeBoard, setMakeBoard] = useState(true);
  const rows = useMemo(() => parseRankList(text), [text]);
  const byName = useMemo(() => new Map(db.map((p) => [normName(p.name), p])), [db]);
  const matched = rows.filter((r) => byName.has(normName(r.name)));
  const addable = rows.filter((r) => !byName.has(normName(r.name)) && r.pos);
  const skipped = rows.length - matched.length - addable.length;
  const apply = () => {
    if (!rows.length) return notify('Paste a ranked list first');
    const src = (label || 'My List').trim().slice(0, 14);
    const fresh = addable.map((r) => ({ ...normalizeProspect({ name: r.name, pos: r.pos, school: r.school, rank: setRanks ? r.rank : undefined, src: 'manual' }), ranks: { [src]: r.rank } }));
    const rankOf = new Map(rows.map((r) => [normName(r.name), r.rank]));
    setDb((d) => {
      // every pasted list is kept as its own rank source on each player (e.g. "Brugler #4")
      const next = d.map((p) => {
        if (!rankOf.has(normName(p.name))) return p;
        const r = rankOf.get(normName(p.name));
        return { ...p, ranks: { ...(p.ranks || {}), [src]: r }, ...(setRanks ? { rank: r } : {}) };
      });
      return mergeInto(next, fresh);
    });
    if (makeBoard) {
      const ids = [...rows].sort((a, b) => a.rank - b.rank).map((r) => (byName.get(normName(r.name)) || fresh.find((f) => normName(f.name) === normName(r.name)))?.id).filter(Boolean);
      onNewBoard(`${label || 'Imported'} Board`, ids);
    }
    notify(`${matched.length} ranked · ${fresh.length} added${skipped ? ` · ${skipped} skipped (no position)` : ''}`);
  };
  return (
    <div className="flex h-full flex-col gap-3">
      <div className="rounded-xl p-3 text-xs leading-relaxed" style={{ background: 'var(--surface2)', color: 'var(--muted)', border: '1px solid var(--line)' }}>
        <b style={{ color: 'var(--text)' }}>Paste any big board</b> — Dane Brugler’s, PlayerProfiler’s, your own notes — one player per line. Copy it straight from the article or a spreadsheet. Accepted:
        <div className="mt-1 font-mono text-[10px]" style={{ color: 'var(--text)' }}>1. Jeremiah Smith, WR, Ohio State<br />2) Arch Manning - QB - Texas<br />3 Dante Moore QB Oregon</div>
        Players already in your database get matched by name. New names are added when the line includes a position.
      </div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="1. Jeremiah Smith, WR, Ohio State" className={`${inputCls} min-h-[160px] flex-1 font-mono text-xs`} style={inputStyle} />
      {rows.length > 0 && (
        <div className="flex flex-wrap gap-3 text-[11px] font-bold uppercase tracking-wider tabular-nums">
          <span style={{ color: '#34D399' }}>{matched.length} matched</span>
          <span style={{ color: 'var(--accent)' }}>{addable.length} new</span>
          {skipped > 0 && <span style={{ color: '#F87171' }}>{skipped} need a position</span>}
        </div>
      )}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className="flex items-center gap-2 text-xs font-bold uppercase" style={{ color: 'var(--muted)' }}><input type="checkbox" checked={setRanks} onChange={(e) => setSetRanks(e.target.checked)} style={{ accentColor: 'var(--accent)' }} /> Also overwrite consensus ranks</label>
        <label className="flex items-center gap-2 text-xs font-bold uppercase" style={{ color: 'var(--muted)' }}><input type="checkbox" checked={makeBoard} onChange={(e) => setMakeBoard(e.target.checked)} style={{ accentColor: 'var(--accent)' }} /> Also save it as a board</label>
        <div className="sm:col-span-2"><Field label="Source name (shows on each player, e.g. Brugler #4)"><input value={label} onChange={(e) => setLabel(e.target.value)} className={inputCls} style={inputStyle} /></Field></div>
      </div>
      <div><Btn gold onClick={apply}><ListOrdered size={14} /> Apply Rankings</Btn></div>
    </div>
  );
}

function BulkImport({ setDb, notify }) {
  const [text, setText] = useState(''); const [replace, setReplace] = useState(false); const [err, setErr] = useState('');
  const run = () => {
    setErr('');
    try {
      const rows = parseImport(text);
      if (!rows.length) { setErr('No prospects found. Each row/object needs at least a "name".'); return; }
      setDb((d) => (replace ? rows : mergeInto(d, rows)));
      notify(`${replace ? 'Loaded' : 'Merged'} ${rows.length} prospect${rows.length > 1 ? 's' : ''}`); setText('');
    } catch (e) { setErr(`Parse error: ${e.message}`); }
  };
  const onFile = (e) => { const f = e.target.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = () => setText(String(r.result)); r.readAsText(f); };
  return (
    <div className="flex h-full flex-col gap-3">
      <div className="rounded-xl p-3 text-xs leading-relaxed" style={{ background: 'var(--surface2)', color: 'var(--muted)', border: '1px solid var(--line)' }}>
        <b style={{ color: 'var(--text)' }}>JSON</b> (array of objects) or <b style={{ color: 'var(--text)' }}>CSV</b> with a header row. Base fields: <code>name, pos, school, conf, year, rank, ht (6-3), wt, cls, throws, hand, arm, color, tags (a|b|c)</code>. Every other numeric column becomes a stat. Stat keys by position:
        <div className="mt-1 grid grid-cols-1 gap-0.5 font-mono text-[10px] sm:grid-cols-2">
          {POS_LIST.map((p) => <div key={p}><b style={{ color: 'var(--accent)' }}>{p}</b>: {inputKeysFor(p).join(', ')}</div>)}
        </div>
        Same <code>name</code> merges into the existing prospect (great for stat updates).
      </div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste JSON or CSV here…" className={`${inputCls} min-h-[180px] flex-1 font-mono text-xs`} style={inputStyle} />
      {err && <div className="text-xs font-bold text-red-400">{err}</div>}
      <div className="flex flex-wrap items-center gap-2">
        <Btn gold onClick={run}><Upload size={14} /> Import</Btn>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold uppercase tracking-wider" style={{ border: '1px solid var(--line)' }}>
          <FileJson size={14} /> Upload File<input type="file" accept=".json,.csv,.txt" onChange={onFile} className="hidden" />
        </label>
        <Btn onClick={() => setText(SAMPLE_CSV)}>Sample CSV</Btn>
        <label className="ml-auto flex items-center gap-2 text-xs font-bold uppercase" style={{ color: 'var(--muted)' }}>
          <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} style={{ accentColor: 'var(--accent)' }} /> Replace entire DB
        </label>
      </div>
    </div>
  );
}

function QuickAdd({ setDb, notify, onCrown }) {
  const blank = { name: '', pos: 'QB', school: '', conf: '', year: 2027, rank: '', ht: '', wt: '', cls: 'Jr', throws: 'R', hand: '', arm: '', color: '#F5B82E', tags: '', stats: {} };
  const [f, setF] = useState(blank);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = (crown) => {
    if (!f.name.trim()) return notify('Name is required');
    const p = normalizeProspect({ ...f, src: 'manual', stats: f.stats });
    setDb((d) => mergeInto(d, [p])); notify(`Added ${p.name}`);
    if (crown) onCrown(p.id);
    setF({ ...blank, pos: f.pos });
  };
  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="col-span-2"><Field label="Name"><input value={f.name} onChange={set('name')} className={inputCls} style={inputStyle} /></Field></div>
        <Field label="Position"><select value={f.pos} onChange={(e) => setF((x) => ({ ...x, pos: e.target.value, stats: {} }))} className={inputCls} style={inputStyle}>{POS_LIST.map((p) => <option key={p}>{p}</option>)}</select></Field>
        <Field label="Big Board Rank"><input type="number" value={f.rank} onChange={set('rank')} className={inputCls} style={inputStyle} /></Field>
        <Field label="School"><input value={f.school} onChange={set('school')} className={inputCls} style={inputStyle} /></Field>
        <Field label="Conference"><input value={f.conf} onChange={set('conf')} className={inputCls} style={inputStyle} /></Field>
        <Field label="Draft Class"><input type="number" value={f.year} onChange={set('year')} className={inputCls} style={inputStyle} /></Field>
        <Field label="Class (Jr, RS So…)"><input value={f.cls} onChange={set('cls')} className={inputCls} style={inputStyle} /></Field>
        <Field label="Height (6-3)"><input value={f.ht} onChange={set('ht')} className={inputCls} style={inputStyle} /></Field>
        <Field label="Weight"><input type="number" value={f.wt} onChange={set('wt')} className={inputCls} style={inputStyle} /></Field>
        {f.pos === 'QB' ? (<>
          <Field label="Hand (in)"><input type="number" step="0.125" value={f.hand} onChange={set('hand')} className={inputCls} style={inputStyle} /></Field>
          <Field label="Throws"><select value={f.throws} onChange={set('throws')} className={inputCls} style={inputStyle}><option>R</option><option>L</option></select></Field>
        </>) : (
          <Field label="Arm (in)"><input type="number" step="0.125" value={f.arm} onChange={set('arm')} className={inputCls} style={inputStyle} /></Field>
        )}
        <Field label="ESPN ID (optional)"><input value={f.espnId || ''} onChange={set('espnId')} placeholder="from espn.com URL" className={inputCls} style={inputStyle} /></Field>
        <Field label="Team Color"><input type="color" value={f.color} onChange={set('color')} className="h-9 w-full rounded-lg" style={inputStyle} /></Field>
        <div className="col-span-2 sm:col-span-3"><Field label="Scouting Tags (a | b | c)"><input value={f.tags} onChange={set('tags')} placeholder="Arm Talent | Processor | Mobility" className={inputCls} style={inputStyle} /></Field></div>
      </div>
      <div className="text-[10px] font-black uppercase tracking-[0.2em]" style={{ color: 'var(--accent)' }}>{SCHEMAS[f.pos].name} Stats</div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {inputKeysFor(f.pos).map((k) => (
          <Field key={k} label={statLabel(k)}>
            <input type="number" step="any" value={f.stats[k] ?? ''} onChange={(e) => setF((x) => ({ ...x, stats: { ...x.stats, [k]: e.target.value } }))} className={inputCls} style={inputStyle} />
          </Field>
        ))}
      </div>
      <div className="flex gap-2 pt-1">
        <Btn gold onClick={() => save(false)}><Plus size={14} /> Add Prospect</Btn>
        <Btn onClick={() => save(true)}><Crown size={14} /> Add & Crown #1</Btn>
      </div>
    </div>
  );
}

/** Live data hook: CollegeFootballData API (needs free key) or any JSON URL; local DB is always the fallback. */
function useLiveData(setDb, notify) {
  const [status, setStatus] = useState({ busy: false, log: [] });
  const log = (m) => setStatus((s) => ({ ...s, log: [m, ...s.log].slice(0, 30) }));
  const syncCFBD = useCallback(async ({ apiKey, year, teams, db }) => {
    if (!apiKey) { notify('Add a CFBD API key first'); return false; }
    setStatus((s) => ({ ...s, busy: true }));
    try {
      for (const team of teams) {
        try {
          const r = await fetch(`https://api.collegefootballdata.com/stats/player/season?year=${year}&team=${encodeURIComponent(team)}`, { headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' } });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          const rows = await r.json();
          const byPlayer = {};
          for (const row of rows) {
            const key = CFBD_MAP[row.category]?.[row.statType]; if (!key) continue;
            let v = Number(row.stat); if (key === 'cmpPct' && v <= 1) v = Math.round(v * 1000) / 10;
            (byPlayer[normName(row.player)] ||= {})[key] = v;
          }
          setDb((d) => d.map((p) => {
            if (p.school !== team) return p;
            const s = byPlayer[normName(p.name)]; if (!s) return p;
            const stats = { ...p.stats, ...s };
            if (stats.rec && stats.recYds && !s.ypr) stats.ypr = Math.round((stats.recYds / stats.rec) * 10) / 10;
            return { ...p, stats, src: 'cfbd' };
          }));
          log(`✓ ${team}: ${Object.keys(byPlayer).length} players found`);
        } catch (e) { log(`✗ ${team}: ${e.message} — kept local data`); }
      }
      notify(`CFBD sync finished`);
      return true;
    } finally { setStatus((s) => ({ ...s, busy: false })); }
  }, [setDb, notify]);
  const fetchUrl = useCallback(async (url) => {
    setStatus((s) => ({ ...s, busy: true }));
    try {
      const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const rows = parseImport(await r.text());
      if (!rows.length) throw new Error('No prospects in response');
      setDb((d) => mergeInto(d, rows.map((p) => ({ ...p, src: 'url' }))));
      log(`✓ Loaded ${rows.length} prospects from URL`); notify(`Loaded ${rows.length} prospects`); return true;
    } catch (e) { log(`✗ URL fetch failed: ${e.message} — using local database`); notify('Live fetch failed — using local DB'); return false; }
    finally { setStatus((s) => ({ ...s, busy: false })); }
  }, [setDb, notify]);
  const syncESPN = useCallback(async ({ year, players }) => {
    setStatus((s) => ({ ...s, busy: true }));
    let ok = 0;
    try {
      for (const p of players) {
        try {
          let id = p.espnId;
          if (!id) {
            const r = await fetch(`${ESPN_BASE}/search?query=${encodeURIComponent(p.name)}&limit=10&type=player`);
            if (!r.ok) throw new Error(`search HTTP ${r.status}`);
            const j = await r.json();
            const items = (j.items || j.results?.flatMap((x) => x.contents || []) || []);
            const hit = items.find((it) => /college-football|~l:23~/.test(JSON.stringify(it)) && normName(it.displayName || it.name || '') === normName(p.name))
              || items.find((it) => /college-football|~l:23~/.test(JSON.stringify(it)));
            id = hit?.id || String(hit?.uid || '').match(/a:(\d+)/)?.[1];
            if (!id) throw new Error('not found on ESPN — add their ESPN ID in Quick Add');
          }
          const [sr, br] = await Promise.all([
            fetch(`${ESPN_BASE}/sports/football/college-football/athletes/${id}/stats`),
            fetch(`${ESPN_BASE}/sports/football/college-football/athletes/${id}`),
          ]);
          if (!sr.ok) throw new Error(`stats HTTP ${sr.status}`);
          const stats = parseEspnStats(await sr.json(), year);
          const bio = br.ok ? (await br.json())?.athlete : null;
          if (!Object.keys(stats).length) throw new Error(`no ${year} stats yet`);
          setDb((d) => d.map((x) => (x.id !== p.id ? x : {
            ...x, espnId: String(id), src: 'espn', stats: { ...x.stats, ...stats },
            ht: x.ht || numOf(bio?.height) || x.ht, wt: x.wt || numOf(bio?.weight) || x.wt,
          })));
          ok++; log(`✓ ${p.name}: ${Object.keys(stats).length} stats`);
        } catch (e) { log(`✗ ${p.name}: ${e.message} — kept local data`); }
      }
      notify(`ESPN sync: ${ok}/${players.length} updated`);
    } catch (e) {
      log(`✗ ESPN unreachable (${e.message}) — using local database`); notify('ESPN unreachable — using local DB');
    } finally { setStatus((s) => ({ ...s, busy: false })); }
  }, [setDb, notify]);
  return { status, syncCFBD, fetchUrl, syncESPN };
}

function LivePanel({ db, live, settings, setSettings, boardIds = [] }) {
  const teams = useMemo(() => [...new Set(db.map((p) => p.school))].filter((t) => t && t !== '—').sort(), [db]);
  const [team, setTeam] = useState('ALL');
  const [scope, setScope] = useState('board');
  const espnPlayers = scope === 'board' ? db.filter((p) => boardIds.includes(p.id)) : db;
  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto">
      <div className="text-[11px] font-black uppercase tracking-[0.2em]" style={{ color: 'var(--accent)' }}>① ESPN · free, no key</div>
      <div className="rounded-xl p-3 text-xs leading-relaxed" style={{ background: 'var(--surface2)', color: 'var(--muted)', border: '1px solid var(--line)' }}>
        <Info size={12} className="mr-1 inline" />Looks up each prospect on ESPN’s public college-football stats feed (the same data espn.com uses) and fills in their season box-score stats. It’s unofficial, so if ESPN blocks a request or can’t find a name, that player keeps their local data. Tip: add a player’s ESPN ID (the number in their espn.com player URL) in Quick Add for an exact match.
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Field label="Season"><input type="number" value={settings.year} onChange={(e) => setSettings((s) => ({ ...s, year: e.target.value }))} className={inputCls} style={inputStyle} /></Field>
        <Field label="Who to sync"><select value={scope} onChange={(e) => setScope(e.target.value)} className={inputCls} style={inputStyle}><option value="board">My Big Board ({boardIds.length})</option><option value="all">Entire database ({db.length})</option></select></Field>
        <div className="flex items-end"><Btn gold disabled={live.status.busy || !espnPlayers.length} onClick={() => live.syncESPN({ year: settings.year, players: espnPlayers })} className="w-full justify-center"><Wifi size={14} /> {live.status.busy ? 'Syncing…' : 'Sync from ESPN'}</Btn></div>
      </div>
      <div className="mt-2 text-[11px] font-black uppercase tracking-[0.2em]" style={{ color: 'var(--accent)' }}>② CollegeFootballData · free key</div>
      <div className="rounded-xl p-3 text-xs leading-relaxed" style={{ background: 'var(--surface2)', color: 'var(--muted)', border: '1px solid var(--line)' }}>
        <Info size={12} className="mr-1 inline" />Pulls season stats from the <b style={{ color: 'var(--text)' }}>CollegeFootballData.com</b> API (free key at collegefootballdata.com/key) and merges them into prospects by name + school. Measurables, ranks and line/coverage charting stats (pressures allowed, comp % allowed) aren’t in CFBD — keep those from your own import. Any failure falls back to the local database.
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="sm:col-span-3"><Field label="CFBD API Key"><input type="password" value={settings.apiKey} onChange={(e) => setSettings((s) => ({ ...s, apiKey: e.target.value }))} placeholder="Bearer key" className={inputCls} style={inputStyle} /></Field></div>
        <div className="sm:col-span-2"><Field label="Team(s) to sync"><select value={team} onChange={(e) => setTeam(e.target.value)} className={inputCls} style={inputStyle}><option value="ALL">All {teams.length} schools in database</option>{teams.map((t) => <option key={t}>{t}</option>)}</select></Field></div>
        <div className="flex items-end"><Btn gold disabled={live.status.busy} onClick={() => live.syncCFBD({ apiKey: settings.apiKey, year: settings.year, teams: team === 'ALL' ? teams : [team], db })} className="w-full justify-center"><Wifi size={14} /> {live.status.busy ? 'Syncing…' : 'Sync Stats'}</Btn></div>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="sm:col-span-2"><Field label="③ Or: your own JSON / CSV URL (e.g. a published Google Sheet CSV)"><input value={settings.url} onChange={(e) => setSettings((s) => ({ ...s, url: e.target.value }))} placeholder="https://…/prospects.json" className={inputCls} style={inputStyle} /></Field></div>
        <div className="flex items-end"><Btn disabled={live.status.busy || !settings.url} onClick={() => live.fetchUrl(settings.url)} className="w-full justify-center"><Link2 size={14} /> Fetch URL</Btn></div>
      </div>
      <label className="flex items-center gap-2 text-xs font-bold uppercase" style={{ color: 'var(--muted)' }}>
        <input type="checkbox" checked={settings.autoUrl} onChange={(e) => setSettings((s) => ({ ...s, autoUrl: e.target.checked }))} style={{ accentColor: 'var(--accent)' }} /> Auto-fetch URL on app load
      </label>
      <div className="min-h-[90px] flex-1 overflow-y-auto rounded-xl p-3 font-mono text-[11px]" style={{ background: 'var(--surface2)', border: '1px solid var(--line)', color: 'var(--muted)' }}>
        {live.status.log.length ? live.status.log.map((l, i) => <div key={i}>{l}</div>) : 'Sync log will appear here.'}
      </div>
    </div>
  );
}

function DatabaseDrawer({ open, tab, setTab, onClose, ...rest }) {
  if (!open) return null;
  const tabs = [['db', 'Explorer', Database], ['ranks', 'Paste Rankings', ListOrdered], ['import', 'Bulk Import', Upload], ['add', 'Quick Add', Plus], ['live', 'Live Data', Wifi]];
  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-end" style={{ background: 'rgba(0,0,0,0.55)' }} onClick={onClose}>
      <div className="flex h-full w-full max-w-3xl flex-col gap-3 p-4 shadow-2xl" style={{ background: 'var(--bg)', borderLeft: '1px solid var(--line)' }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-lg font-black uppercase italic tracking-[0.12em]"><Database size={18} style={{ color: 'var(--accent)' }} /> Prospect Database</div>
          <button onClick={onClose} className="rounded-lg p-2" style={{ border: '1px solid var(--line)' }}><X size={16} /></button>
        </div>
        <div className="flex gap-1 overflow-x-auto">
          {tabs.map(([k, l, I]) => <Btn key={k} active={tab === k} onClick={() => setTab(k)}><I size={13} />{l}</Btn>)}
        </div>
        <div className="min-h-0 flex-1">
          {tab === 'db' && <Explorer {...rest} />}
          {tab === 'ranks' && <RankPaste db={rest.db} setDb={rest.setDb} notify={rest.notify} onNewBoard={rest.onNewBoard} />}
          {tab === 'import' && <BulkImport setDb={rest.setDb} notify={rest.notify} />}
          {tab === 'add' && <QuickAdd setDb={rest.setDb} notify={rest.notify} onCrown={rest.onCrown} />}
          {tab === 'live' && <LivePanel db={rest.db} live={rest.live} settings={rest.liveSettings} setSettings={rest.setLiveSettings} boardIds={rest.boardIds} />}
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── 10b. CARD STUDIO (X share cards) ─────────────────────────
   1600×900 (16:9) — X shows 16:9 images uncropped in the feed. Big type so it reads at phone size.
   Every card carries the brand credit + a "Make yours" link that reopens the same card in the app. */
const BRAND = 'Draft War Room by @Zach_Engel98';
const PUBLIC_URL = 'https://zachdree.github.io/nfl-draft-war-room/';
const siteUrl = () => (typeof location !== 'undefined' && /^https?:$/.test(location.protocol) ? `${location.origin}${location.pathname}` : PUBLIC_URL);
const prettyUrl = (u) => u.replace(/^https?:\/\//, '').replace(/\/$/, '');
function cardLink(type, ids) {
  const u = new URL(siteUrl()); u.searchParams.set('card', type); u.searchParams.set('p', ids.filter(Boolean).join(','));
  return u.toString();
}
const CARD_TYPES = [['comp', 'Comp Card'], ['style', 'Style Card'], ['take', 'Hot Take'], ['board', 'Top 10']];
const COMP_B = '#34D399';

function topStyles(cohorts, p, k = 3) {
  return (STYLE[p.pos] || []).map(([key, name]) => ({ key, name, v: fmtVal(p, key), pc: percentile(cohorts, p, key) }))
    .filter((x) => x.pc != null && !STAT_DEFS[x.key]?.rank).sort((a, b) => b.pc - a.pc).slice(0, k);
}
function boardTakes(board, byId) {
  return board.ids.slice(0, 32).map((id, i) => ({ p: byId[id], mine: i + 1 })).filter((x) => x.p && x.p.rank < 900)
    .map((x) => ({ ...x, d: x.p.rank - x.mine })).filter((x) => x.d !== 0).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 5);
}
function autoCard(type, { a, b, cohorts, board, byId, close }) {
  if (type === 'comp' && a && b) {
    if (b.hist) return [close ? `${a.name}'s 2026 looks like ${b.name}'s ${b.season}` : `${a.name}'s 2026 vs ${b.name}'s ${b.season}`, `${b.name} went #${b.pick} in ${b.year} · NFL: ${b.nfl?.st ?? 0} seasons as a starter${b.nfl?.pb ? ` · ${b.nfl.pb} Pro Bowl${b.nfl.pb > 1 ? 's' : ''}` : ''}`];
    return [`${lastName(a.name)} vs ${lastName(b.name)}: who's the real ${a.pos}1?`, `2026 style profiles vs ${cohorts[a.pos]?.n || 0} ${a.pos}s in the 2027 class`];
  }
  if (type === 'style' && a) {
    const arch = archetype(cohorts, a); const t = topStyles(cohorts, a);
    return [`${a.name}: ${arch?.name || SCHEMAS[a.pos].name}`, t.map((x) => `${ordinal(x.pc)} pct ${x.name}`).join(' · ')];
  }
  if (type === 'take' && a) {
    const t = boardTakes(board, byId)[0];
    return [`My #1 is ${a.name}`, a.rank < 900 ? (a.rank === 1 ? (t ? 'Consensus agrees. Here’s where I don’t.' : 'Consensus agrees, and the numbers back it up.') : `Consensus has him #${a.rank}. Here’s where else I break from the pack.`) : (t ? 'Here’s where I break from consensus.' : 'My board, my rules.')];
  }
  if (type === 'board') return [`My 2027 NFL Draft Top 10`, board.name];
  return ['2027 NFL Draft', ''];
}

const CardFrame = React.forwardRef(function CardFrame({ headline, sub, tag, maker, link, children }, ref) {
  const hl = headline.length > 46 ? 50 : headline.length > 34 ? 58 : 68;
  return (
    <div ref={ref} className="relative flex flex-col overflow-hidden" style={{ width: 1600, height: 900, background: 'var(--bg)', color: 'var(--text)', fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' }}>
      <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(1100px 520px at 12% -12%, color-mix(in srgb, var(--accent) 20%, transparent), transparent 70%)' }} />
      <div className="relative flex items-start justify-between gap-8 px-14 pt-11">
        <div className="min-w-0">
          <div className="font-black uppercase tracking-[0.3em]" style={{ color: 'var(--accent)', fontSize: 20 }}>2027 NFL Draft · {tag}</div>
          <div className="mt-2 font-black uppercase italic leading-[0.98] tracking-tight" style={{ fontSize: hl }}>{headline}</div>
          {sub && <div className="mt-3 font-bold" style={{ color: 'var(--muted)', fontSize: 26 }}>{sub}</div>}
        </div>
        <div className="mt-2 h-10 w-56 shrink-0" style={{ background: 'repeating-linear-gradient(115deg, var(--accent) 0 8px, transparent 8px 18px)', opacity: 0.6 }} />
      </div>
      <div className="relative min-h-0 flex-1 px-14 pb-5 pt-6">{children}</div>
      <div className="relative flex items-center justify-between px-14" style={{ height: 76, background: 'var(--surface)', borderTop: '2px solid var(--accent)' }}>
        <div className="whitespace-nowrap font-black uppercase tracking-[0.12em]" style={{ fontSize: 20 }}>
          {maker ? <span style={{ color: 'var(--accent)' }}>{maker.startsWith('@') ? maker : `@${maker}`} · </span> : null}{BRAND}
        </div>
        <div className="whitespace-nowrap font-black uppercase tracking-[0.12em]" style={{ fontSize: 20, color: 'var(--accent)' }}>Make yours → {prettyUrl(siteUrl())}</div>
      </div>
    </div>
  );
});

function CardRadar({ a, b, cohorts, db }) {
  const players = b ? [a, b] : [a];
  const metrics = buildMetrics('same', players, db, cohorts, 'radar');
  return (
    <RadarChart maxH={560}
      axes={metrics.map((m) => ({ key: m.key, short: m.short, stat: m.stat, heroVal: m.values[0].v, lower: !!m.sub && m.sub.startsWith('Lower') }))}
      series={players.map((p, i) => ({ name: p.id, color: i === 0 ? 'var(--accent)' : COMP_B, hero: i === 0, lit: i === 1, values: metrics.map((m) => m.values[i].n) }))} />
  );
}

function CompBody({ a, b, cohorts, db }) {
  const metrics = buildMetrics('same', [a, b], db, cohorts, 'radar');
  const who = (p, color) => (
    <div className="flex items-center gap-4">
      <div className="h-14 w-3 rounded-full" style={{ background: color }} />
      <div className="min-w-0">
        <div className="truncate font-black uppercase italic leading-none" style={{ fontSize: 40 }}>{p.name}</div>
        <div className="mt-1 font-bold uppercase tracking-wider" style={{ fontSize: 18, color: 'var(--muted)' }}>{p.hist ? `${p.school} · ${p.season} season · ${p.year} #${p.pick}` : `${p.school} · 2026 season · ${rankTxt(p) === '—' ? 'unranked' : `consensus ${rankTxt(p)}`}`}</div>
      </div>
    </div>
  );
  return (
    <div className="grid h-full grid-cols-[1fr_1.05fr] items-center gap-10">
      <CardRadar a={a} b={b} cohorts={cohorts} db={db} />
      <div className="flex flex-col gap-5">
        {who(a, 'var(--accent)')}{who(b, COMP_B)}
        <div className="mt-1 overflow-hidden rounded-2xl" style={{ background: 'var(--surface)', border: '1px solid var(--line)' }}>
          {metrics.map((m) => {
            const [x, y] = m.values; const aw = x.n > y.n + 1e-9, bw = y.n > x.n + 1e-9;
            return (
              <div key={m.key} className="grid grid-cols-[1fr_auto_auto] items-center gap-6 px-6 py-[9px]" style={{ borderBottom: '1px solid var(--line)' }}>
                <div><span className="font-black uppercase tracking-wider" style={{ fontSize: 20 }}>{m.short}</span> <span className="font-bold uppercase" style={{ fontSize: 14, color: 'var(--muted)' }}>{m.stat}</span></div>
                <div className="w-28 text-right font-black tabular-nums" style={{ fontSize: 28, color: aw ? 'var(--accent)' : 'var(--text)', opacity: bw ? 0.55 : 1 }}>{x.v}</div>
                <div className="w-28 text-right font-black tabular-nums" style={{ fontSize: 28, color: bw ? COMP_B : 'var(--text)', opacity: aw ? 0.55 : 1 }}>{y.v}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function StyleBody({ a, cohorts, db, thr }) {
  const arch = archetype(cohorts, a); const bo = breakout(a, thr); const t = topStyles(cohorts, a);
  return (
    <div className="grid h-full grid-cols-[1fr_1fr] items-center gap-8">
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-xl px-4 py-2 font-black uppercase tracking-wider" style={{ fontSize: 22, background: 'var(--accent)', color: 'var(--accentText)' }}>{a.pos} · {a.school}</span>
          {bo?.yr && <span className="rounded-xl px-4 py-2 font-black uppercase tracking-wider" style={{ fontSize: 22, border: '2px solid #34D399', color: '#34D399' }}>Breakout Yr {bo.yr}</span>}
          {a.rank < 900 && <span className="rounded-xl px-4 py-2 font-black uppercase tracking-wider" style={{ fontSize: 22, border: '2px solid var(--line)', color: 'var(--muted)' }}>Consensus #{a.rank}</span>}
        </div>
        <div className="grid grid-cols-3 gap-4">
          {t.map((x) => (
            <div key={x.key} className="rounded-2xl p-5" style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderTop: '4px solid var(--accent)' }}>
              <div className="font-black uppercase tracking-wider" style={{ fontSize: 20 }}>{x.name}</div>
              <div className="my-2 font-black tabular-nums leading-none" style={{ fontSize: 52 }}>{x.v}</div>
              <div className="font-black uppercase" style={{ fontSize: 18, color: 'var(--accent)' }}>{ordinal(x.pc)} pct</div>
              <div className="font-bold uppercase" style={{ fontSize: 13, color: 'var(--muted)' }}>{statLabel(x.key)}</div>
            </div>
          ))}
        </div>
        {arch && <div className="font-bold" style={{ fontSize: 18, color: 'var(--muted)' }}>Archetype rule: {arch.rule}. Percentiles vs {cohorts[a.pos]?.n || 0} {a.pos}s in the 2027 class.</div>}
      </div>
      <CardRadar a={a} cohorts={cohorts} db={db} />
    </div>
  );
}

function TakeBody({ a, board, byId, cohorts }) {
  const takes = boardTakes(board, byId); const arch = archetype(cohorts, a);
  return (
    <div className="grid h-full grid-cols-[0.9fr_1.1fr] gap-10">
      <div className="flex flex-col justify-center rounded-3xl p-8" style={{ background: 'var(--surface)', border: '2px solid var(--accent)' }}>
        <div className="font-black uppercase tracking-[0.25em]" style={{ fontSize: 20, color: 'var(--accent)' }}>My #1 overall</div>
        <div className="mt-2 font-black uppercase italic leading-none" style={{ fontSize: 64 }}>{a.name}</div>
        <div className="mt-3 font-bold uppercase tracking-wider" style={{ fontSize: 22, color: 'var(--muted)' }}>{a.pos} · {a.school}{arch ? ` · ${arch.name}` : ''}</div>
        <div className="mt-6 font-black tabular-nums" style={{ fontSize: 30 }}>Consensus: {a.rank < 900 ? `#${a.rank}` : 'unranked'}</div>
      </div>
      <div className="flex flex-col justify-center gap-3">
        <div className="font-black uppercase tracking-[0.2em]" style={{ fontSize: 20, color: 'var(--muted)' }}>Where I break from consensus</div>
        {takes.length === 0 && (
          <>
            <div className="font-black uppercase tracking-[0.2em]" style={{ fontSize: 20, color: 'var(--accent)', marginTop: -8 }}>Why he’s my #1:</div>
            {topStyles(cohorts, a).map((x) => (
              <div key={x.key} className="flex items-center gap-5 rounded-2xl px-6 py-4" style={{ background: 'var(--surface)', border: '1px solid var(--line)' }}>
                <div className="w-40 font-black tabular-nums leading-none" style={{ fontSize: 46 }}>{x.v}</div>
                <div className="flex-1"><div className="font-black uppercase" style={{ fontSize: 28 }}>{x.name}</div><div className="font-bold uppercase" style={{ fontSize: 15, color: 'var(--muted)' }}>{statLabel(x.key)}</div></div>
                <div className="font-black uppercase" style={{ fontSize: 24, color: 'var(--accent)' }}>{ordinal(x.pc)} pct</div>
              </div>
            ))}
          </>
        )}
        {takes.map(({ p, mine, d }) => (
          <div key={p.id} className="flex items-center gap-5 rounded-2xl px-6 py-3" style={{ background: 'var(--surface)', border: '1px solid var(--line)' }}>
            <div className="w-24 text-center font-black tabular-nums leading-none" style={{ fontSize: 44, color: d > 0 ? '#34D399' : '#F87171' }}>{d > 0 ? `▲${d}` : `▼${-d}`}</div>
            <div className="min-w-0 flex-1">
              <div className="truncate font-black uppercase" style={{ fontSize: 30 }}>{p.name}</div>
              <div className="font-bold uppercase tracking-wider" style={{ fontSize: 17, color: 'var(--muted)' }}>{p.pos} · {p.school}</div>
            </div>
            <div className="text-right font-black tabular-nums" style={{ fontSize: 22 }}>Me #{mine}<div style={{ fontSize: 16, color: 'var(--muted)' }}>Consensus #{p.rank}</div></div>
          </div>
        ))}
      </div>
    </div>
  );
}

function BoardBody({ board, byId, cohorts }) {
  const ps = board.ids.map((id) => byId[id]).filter(Boolean).slice(0, 10);
  const cols = [ps.slice(0, 5), ps.slice(5, 10)];
  return (
    <div className="grid h-full grid-cols-2 gap-6">
      {cols.map((col, c) => (
        <div key={c} className="flex flex-col gap-3">
          {col.map((p, j) => {
            const i = c * 5 + j; const arch = archetype(cohorts, p);
            return (
              <div key={p.id} className="flex flex-1 items-center gap-5 rounded-2xl px-6" style={{ background: 'var(--surface)', border: `${i === 0 ? 2 : 1}px solid ${i === 0 ? 'var(--accent)' : 'var(--line)'}` }}>
                <div className="w-16 text-right font-black italic tabular-nums" style={{ fontSize: 52, color: 'var(--accent)' }}>{i + 1}</div>
                <div className="h-12 w-2 rounded-full" style={{ background: p.color }} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-black uppercase" style={{ fontSize: 30 }}>{p.name}</div>
                  <div className="truncate font-bold uppercase tracking-wider" style={{ fontSize: 17, color: 'var(--muted)' }}>{p.pos} · {p.school}{arch ? ` · ${arch.name}` : ''}</div>
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function PlayerSelect({ value, onChange, options, label }) {
  return (
    <Field label={label}>
      <select value={value || ''} onChange={(e) => onChange(e.target.value)} className={inputCls} style={inputStyle}>
        {options.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.items.map((p) => <option key={p.id} value={p.id}>{p.hist ? `${p.name} (${p.school} ${p.season}, ${p.year} #${p.pick})` : `${rankTxt(p) !== '—' ? `${rankTxt(p)} ` : ''}${p.name} · ${p.pos} · ${p.school}`}</option>)}
          </optgroup>
        ))}
      </select>
    </Field>
  );
}

function CardStudio({ init, onClose, db, byIdAll, hist, cohortsFor, board: myBoard, thr, vp, notify, theme }) {
  const [useShared, setUseShared] = useState(!!init.shared && ['take', 'board'].includes(init.type));
  const board = useShared ? { name: 'Shared Top 10', ids: (init.ids || []).filter((id) => byIdAll[id]) } : myBoard;
  const [type, setType] = useState(init.type || 'comp');
  const [aId, setAId] = useState(init.ids?.[0]);
  const [bId, setBId] = useState(init.ids?.[1]);
  const [headline, setHeadline] = useState(''); const [sub, setSub] = useState('');
  const [maker, setMaker] = useState(() => lsGet('warroom-maker') || '');
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  useEffect(() => lsSet('warroom-maker', maker), [maker]);
  const a = byIdAll[aId] || db.find((p) => p.id === board.ids[0]) || db[0];
  let b = byIdAll[bId];
  if (!b || b.pos !== a.pos || b.id === a.id) b = nearestHist(a, hist, cohortsFor([]), 1)[0]?.p || db.find((p) => p.pos === a.pos && p.id !== a.id);
  const cohorts = cohortsFor(b?.hist ? [b] : []);
  const byId = useMemo(() => Object.fromEntries(db.map((p) => [p.id, p])), [db]);
  const close = !!b?.hist && nearestHist(a, hist, cohortsFor([]), 5).some((c) => c.p.id === b.id); // only say "looks like" for a real top-5 comp
  const [autoH, autoS] = autoCard(type, { a, b, cohorts, board, byId, close });
  const H = headline || autoH; const S = sub || autoS;
  const ids = type === 'comp' ? [a?.id, b?.id] : type === 'board' || type === 'take' ? board.ids.slice(0, 10) : [a?.id];
  const link = cardLink(type, ids);
  const scale = Math.min((vp.w - 32) / 1600, (vp.h - (vp.w < 640 ? 330 : 250)) / 900, 1);
  const curOpts = [...db].sort((x, y) => x.rank - y.rank);
  const aOpts = [{ label: '2027 class (by consensus rank)', items: curOpts }];
  const bOpts = [
    { label: `Past ${a.pos}s · Rd 1–2 picks 2017–26`, items: hist.filter((h) => h.pos === a.pos).sort((x, y) => y.year - x.year || x.pick - y.pick) },
    { label: `2027 ${a.pos}s`, items: curOpts.filter((p) => p.pos === a.pos && p.id !== a.id) },
  ];
  useEffect(() => { setHeadline(''); setSub(''); }, [type, aId, bId]);

  const render = async () => { const lib = await loadHtmlToImage(); return lib.toBlob(ref.current, { pixelRatio: 1, cacheBust: true, backgroundColor: themeVars(theme, a?.color)['--bg'] }); };
  const fname = `${type}-${slug(a?.name || 'board')}${type === 'comp' && b ? `-vs-${slug(b.name)}` : ''}.png`;
  const download = async () => {
    setBusy(true);
    try { const blob = await render(); const url = URL.createObjectURL(blob); const el = document.createElement('a'); el.href = url; el.download = fname; el.click(); setTimeout(() => URL.revokeObjectURL(url), 2000); notify('Card saved'); }
    catch (e) { notify(`Export failed: ${e.message || e}`); } finally { setBusy(false); }
  };
  const postText = `${H}\n\nMake your own 👇`;
  const share = async () => {
    setBusy(true);
    try {
      const blob = await render(); const file = new File([blob], fname, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: `${postText}\n${link}` }); return; }
      const url = URL.createObjectURL(blob); const el = document.createElement('a'); el.href = url; el.download = fname; el.click(); setTimeout(() => URL.revokeObjectURL(url), 2000);
      window.open(`https://x.com/intent/post?text=${encodeURIComponent(postText)}&url=${encodeURIComponent(link)}`, '_blank', 'noopener');
      notify('Image saved — attach it to the post that just opened');
    } catch (e) { if (e?.name !== 'AbortError') notify(`Share failed: ${e.message || e}`); } finally { setBusy(false); }
  };
  const copyLink = async () => { try { await navigator.clipboard.writeText(link); notify('Link copied'); } catch { notify(link); } };

  return (
    <div className="fixed inset-0 z-[55] flex flex-col overflow-y-auto" style={{ background: 'var(--bg)' }}>
      <div className="sticky top-0 z-10 flex flex-col gap-2 p-3" style={{ background: 'var(--bg)', borderBottom: '1px solid var(--line)' }}>
        <div className="flex items-center gap-2">
          <div className="mr-auto flex items-center gap-2 text-sm font-black uppercase italic tracking-[0.14em]"><Camera size={16} style={{ color: 'var(--accent)' }} /> Card Studio</div>
          <button onClick={onClose} className="rounded-lg p-2" style={{ border: '1px solid var(--line)' }}><X size={16} /></button>
        </div>
        <div className="flex gap-1 overflow-x-auto">
          {CARD_TYPES.map(([k, l]) => <Btn key={k} active={type === k} onClick={() => setType(k)}>{l}</Btn>)}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
          {(type === 'comp' || type === 'style') && <PlayerSelect label={type === 'comp' ? 'Prospect' : 'Player'} value={a?.id} onChange={setAId} options={aOpts} />}
          {type === 'comp' && <PlayerSelect label="Compare to (past pick or 2027 prospect)" value={b?.id} onChange={setBId} options={bOpts} />}
          {(type === 'take' || type === 'board') && (
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold sm:col-span-2" style={{ color: 'var(--muted)' }}>
              {useShared ? <>Showing the board from the link you opened.<Btn gold onClick={() => setUseShared(false)}>Use my board instead</Btn></>
                : <>Uses your active big board: <b style={{ color: 'var(--text)' }}>{board.name}</b>. Reorder it to change the card.</>}
            </div>
          )}
          <Field label="Headline (auto if empty)"><input value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder={autoH} className={inputCls} style={inputStyle} /></Field>
          <Field label="Your X handle (shown on card)"><input value={maker} onChange={(e) => setMaker(e.target.value.trim())} placeholder="@yourhandle" className={inputCls} style={inputStyle} /></Field>
        </div>
      </div>
      <div className="flex flex-1 flex-col items-center gap-3 p-3">
        <div style={{ width: 1600 * scale, height: 900 * scale }} className="overflow-hidden rounded-xl shadow-2xl">
          <div style={{ width: 1600, height: 900, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
            <CardFrame ref={ref} headline={H} sub={S} maker={maker} link={link} tag={CARD_TYPES.find(([k]) => k === type)[1]}>
              {type === 'comp' && a && b && <CompBody a={a} b={b} cohorts={cohorts} db={db} />}
              {type === 'style' && a && <StyleBody a={a} cohorts={cohorts} db={db} thr={thr} />}
              {type === 'take' && <TakeBody a={byIdAll[board.ids[0]] || a} board={board} byId={byId} cohorts={cohorts} />}
              {type === 'board' && <BoardBody board={board} byId={byId} cohorts={cohorts} />}
            </CardFrame>
          </div>
        </div>
        <div className="flex flex-wrap justify-center gap-2 pb-6">
          <Btn gold onClick={share} disabled={busy}><Send size={14} />{busy ? 'Rendering…' : 'Share to X'}</Btn>
          <Btn onClick={download} disabled={busy}><Download size={14} />Save PNG</Btn>
          <Btn onClick={copyLink}><Link2 size={14} />Copy card link</Btn>
        </div>
      </div>
    </div>
  );
}

/** Small dropdown menu: one button, a list of actions. Closes on outside tap. */
function Menu({ label, icon: I, gold, items, align = 'right' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', close); return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <Btn gold={gold} active={open} onClick={() => setOpen((o) => !o)}><I size={14} /><span className={label.length > 6 ? 'hidden sm:inline' : ''}>{label}</span><ChevronDown size={12} /></Btn>
      {open && (
        <div className={`absolute top-full z-40 mt-1.5 w-60 overflow-hidden rounded-xl shadow-2xl ${align === 'right' ? 'right-0' : 'left-0'}`} style={{ background: 'var(--surface)', border: '1px solid var(--line)' }}>
          {items.filter(Boolean).map((it) => (it.divider
            ? <div key={it.key} className="px-3 pb-1 pt-2.5 text-[9px] font-black uppercase tracking-[0.2em]" style={{ color: 'var(--muted)', borderTop: '1px solid var(--line)' }}>{it.divider}</div>
            : (
              <button key={it.label} onClick={() => { setOpen(false); it.onClick(); }} disabled={it.disabled}
                className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm font-semibold transition hover:opacity-80 disabled:opacity-40">
                {it.icon && <it.icon size={15} style={{ color: 'var(--accent)' }} />}
                <span className="flex-1">{it.label}</span>
                {it.hint && <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>{it.hint}</span>}
              </button>
            )))}
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── 11. MAIN APP ───────────────────────── */
/** Data loader: uses the built-in data when this file has it (single-file version),
    otherwise fetches data/warroom.json next to the app (hosted version, refreshed weekly by GitHub Actions). */
export default function DraftWarRoom() {
  const [ready, setReady] = useState(!!WARROOM_DATA);
  const [err, setErr] = useState(null);
  useEffect(() => {
    if (WARROOM_DATA) return;
    fetch(`${DATA_URL}?v=${Date.now().toString(36).slice(0, -3)}`).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((d) => { WARROOM_DATA = d; HIST_CACHE.v = null; setReady(true); }).catch((e) => setErr(e.message));
  }, []);
  if (!ready) return (
    <div style={{ background: '#0B0F17', color: '#EEF2F8', minHeight: '100vh', fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif' }} className="flex items-center justify-center p-6 text-center">
      <div><div className="text-lg font-black uppercase italic tracking-[0.14em]" style={{ color: '#F5B82E' }}>Draft War Room</div>
        <div className="mt-2 text-sm" style={{ color: '#8A96A8' }}>{err ? `Couldn't load data (${err}). Refresh to try again.` : 'Loading 2027 prospects…'}</div></div>
    </div>
  );
  return <WarRoomApp />;
}
const DATA_URL = 'data/warroom.json';

function WarRoomApp() {
  const [db, setDb] = useState(() => { const s = lsGet('warroom-db-v2'); return Array.isArray(s) && s.length && lsGet('warroom-data-version') === DATA_VERSION ? s : starterDb(); });
  const [heroId, setHeroId] = useState(() => lsGet('warroom-hero-v2'));
  const [mode, setMode] = useState('same');
  const [samePeers, setSamePeers] = useState(null); // null = auto (top of position)
  const [crossPeers, setCrossPeers] = useState(null);
  const [theme, setTheme] = useState(() => lsGet('warroom-theme') || 'gold');
  const [poster, setPoster] = useState(false);
  const [fmt, setFmt] = useState('16:9');
  const [drawer, setDrawer] = useState(null);
  const [toast, setToast] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [boardPos, setBoardPos] = useState(null);
  const [liveSettings, setLiveSettings] = useState(() => ({ apiKey: '', year: 2026, url: '', autoUrl: false, ...(lsGet('warroom-live') || {}) }));
  const [vp, setVp] = useState({ w: 1280, h: 800 });
  const [view, setView] = useState(() => lsGet('warroom-view') || 'radar'); // 'radar' | 'bars'
  const [bottomTab, setBottomTab] = useState('board'); // 'board' | 'positions'
  const [posterView, setPosterView] = useState('showcase'); // 'showcase' | 'board'
  const [boards, setBoards] = useState(() => { const b = lsGet('warroom-boards-v2'); return Array.isArray(b) && b.length ? b : [newBoard(starterDb())]; });
  const [boardId, setBoardId] = useState(() => lsGet('warroom-board-active'));
  const [lastSaved, setLastSaved] = useState(null);
  const [focusId, setFocusId] = useState(null); // hexagon spotlight
  const [rate, setRate] = useState(() => lsGet('warroom-rate') || 'total'); // 'total' | 'pg'
  const [thr, setThr] = useState(() => lsGet('warroom-breakout-thr') || 20); // breakout dominator threshold
  const [sheetId, setSheetId] = useState(null); // player page
  const [studio, setStudio] = useState(null); // { type, ids } when Card Studio is open
  const captureRef = useRef(null);
  const restoreRef = useRef(null);
  const board = boards.find((b) => b.id === boardId) || boards[0];
  const updateBoard = (fn) => setBoards((bs) => bs.map((b) => (b.id === board.id ? { ...fn(b), updated: Date.now() } : b)));

  const notify = useCallback((m) => { setToast(m); clearTimeout(notify.t); notify.t = setTimeout(() => setToast(null), 2600); }, []);
  const live = useLiveData(setDb, notify);

  useEffect(() => { lsSet('warroom-db-v2', db); lsSet('warroom-data-version', DATA_VERSION); }, [db]);
  useEffect(() => lsSet('warroom-hero-v2', heroId), [heroId]);
  useEffect(() => lsSet('warroom-theme', theme), [theme]);
  useEffect(() => lsSet('warroom-live', liveSettings), [liveSettings]);
  useEffect(() => lsSet('warroom-view', view), [view]);
  useEffect(() => lsSet('warroom-rate', rate), [rate]);
  useEffect(() => { // shared card links: ?card=comp&p=id1,id2 reopen that card
    try {
      const q = new URLSearchParams(window.location.search); const type = q.get('card');
      if (type && CARD_TYPES.some(([k]) => k === type)) setStudio({ type, shared: true, ids: (q.get('p') || '').split(',').filter(Boolean) });
    } catch { /* no URL access */ }
  }, []);
  useEffect(() => lsSet('warroom-breakout-thr', thr), [thr]);
  useEffect(() => { lsSet('warroom-boards-v2', boards); lsSet('warroom-board-active', board?.id); setLastSaved(Date.now()); }, [boards, board?.id]);
  // drop deleted prospects from boards
  useEffect(() => { const ids = new Set(db.map((p) => p.id)); setBoards((bs) => (bs.some((b) => b.ids.some((x) => !ids.has(x))) ? bs.map((b) => ({ ...b, ids: b.ids.filter((x) => ids.has(x)) })) : bs)); }, [db]);
  useEffect(() => { if (liveSettings.autoUrl && liveSettings.url) live.fetchUrl(liveSettings.url); /* eslint-disable-next-line */ }, []);
  useEffect(() => {
    const f = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    f(); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f);
  }, []);
  useEffect(() => { const k = (e) => { if (e.key === 'Escape') { setPoster(false); setDrawer(null); setSheetId(null); } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);

  const baseCohorts = useMemo(() => buildCohorts(db), [db]);
  const byId = useMemo(() => Object.fromEntries(db.map((p) => [p.id, p])), [db]);
  const hist = useMemo(() => HIST_DB(), []);
  const byIdAll = useMemo(() => ({ ...byId, ...Object.fromEntries(hist.map((h) => [h.id, h])) }), [byId, hist]);
  // My #1 = whoever is at the top of the active big board (falls back to last crowned / consensus #1)
  const hero = byId[board?.ids?.[0]] || byId[heroId] || [...db].sort((a, b) => a.rank - b.rank)[0];
  const heroKey = hero?.id;
  useEffect(() => { setSamePeers(null); setFocusId(null); }, [heroKey]);
  const pos = boardPos || hero?.pos || 'QB';

  const peers = useMemo(() => {
    if (!hero) return [];
    if (mode === 'same') {
      const ids = samePeers ?? db.filter((p) => p.pos === hero.pos && p.id !== hero.id).sort((a, b) => a.rank - b.rank).slice(0, 3).map((p) => p.id);
      return ids.map((id) => byIdAll[id]).filter((p) => p && p.pos === hero.pos && p.id !== hero.id).slice(0, 3);
    }
    const ids = crossPeers ?? (() => {
      const seen = new Set([hero.pos]); const out = [];
      for (const p of [...db].sort((a, b) => a.rank - b.rank)) { if (out.length >= 3) break; if (!seen.has(p.pos)) { seen.add(p.pos); out.push(p.id); } }
      return out;
    })();
    return ids.map((id) => byId[id]).filter((p) => p && p.id !== hero.id).slice(0, 3);
  }, [hero, mode, samePeers, crossPeers, db, byId, byIdAll]);
  const peerIds = peers.map((p) => p.id);
  // cohort = 2027 class + any historical players on screen, so a past great can set the "best" edge
  const cohorts = useMemo(() => (peers.some((p) => p.hist) ? buildCohorts([...db, ...peers.filter((p) => p.hist)]) : baseCohorts), [db, peers, baseCohorts]);
  const histComps = useMemo(() => nearestHist(hero, hist, baseCohorts), [hero, hist, baseCohorts]);
  const histPool = useMemo(() => hist.filter((h) => h.pos === hero?.pos).sort((a, b) => b.year - a.year || a.pick - b.pick), [hist, hero?.pos]);
  const addHist = (id) => {
    const h = byIdAll[id]; if (!h || !hero) return;
    if (h.pos !== hero.pos) { notify('Historical comps compare at the same position'); return; }
    const cur = mode === 'same' ? peerIds : [];
    if (cur.includes(id)) return;
    const next = cur.length >= 3 ? [...cur.slice(0, 2), id] : [...cur, id];
    setMode('same'); setSamePeers(next); setFocusId(id);
    notify(`Added ${h.name} (${h.season} season, ${h.year} Rd ${h.round} #${h.pick})`);
  };

  const crown = (id) => {
    setHeroId(id); setBoardPos(byId[id]?.pos || null);
    updateBoard((b) => ({ ...b, ids: [id, ...b.ids.filter((x) => x !== id)] }));
    notify(`👑 ${byId[id]?.name || 'Prospect'} is #1 on ${board.name}`);
  };
  const onNewBoard = (name, ids) => { const nb = { ...newBoard(db, name, true), ids }; setBoards((bs) => [...bs, nb]); setBoardId(nb.id); setBottomTab('board'); };
  const addPeer = (id) => {
    const p = byId[id]; if (!p || !hero || id === hero.id) return;
    if (peerIds.includes(id)) { removePeer(id); return; }
    if (mode === 'same' && p.pos !== hero.pos) {
      setMode('cross'); setCrossPeers(peerIds.slice(0, 2).concat(id));
      notify('Different position → switched to Cross-Position mode'); return;
    }
    if (peers.length >= 3) { notify('Max 3 peers — remove one first'); return; }
    (mode === 'same' ? setSamePeers : setCrossPeers)([...peerIds, id]);
  };
  const removePeer = (id) => (mode === 'same' ? setSamePeers : setCrossPeers)(peerIds.filter((x) => x !== id));
  const toggleBoard = (id) => {
    const on = board.ids.includes(id);
    updateBoard((b) => ({ ...b, ids: on ? b.ids.filter((x) => x !== id) : [...b.ids, id] }));
    notify(on ? `Removed from ${board.name}` : `Added to ${board.name} at #${board.ids.length + 1}`);
  };
  const setTags = (tags) => setDb((d) => d.map((p) => (p.id === hero.id ? { ...p, tags } : p)));

  const dims = fmt === '16:9' ? { w: 1600, h: 900 } : { w: 1080, h: 1350 };
  const scale = Math.min((vp.w - 24) / dims.w, (vp.h - 70) / dims.h, 1.25);
  const srcSet = new Set([hero, ...peers].filter(Boolean).map((p) => p.src));
  const baseSource = srcSet.has('espn') ? dataCredit() : srcSet.has('cfbd') ? 'CollegeFootballData.com + local DB' : 'Local database';
  const dataSource = baseSource + (peers.some((p) => p.hist) ? ' · Comps: final college season (ESPN) + nflverse draft data' : '');

  const exportPng = async () => {
    if (!captureRef.current) return;
    setExporting(true);
    try {
      const lib = await loadHtmlToImage();
      const bg = themeVars(theme, hero?.color)['--bg'];
      const url = await lib.toPng(captureRef.current, { pixelRatio: 2, cacheBust: true, backgroundColor: bg });
      const name = poster && posterView === 'board' ? slug(board.name) : slug(hero?.name || 'board');
      const a = document.createElement('a'); a.href = url; a.download = `war-room-${name}-${fmt.replace(':', 'x')}.png`; a.click();
      notify('PNG exported');
    } catch (e) { notify(`Export failed: ${e.message || e}`); }
    finally { setExporting(false); }
  };
  const exportRef = useRef(exportPng); exportRef.current = exportPng;
  const openBoardPoster = (autoExport) => {
    setPosterView('board'); setPoster(true);
    if (autoExport) setTimeout(() => exportRef.current(), 450);
  };
  const openShowcasePoster = (autoExport) => {
    setPosterView('showcase'); setPoster(true);
    if (autoExport) setTimeout(() => exportRef.current(), 450);
  };
  const goBoard = () => { setBottomTab('board'); setTimeout(() => document.getElementById('my-board')?.scrollIntoView({ behavior: 'smooth' }), 50); };
  const saveNow = () => {
    lsSet('warroom-db-v2', db); lsSet('warroom-boards-v2', boards); lsSet('warroom-board-active', board.id); lsSet('warroom-hero-v2', heroId);
    setLastSaved(Date.now()); notify('Saved to this browser ✓ (use Backup to keep a file copy)');
  };
  const backupAll = () => {
    download(`draft-war-room-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ type: 'warroom-backup', version: 1, db, boards, heroId, theme }, null, 2));
    notify('Backup file downloaded');
  };
  const restoreAll = (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const j = JSON.parse(String(r.result));
        if (j.type !== 'warroom-backup' || !Array.isArray(j.db)) throw new Error('Not a War Room backup file');
        setDb(j.db); if (Array.isArray(j.boards) && j.boards.length) { setBoards(j.boards); setBoardId(j.boards[0].id); }
        if (j.heroId) setHeroId(j.heroId); if (j.theme) setTheme(j.theme);
        notify(`Restored ${j.db.length} prospects & ${j.boards?.length || 0} boards`);
      } catch (err) { notify(`Restore failed: ${err.message}`); }
    };
    r.readAsText(f); e.target.value = '';
  };

  const vars = themeVars(theme, hero?.color);
  const graphicProps = { hero, peers, mode, db, cohorts, dims, fmt, dataSource, view, onView: setView, focusId, onFocus: setFocusId, histComps, histPool, onAddHist: addHist, rate, onRate: setRate, thr, onOpen: setSheetId, onTags: setTags, onRemove: removePeer, onMode: setMode, onAdd: () => setDrawer('db') };

  return (
    <div style={{ ...vars, background: 'var(--bg)', color: 'var(--text)', minHeight: '100vh', fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' }} className="tabular-nums">
      {poster ? (
        <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-3">
          <div style={{ width: dims.w * scale, height: dims.h * scale }}>
            <div style={{ width: dims.w, height: dims.h, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
              {posterView === 'board'
                ? <BoardGraphic ref={captureRef} board={board} byId={byId} cohorts={cohorts} dims={dims} fmt={fmt} dataSource={dataSource} />
                : <Graphic ref={captureRef} {...graphicProps} poster editable={false} />}
            </div>
          </div>
          {/* minimal floating controls — outside the captured graphic */}
          <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl p-1.5 opacity-70 transition hover:opacity-100" style={{ background: 'var(--surface)', border: '1px solid var(--line)' }}>
            <Btn active={posterView === 'showcase'} onClick={() => setPosterView('showcase')}><Crown size={13} />Showcase</Btn>
            <Btn active={posterView === 'board'} onClick={() => setPosterView('board')}><ListOrdered size={13} />My Board</Btn>
            <Btn active={fmt === '16:9'} onClick={() => setFmt('16:9')}><Monitor size={13} />16:9</Btn>
            <Btn active={fmt === '4:5'} onClick={() => setFmt('4:5')}><Smartphone size={13} />4:5</Btn>
            <Btn gold onClick={exportPng} disabled={exporting}><Download size={13} />{exporting ? 'Rendering…' : 'Export PNG'}</Btn>
            <Btn onClick={() => setPoster(false)}><X size={13} />Exit</Btn>
          </div>
        </div>
      ) : (
        <div className="mx-auto flex max-w-[1500px] flex-col gap-4 p-3 pb-28 sm:p-5 sm:pb-5">
          {/* toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="mr-auto flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: 'var(--accent)', color: 'var(--accentText)' }}><Crown size={16} strokeWidth={3} /></div>
              <div className="text-sm font-black uppercase italic tracking-[0.14em]">Draft War Room <span className="ml-1 rounded px-1.5 py-0.5 text-[10px] not-italic tabular-nums" style={{ border: '1px solid var(--line)', color: 'var(--muted)' }}>{db.length} prospects</span></div>
            </div>
            <Menu label="Data" icon={Database} items={[
              { label: 'Database Explorer', icon: Database, onClick: () => setDrawer('db'), hint: `${db.length}` },
              { label: 'Paste Rankings', icon: ListOrdered, onClick: () => setDrawer('ranks'), hint: 'Brugler etc.' },
              { label: 'Bulk Import (JSON / CSV)', icon: Upload, onClick: () => setDrawer('import') },
              { label: 'Quick Add Prospect', icon: Plus, onClick: () => setDrawer('add') },
              { label: 'Live Stats Sync', icon: Wifi, onClick: () => setDrawer('live'), hint: 'ESPN · CFBD' },
              { divider: `WR/TE breakout line · ${thr}% dominator`, key: 'b' },
              ...[20, 25, 30].map((v) => ({ label: `${v}% dominator${v === 20 ? ' (PlayerProfiler)' : ''}`, icon: thr === v ? Check : Zap, onClick: () => setThr(v) })),
              { divider: 'Theme', key: 't' },
              { label: 'Draft Gold', icon: theme === 'gold' ? Check : Palette, onClick: () => setTheme('gold') },
              { label: 'Team Colors', icon: theme === 'team' ? Check : Palette, onClick: () => setTheme('team') },
              { label: 'Clean Light', icon: theme === 'light' ? Check : Palette, onClick: () => setTheme('light') },
            ]} />
            <Menu label="Save" icon={Save} items={[
              { label: 'Save now', icon: Save, onClick: saveNow, hint: lastSaved ? new Date(lastSaved).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '' },
              { label: 'Download backup file', icon: FolderDown, onClick: backupAll },
              { label: 'Restore from backup', icon: Upload, onClick: () => restoreRef.current?.click() },
            ]} />
            <input ref={restoreRef} type="file" accept=".json" onChange={restoreAll} className="hidden" />
            <Menu label="Export" icon={Download} gold items={[
              { label: 'Make an X card', icon: Send, onClick: () => setStudio({ type: peers.some((p) => p.hist) ? 'comp' : 'style', ids: [hero?.id, peers.find((p) => p.hist)?.id || peers[0]?.id] }), hint: 'new' },
              { label: 'PNG · #1 Showcase', icon: Crown, onClick: () => openShowcasePoster(true), disabled: exporting },
              { label: 'PNG · My Big Board', icon: ListOrdered, onClick: () => openBoardPoster(true), disabled: exporting },
              { label: 'Preview Poster Mode', icon: Camera, onClick: () => openShowcasePoster(false) },
              { divider: 'Board files', key: 'f' },
              { label: 'CSV / JSON files', icon: FileJson, onClick: goBoard, hint: 'board' },
            ]} />
          </div>

          <Graphic ref={captureRef} {...graphicProps} poster={false} editable />

          <div id="my-board" className="flex scroll-mt-4 gap-2">
            <Btn active={bottomTab === 'board'} onClick={() => setBottomTab('board')}><ListOrdered size={14} />My Big Board <span className="opacity-60 tabular-nums">{board.ids.length}</span></Btn>
            <Btn active={bottomTab === 'positions'} onClick={() => setBottomTab('positions')}><LayoutGrid size={14} />Position Board</Btn>
          </div>
          {bottomTab === 'board'
            ? <MyBoardPanel db={db} byId={byId} cohorts={cohorts} boards={boards} board={board} setBoards={setBoards} setBoardId={setBoardId} updateBoard={updateBoard}
                heroId={hero?.id} onCrown={crown} notify={notify} onPoster={openBoardPoster} onSave={saveNow} lastSaved={lastSaved} setDb={setDb} onOpen={setSheetId} />
            : <PositionBoard db={db} cohorts={cohorts} pos={pos} setPos={setBoardPos} heroId={hero?.id} peerIds={peerIds} onCrown={crown} onAddPeer={addPeer} boardIds={board.ids} onToggleBoard={toggleBoard} rate={rate} onRate={setRate} onOpen={setSheetId} />}
        </div>
      )}

      <DatabaseDrawer open={!!drawer} tab={drawer} setTab={setDrawer} onClose={() => setDrawer(null)}
        db={db} setDb={setDb} heroId={hero?.id} peerIds={peerIds} onCrown={crown} onAddPeer={addPeer} notify={notify} boardIds={board.ids} onToggleBoard={toggleBoard} onOpen={(id) => { setDrawer(null); setSheetId(id); }}
        live={live} liveSettings={liveSettings} setLiveSettings={setLiveSettings} onNewBoard={onNewBoard} />

      {sheetId && byIdAll[sheetId] && (
        <PlayerSheet p={byIdAll[sheetId]} onClose={() => setSheetId(null)} cohorts={cohorts} hist={hist} thr={thr} heroId={hero?.id} boardIds={board.ids}
          onCrown={(id) => { crown(id); setSheetId(null); }} onToggleBoard={toggleBoard} onOpen={setSheetId}
          onCompare={(id) => { addPeer(id); setSheetId(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
      )}

      {studio && (
        <CardStudio init={studio} onClose={() => { setStudio(null); try { const u = new URL(window.location.href); u.search = ''; window.history.replaceState(null, '', u); } catch { /* ignore */ } }}
          db={db} byIdAll={byIdAll} hist={hist} cohortsFor={(extra) => (extra.length ? buildCohorts([...db, ...extra]) : baseCohorts)} board={board} thr={thr} vp={vp} notify={notify} theme={theme} />
      )}

      {/* phone tab bar */}
      {!poster && (
        <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 sm:hidden" style={{ background: 'var(--surface)', borderTop: '1px solid var(--line)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
          {[
            ['Showcase', Crown, () => window.scrollTo({ top: 0, behavior: 'smooth' })],
            ['My Board', ListOrdered, goBoard],
            ['Database', Database, () => setDrawer('db')],
            ['Share', Send, () => setStudio({ type: 'comp', ids: [hero?.id, peers.find((p) => p.hist)?.id] })],
          ].map(([l, I, fn]) => (
            <button key={l} onClick={fn} className="flex flex-col items-center gap-1 py-2.5 text-[10px] font-black uppercase tracking-wider" style={{ color: l === 'Share' ? 'var(--accent)' : 'var(--text)' }}>
              <I size={20} />{l}
            </button>
          ))}
        </nav>
      )}

      {toast && (
        <div className="fixed bottom-24 left-1/2 sm:bottom-5 z-[60] -translate-x-1/2 rounded-xl px-4 py-2.5 text-sm font-bold shadow-2xl" style={{ background: 'var(--accent)', color: 'var(--accentText)' }}>{toast}</div>
      )}
    </div>
  );
}

/* ───────────────────────── 12. BUILT-IN DATA ─────────────────────────
   Generated 2026-12-06 by scripts/build_data_v3.py (stats through 2026-11-29). current = 2027 class, historical = 2017–26 Rd 1–2 picks with NFL outcomes. */
// Hosted build: data/warroom.json is fetched at startup. scripts/make_single_file.py embeds it here for the single-file version.
let WARROOM_DATA = null;
