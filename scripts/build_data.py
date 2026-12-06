"""War Room data build v3 — free public data only.

Sources
- ESPN college box scores (2016–2026) via SportsDataverse releases (CC BY 4.0)
- ESPN rosters/teams/schedules (listed height/weight/class/position, conferences, opponents)
- NFL Draft Buzz composite board (ESPN/CBS/PFF/PFN/SI ranks), fetched 2026-12-05 → board_2027.csv
- nflverse draft_picks.csv (draft slot, NFL games / seasons started / Pro Bowls / All-Pro / AV) + combine.csv

Adds over v2: team-share "style" stats (share of team rec yards/TDs, dominator, yards per team pass
attempt, share of team rushing), reliability (% games 50+ rec yds), per-season careers (for breakout
year at any threshold), 2026 game logs, and NFL career outcomes for historical picks.

Run:  python3 -I scripts/build_data.py .cache/ public/data/warroom.json
"""
import json, re, sys, unicodedata
from pathlib import Path
import pandas as pd

D, OUT = Path(sys.argv[1]), Path(sys.argv[2])
num = lambda x: pd.to_numeric(x, errors='coerce')

def norm(s):
    s = unicodedata.normalize('NFKD', str(s)).encode('ascii', 'ignore').decode().lower()
    s = re.sub(r"[.'’]", '', s); s = re.sub(r'\b(jr|sr|ii|iii|iv|v)\b', '', s)
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()

# ───────── per-game frame for one season ─────────
def game_frame(y):
    b = pd.read_parquet(D / f'player_box_{y}.parquet')
    b['game_id'] = b.game_id.astype(str)
    frames = []
    p = b[b.category == 'passing'].copy()
    if len(p):
        ca = p['completions/passingAttempts'].astype(str).str.split('/', expand=True)
        p['cmp'], p['att'] = num(ca[0]), num(ca[1])
        p = p.assign(passYds=num(p.passingYards), passTD=num(p.passingTouchdowns), int=num(p.interceptions))[['athlete_id', 'athlete_name', 'team_id', 'game_id', 'cmp', 'att', 'passYds', 'passTD', 'int']]
        frames.append(p)
    r = b[b.category == 'rushing']; frames.append(pd.DataFrame({'athlete_id': r.athlete_id, 'athlete_name': r.athlete_name, 'team_id': r.team_id, 'game_id': r.game_id, 'car': num(r.rushingAttempts), 'rushYds': num(r.rushingYards), 'rushTD': num(r.rushingTouchdowns)}))
    c = b[b.category == 'receiving']; frames.append(pd.DataFrame({'athlete_id': c.athlete_id, 'athlete_name': c.athlete_name, 'team_id': c.team_id, 'game_id': c.game_id, 'rec': num(c.receptions), 'recYds': num(c.receivingYards), 'recTD': num(c.receivingTouchdowns)}))
    d = b[b.category == 'defensive']
    frames.append(pd.DataFrame({'athlete_id': d.athlete_id, 'athlete_name': d.athlete_name, 'team_id': d.team_id, 'game_id': d.game_id, 'tackles': num(d.get('totalTackles')), 'sacks': num(d.get('sacks')),
                                'tfl': num(d.get('tacklesForLoss')), 'pbu': num(d.get('passesDefended')), 'pressures': num(d.get('hurries'))}))
    i = b[b.category == 'interceptions']; frames.append(pd.DataFrame({'athlete_id': i.athlete_id, 'athlete_name': i.athlete_name, 'team_id': i.team_id, 'game_id': i.game_id, 'defInt': num(i.interceptions)}))
    f = b[b.category == 'fumbles']; frames.append(pd.DataFrame({'athlete_id': f.athlete_id, 'athlete_name': f.athlete_name, 'team_id': f.team_id, 'game_id': f.game_id, 'fum': num(f.fumblesLost)}))
    g = pd.concat(frames, ignore_index=True)
    agg = {k: 'sum' for k in g.columns if k not in ('athlete_id', 'athlete_name', 'team_id', 'game_id')}
    agg.update({'athlete_name': 'first', 'team_id': 'first'})
    g = g.groupby(['athlete_id', 'game_id'], as_index=False).agg(agg)
    g['season'] = y
    return g

COUNT = ['cmp', 'att', 'passYds', 'passTD', 'int', 'car', 'rushYds', 'rushTD', 'rec', 'recYds', 'recTD', 'tackles', 'sacks', 'tfl', 'pbu', 'pressures', 'defInt', 'fum']

def season_table(g):
    """Season totals + team-context style stats, one row per athlete."""
    team = g.groupby(['team_id']).agg(tAtt=('att', 'sum'), tRecYds=('recYds', 'sum'), tRecTD=('recTD', 'sum'), tRushYds=('rushYds', 'sum')).reset_index()
    s = g.groupby('athlete_id').agg(**{k: (k, 'sum') for k in COUNT if k in g}, games=('game_id', 'nunique'), name=('athlete_name', 'first'),
                                    team_id=('team_id', lambda x: x.mode().iat[0]), rel50=('recYds', lambda x: round(100 * (x.fillna(0) >= 50).mean(), 1)))
    s = s.reset_index().merge(team, on='team_id', how='left').set_index('athlete_id')
    s['cmpPct'] = (100 * s.cmp / s.att).round(1).where(s.att > 0)
    s['ypa'] = (s.passYds / s.att).round(1).where(s.att > 0)
    s['ypc'] = (s.rushYds / s.car).round(1).where(s.car > 0)
    s['ypr'] = (s.recYds / s.rec).round(1).where(s.rec > 0)
    s['ydShare'] = (100 * s.recYds / s.tRecYds).round(1).where((s.tRecYds > 0) & (s.rec > 0))
    s['tdShare'] = (100 * s.recTD / s.tRecTD).round(1).where((s.tRecTD > 0) & (s.rec > 0))
    s['dom'] = ((s.ydShare.fillna(0) + s.tdShare.fillna(0)) / 2).round(1).where(s.rec > 0)
    s['yptpa'] = (s.recYds / s.tAtt).round(2).where((s.tAtt > 0) & (s.rec > 0))
    s['rushShare'] = (100 * s.rushYds / s.tRushYds).round(1).where((s.tRushYds > 0) & (s.car > 0))
    s['nname'] = s.name.map(norm)
    return s

KEEP = {
    'QB': ['games', 'passYds', 'passTD', 'int', 'cmpPct', 'ypa', 'att', 'rushYds', 'rushTD', 'car', 'fum'],
    'RB': ['games', 'rushYds', 'rushTD', 'ypc', 'car', 'rec', 'recYds', 'recTD', 'fum', 'rushShare'],
    'WR': ['games', 'rec', 'recYds', 'ypr', 'recTD', 'rushYds', 'fum', 'ydShare', 'tdShare', 'dom', 'yptpa', 'rel50'],
    'TE': ['games', 'rec', 'recYds', 'ypr', 'recTD', 'fum', 'ydShare', 'tdShare', 'dom', 'yptpa', 'rel50'],
    'OT': [], 'IOL': [],
    'EDGE': ['games', 'sacks', 'tfl', 'pressures', 'tackles', 'pbu', 'defInt'],
    'DL': ['games', 'sacks', 'tfl', 'pressures', 'tackles', 'pbu', 'defInt'],
    'LB': ['games', 'tackles', 'tfl', 'sacks', 'pressures', 'pbu', 'defInt'],
    'CB': ['games', 'defInt', 'pbu', 'tackles', 'tfl', 'sacks'],
    'S': ['games', 'tackles', 'defInt', 'pbu', 'tfl', 'sacks'],
}
CAREER = {  # smaller per-season set for player-page careers
    'QB': ['games', 'passYds', 'passTD', 'int', 'cmpPct', 'ypa', 'rushYds'], 'RB': ['games', 'rushYds', 'ypc', 'rushTD', 'rec', 'recYds', 'rushShare'],
    'WR': ['games', 'rec', 'recYds', 'recTD', 'ydShare', 'dom'], 'TE': ['games', 'rec', 'recYds', 'recTD', 'ydShare', 'dom'], 'OT': [], 'IOL': [],
    'EDGE': ['games', 'sacks', 'tfl', 'tackles'], 'DL': ['games', 'sacks', 'tfl', 'tackles'], 'LB': ['games', 'tackles', 'tfl', 'sacks', 'pbu'],
    'CB': ['games', 'defInt', 'pbu', 'tackles'], 'S': ['games', 'tackles', 'defInt', 'pbu'],
}
LOG = {
    'QB': ['cmp', 'att', 'passYds', 'passTD', 'int', 'rushYds'], 'RB': ['car', 'rushYds', 'rushTD', 'rec', 'recYds'], 'WR': ['rec', 'recYds', 'recTD'], 'TE': ['rec', 'recYds', 'recTD'],
    'OT': [], 'IOL': [], 'EDGE': ['tackles', 'sacks', 'tfl'], 'DL': ['tackles', 'sacks', 'tfl'], 'LB': ['tackles', 'tfl', 'sacks', 'pbu'], 'CB': ['tackles', 'pbu', 'defInt'], 'S': ['tackles', 'pbu', 'defInt'],
}

def pick(row, keys):
    out = {}
    for k in keys:
        v = row.get(k)
        if v is not None and pd.notna(v):
            v = float(v); out[k] = int(v) if v.is_integer() else round(v, 2 if k == 'yptpa' else 1)
    return out

POS_MAP = {'QB': 'QB', 'RB': 'RB', 'FB': 'RB', 'WR': 'WR', 'TE': 'TE', 'OL': 'OT', 'OT': 'OT', 'T': 'OT', 'G': 'IOL', 'OG': 'IOL', 'C': 'IOL',
           'DE': 'EDGE', 'EDGE': 'EDGE', 'OLB': 'EDGE', 'DL': 'DL', 'DT': 'DL', 'NT': 'DL', 'IDL': 'DL', 'LB': 'LB', 'ILB': 'LB', 'MLB': 'LB',
           'CB': 'CB', 'DB': 'CB', 'S': 'S', 'SAF': 'S', 'FS': 'S', 'SS': 'S'}
POS_OVERRIDE = {'colin simmons': 'EDGE', 'dylan stewart': 'EDGE'}
CLS = {'FR': 'Fr', 'SO': 'So', 'JR': 'Jr', 'SR': 'Sr'}

def hexcolor(c):
    c = str(c or '').strip().lstrip('#'); return f'#{c}' if re.fullmatch(r'[0-9a-fA-F]{6}', c) else '#F5B82E'
def lighten(h, min_lum=0.35):
    h = h.lstrip('#'); r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4)); lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
    if lum >= min_lum: return '#' + h
    f = (min_lum - lum) / (1 - lum + 1e-9); r, g, b = (round(x + (255 - x) * f) for x in (r, g, b)); return f'#{r:02x}{g:02x}{b:02x}'

# ───────── load all seasons ─────────
print('loading seasons…', flush=True)
games = {y: game_frame(y) for y in range(2016, 2027)}
seasons = {y: season_table(games[y]) for y in games}
teams_all = pd.concat([pd.read_parquet(D / f'teams_{y}.parquet') for y in (2025, 2026)]).drop_duplicates('team_id', keep='last').set_index('team_id')
abbr = lambda tid: (teams_all.loc[tid].abbreviation if tid in teams_all.index and pd.notna(teams_all.loc[tid].abbreviation) else str(tid))

def career(aid, pos, upto):
    rows = []
    for y in range(2016, upto + 1):
        S = seasons[y]
        if aid in S.index:
            r = S.loc[aid]; d = pick(r, CAREER[pos]); d['s'] = y; d['tm'] = abbr(r.team_id)
            if pos in ('WR', 'TE', 'RB') and pd.notna(r.get('dom')): d['dom'] = float(r.dom)
            rows.append(d)
    return rows

# ───────── current class ─────────
ros = pd.read_parquet(D / 'cfb_rosters_2026.parquet'); ros = ros[ros.division == 'fbs'].drop_duplicates('athlete_id')
ros['nname'] = ros.full_name.map(norm); ros['nteam'] = ros.team_location.map(norm)
sched = pd.read_parquet(D / 'sched26b.parquet'); sched['game_id'] = sched.game_id.astype(str); sched = sched.set_index('game_id')
board = pd.read_csv(D / 'board_2027.csv'); SRC = ['ESPN', 'CBS', 'PFF', 'PFN', 'SI']
S26, G26 = seasons[2026], games[2026]

def find_athlete(name, school):
    cand = ros[ros.nname == norm(name)]
    if len(cand) > 1:
        t = norm(school); c2 = cand[(cand.nteam == t) | cand.nteam.map(lambda x: t in x)]; cand = c2 if len(c2) else cand
    if len(cand) == 1: return cand.iloc[0]
    if len(cand) > 1: return None
    last = norm(name).split()[-1]; c3 = ros[(ros.nteam == norm(school)) & ros.nname.str.endswith(' ' + last)]
    return c3.iloc[0] if len(c3) == 1 else None

def game_log(aid, pos, team_id):
    if not LOG[pos]: return []
    gl = G26[G26.athlete_id == aid].copy()
    out = []
    for _, r in gl.iterrows():
        if r.game_id not in sched.index: continue
        sc = sched.loc[r.game_id]; home = int(sc.home_id) == int(team_id)
        opp = sc.away_abbreviation if home else sc.home_abbreviation
        pf, pa = (sc.home_points, sc.away_points) if home else (sc.away_points, sc.home_points)
        oconf = sc.away_conference if home else sc.home_conference
        row = [int(sc.week), ('' if home else '@') + str(opp), ('W' if pf > pa else 'L') if pd.notna(pf) and pd.notna(pa) else '', str(oconf or '')]
        row += [None if pd.isna(r.get(k)) else (int(r[k]) if float(r[k]).is_integer() else float(r[k])) for k in LOG[pos]]
        out.append(row)
    return sorted(out, key=lambda x: x[0])

teams26 = pd.read_parquet(D / 'teams_2026.parquet').drop_duplicates('team_id').set_index('team_id')
def make_current(r, pos, rank=None, ranks=None, board_school=None):
    aid = r.athlete_id; s = S26.loc[aid] if aid in S26.index else None
    tm = teams26.loc[r.team_id] if r.team_id in teams26.index else None
    rec = {'id': f'espn-{int(aid)}', 'name': r.full_name, 'pos': pos, 'school': r.team_location if pd.notna(r.team_location) else board_school,
           'conf': tm.conference_short_name if tm is not None and pd.notna(tm.conference_short_name) else '—', 'rank': rank,
           'ht': float(r.height) if pd.notna(r.height) and r.height > 0 else None, 'wt': float(r.weight) if pd.notna(r.weight) and r.weight > 0 else None,
           'cls': CLS.get(r.experience_abbreviation, '—'), 'color': lighten(hexcolor(r.team_color)),
           'stats': pick(s, KEEP[pos]) if s is not None else {}}
    full = rank is not None  # top-100: full career + game log; deep pool: breakout history only (keeps the file small)
    c = career(aid, pos, 2026)
    rec['career'] = c if full else [{'s': x['s'], **({'dom': x['dom']} if 'dom' in x else {})} for x in c]
    if full: rec['log'] = game_log(aid, pos, r.team_id)
    if ranks: rec['ranks'] = ranks
    return rec

records, missing, used = [], [], set()
for _, b in board.iterrows():
    a = find_athlete(b.Player, b.School)
    if a is None: missing.append(f'{b.Rank} {b.Player}'); continue
    bpos = str(b.Position).upper()
    pos = POS_OVERRIDE.get(norm(b.Player)) or {'DE': 'EDGE', 'OG': 'IOL', 'C': 'IOL'}.get(bpos) or POS_MAP.get(bpos) or POS_MAP.get(a.position_abbreviation, 'WR')
    ranks = {s: int(b[s]) for s in SRC if str(b[s]).strip() not in ('-', '', 'nan')}
    records.append(make_current(a, pos, int(b.Rank), ranks, b.School)); used.add(a.athlete_id)

elig = ros[ros.experience_abbreviation.isin(['JR', 'SR']) & ~ros.athlete_id.isin(used)].copy()
elig['pos'] = elig.position_abbreviation.map(POS_MAP); elig = elig[elig.pos.notna() & ~elig.pos.isin(['OT', 'IOL'])]
elig = elig.join(S26.drop(columns=['name', 'team_id', 'nname']), on='athlete_id')
CAPS = {'QB': 45, 'RB': 55, 'WR': 90, 'TE': 35, 'EDGE': 60, 'DL': 50, 'LB': 60, 'CB': 60, 'S': 45}
SORT = {'QB': 'passYds', 'RB': 'rushYds', 'WR': 'recYds', 'TE': 'recYds', 'LB': 'tackles', 'S': 'tackles'}
for pos, cap in CAPS.items():
    g = elig[elig.pos == pos].copy()
    g['_k'] = (g.sacks.fillna(0) * 2 + g.tfl.fillna(0)) if pos in ('EDGE', 'DL') else (g.pbu.fillna(0) + g.defInt.fillna(0) * 2) if pos == 'CB' else g[SORT[pos]].fillna(0)
    for _, r in g[g._k > 0].sort_values('_k', ascending=False).head(cap).iterrows():
        records.append(make_current(r, pos))

# ───────── historical: Rd 1–2, drafts 2017–2026 ─────────
dp = pd.read_csv(D / 'draft_picks.csv', low_memory=False); cb = pd.read_csv(D / 'combine.csv', low_memory=False)
dp = dp[(dp.season >= 2017) & (dp.season <= 2026) & (dp['round'] <= 2)]
HPOS = {'QB': 'QB', 'RB': 'RB', 'WR': 'WR', 'TE': 'TE', 'T': 'OT', 'OT': 'OT', 'G': 'IOL', 'C': 'IOL', 'OL': 'OT', 'DE': 'EDGE', 'OLB': 'EDGE', 'EDGE': 'EDGE',
        'DT': 'DL', 'NT': 'DL', 'DL': 'DL', 'LB': 'LB', 'ILB': 'LB', 'CB': 'CB', 'DB': 'CB', 'S': 'S', 'SAF': 'S', 'FS': 'S', 'SS': 'S'}
ht_in = lambda h: (lambda m: int(m.group(1)) * 12 + int(m.group(2)) if m else None)(re.match(r'(\d)-(\d+)', str(h)))
KEYSTAT = {'QB': 'passYds', 'RB': 'rushYds', 'WR': 'recYds', 'TE': 'recYds'}
hist = []
for _, d in dp.iterrows():
    pos = HPOS.get(str(d.position).upper())
    if not pos: continue
    key = KEYSTAT.get(pos, 'tackles'); found = None
    for y in (int(d.season) - 1, int(d.season) - 2):  # final college season; one year back for 2020 opt-outs
        if y < 2016: break
        S = seasons[y]; c0 = S[S.nname == norm(d.pfr_player_name)]
        if len(c0) > 1: c0 = c0.sort_values(key, ascending=False, na_position='last').head(1)
        if len(c0) and (pos in ('OT', 'IOL') or (c0.iloc[0].get(key) or 0) > 0 or (c0.iloc[0].get('sacks') or 0) > 0):
            found = (y, c0.index[0], c0.iloc[0]); break
    c = cb[cb.pfr_id == d.pfr_player_id] if pd.notna(d.pfr_player_id) else cb.iloc[0:0]; c = c.iloc[0] if len(c) else None
    if found is None and pos not in ('OT', 'IOL'): continue
    y, aid, row = found if found else (int(d.season) - 1, None, None)
    meas = {k: float(c[src]) for k, src in [('forty', 'forty'), ('vertical', 'vertical'), ('broad', 'broad_jump'), ('bench', 'bench'), ('cone', 'cone'), ('shuttle', 'shuttle')] if c is not None and pd.notna(c[src])}
    car = career(aid, pos, y) if aid is not None and pos in ('WR', 'TE', 'RB') else []
    nfl = {'g': int(d.games) if pd.notna(d.games) else 0, 'st': int(d.seasons_started) if pd.notna(d.seasons_started) else 0,
           'pb': int(d.probowls) if pd.notna(d.probowls) else 0, 'ap': int(d.allpro) if pd.notna(d.allpro) else 0,
           'av': int(d.w_av) if pd.notna(d.w_av) else 0, 'to': int(d.to) if pd.notna(d.to) else None}
    hist.append({'id': f'hist-{d.pfr_player_id}', 'name': d.pfr_player_name, 'pos': pos, 'school': d.college, 'year': int(d.season), 'season': y,
                 'round': int(d['round']), 'pick': int(d.pick), 'team': d.team, 'age': int(d.age) if pd.notna(d.age) else None,
                 'ht': ht_in(c.ht) if c is not None and pd.notna(c.ht) else None, 'wt': float(c.wt) if c is not None and pd.notna(c.wt) else None,
                 'stats': pick(row, KEEP[pos]) if row is not None else {}, 'meas': meas, 'career': [{'s': x['s'], 'dom': x['dom']} for x in car if 'dom' in x], 'nfl': nfl})

data = {'built': pd.Timestamp.now('UTC').strftime('%Y-%m-%d'), 'statsThrough': str(pd.to_datetime(sched.loc[sched.index.isin(G26.game_id.unique()), 'start_date']).max().date()),
        'logKeys': LOG, 'current': records, 'historical': hist}
OUT.write_text(json.dumps(data, separators=(',', ':')))
print('current', len(records), '| historical', len(hist), '| unmatched', missing, '| size', OUT.stat().st_size // 1024, 'KB')
