#!/usr/bin/env python3
"""Prova l'unione MoTeC + DuckDB sui file veri di questo PC (non gira online: i file veri non stanno nel progetto).

uso: python3 tools/banco_unione.py [--gioco "D:/.../Le Mans Ultimate"] [--coppie 72] [--processi 8]

Prende le uscite registrate nei due formati (stesso orario nel nome dei file), un campione su tutte le piste e tutte le
classi, e controlla che ognuna venga unita; poi mette ogni DuckDB accanto al MoTeC di altre due uscite, con data, pista e
nomi resi uguali, e controlla che non vengano mai unite. Stampa solo numeri: niente nomi, niente percorsi. Le copie di
lavoro stanno in una cartella temporanea, senza nome del pilota né SteamID, cancellata alla fine.
Servono Node e `pip install duckdb`.
"""
import argparse, array, collections, datetime as D, json, os, re, subprocess, sys, tempfile
from concurrent.futures import ProcessPoolExecutor

KEEP = {'GPS Time', 'Ground Speed', 'Lap Dist', 'Brake Pos', 'Brake Pos Unfiltered', 'Throttle Pos', 'Throttle Pos Unfiltered', 'Steering Pos', 'GPS Latitude', 'GPS Longitude',
        'Path Lateral', 'Track Edge', 'Fuel Level', 'Lap', 'Lap Time', 'In Pits', 'Current Sector'}
META = {'TrackName', 'TrackVenue', 'TrackLayout', 'CarClass', 'SessionType', 'RecordingTime'}


def game():
    for d in 'CDEFGH':
        for p in ('SteamLibrary/steamapps', 'Program Files (x86)/Steam/steamapps', 'Steam/steamapps'):
            q = f'{d}:/{p}/common/Le Mans Ultimate'
            if os.path.isdir(q + '/LOG'):
                return q
    return None


def pick(L, want):
    ld, dk = [], []
    for f in os.listdir(L + '/LOG'):
        m = re.match(r'(\d{4})-(\d\d)-(\d\d) - (\d\d)-(\d\d)-(\d\d) - .*\.ld$', f)
        if m:
            ld.append((D.datetime(*map(int, m.groups())).astimezone(), f))
    for f in os.listdir(L + '/UserData/Telemetry'):
        m = re.match(r'(.*)_\w_(\d{4})-(\d\d)-(\d\d)T(\d\d)_(\d\d)_(\d\d)Z\.duckdb$', f)
        if m and os.path.getsize(f'{L}/UserData/Telemetry/{f}') < 26e6:
            dk.append((D.datetime(*map(int, m.groups()[1:]), tzinfo=D.timezone.utc), f, m.group(1)))
    by, used = collections.defaultdict(list), set()
    for t, f, tr in sorted(dk):
        b = min(ld, key=lambda x: abs((x[0] - t).total_seconds()), default=None)
        if b and abs((b[0] - t).total_seconds()) <= 3 and b[1] not in used:
            used.add(b[1])
            by[tr].append((f, b[1]))
    # the same number from every track, as far as it goes
    out, k = [], 0
    while len(out) < want and any(len(v) > k for v in by.values()):
        out += [v[-1 - k] for v in by.values() if len(v) > k]
        k += 1
    return out[:want], len(by)


def dump(a):
    import duckdb
    src, out = a
    q = lambda n: '"' + n.replace('"', '""') + '"'
    c = duckdb.connect(src, read_only=True)
    have = KEEP & {r[0] for r in c.execute('select table_name from information_schema.tables').fetchall()}
    J = {'meta': {k: v for k, v in c.execute('select key,value from metadata').fetchall() if k in META}, 'chans': [], 'events': []}
    pos = 0
    with open(out + '.bin', 'wb') as b:
        def cols(n, extra=()):
            nonlocal pos
            cs = [*extra, *[r[1] for r in c.execute(f'pragma table_info({q(n)})').fetchall() if r[1].startswith('value')]]
            rows, o = c.execute(f"select {','.join(map(q, cs))} from {q(n)}").fetchall(), {}
            for j, x in enumerate(cs):
                v = array.array('d', [float('nan') if r[j] is None else float(r[j]) for r in rows])
                b.write(v.tobytes())
                o[x] = [pos, len(v)]
                pos += len(v)
            return o
        for n, f, u in c.execute('select channelName,frequency,unit from channelsList').fetchall():
            if n in have:
                J['chans'].append({'name': n, 'f': f, 'unit': u or '', 'cols': cols(n)})
        for n, u in c.execute('select eventName,unit from eventsList').fetchall():
            if n in have:
                o = cols(n, ['ts'])
                J['events'].append({'name': n, 'unit': u or '', 'ts': o.pop('ts'), 'cols': o})
    c.close()
    json.dump(J, open(out + '.json', 'w'))
    return J['meta'].get('CarClass') or '?'


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--gioco', default=game())
    p.add_argument('--coppie', type=int, default=72)
    p.add_argument('--processi', type=int, default=min(8, max(1, (os.cpu_count() or 2) // 2)))
    a = p.parse_args()
    if not a.gioco:
        sys.exit('Cartella di Le Mans Ultimate non trovata: indicala con --gioco')
    pairs, tracks = pick(a.gioco, a.coppie)
    if len(pairs) < 3:
        sys.exit('Troppo poche uscite registrate nei due formati')
    with tempfile.TemporaryDirectory(prefix='banco-unione-') as T:
        with ProcessPoolExecutor(a.processi) as ex:
            cls = collections.Counter(ex.map(dump, [(f'{a.gioco}/UserData/Telemetry/{d}', f'{T}/{i}') for i, (d, _) in enumerate(pairs)]))
        json.dump([f'{a.gioco}/LOG/{m}' for _, m in pairs], open(T + '/motec.json', 'w'))
        js = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'banco_unione.js')
        run = [subprocess.Popen(['node', '--max-old-space-size=3000', js, T, str(k), str(a.processi)], stdout=subprocess.PIPE, text=True, encoding='utf-8') for k in range(a.processi)]
        R = [json.loads(l) for r in run for l in r.communicate()[0].splitlines() if l.startswith('{')]
    same, other = [r for r in R if r['k'] == 'vera'], [r for r in R if r['k'] == 'falsa']
    ok, wrong = [r for r in same if r['st'] == 'ok'], [r for r in other if r['st'] != 'no']
    ev = sorted(r['ev'] for r in ok)
    print(f"{len(pairs)} uscite su {tracks} piste · classi: {', '.join(f'{k} {v}' for k, v in cls.most_common())}")
    print(f"unite {len(ok)} su {len(same)} · scarto di velocità: mediana {ev[len(ev)//2]:.3f}, massimo {ev[-1]:.3f} km/h · senza giri completi {sum(1 for r in ok if not r['pairs'])}" if ok else 'nessuna unita')
    fe = [r['ev'] for r in other if r.get('ev')]
    print(f"coppie sbagliate unite {len(wrong)} su {len(other)}" + (f" · scarto minimo {min(fe):.2f} km/h" if fe else ''))
    geo = [r['geo'] for r in ok if r.get('geo')]
    if geo:
        print(f"posizione unita in {len(geo)} uscite · residuo massimo {max(geo):.2f} m")
    lt = sorted(abs(x) for r in ok for x in r['ms'])
    if lt:
        print(f"tempi sul giro, MoTeC contro gioco: mediana {lt[len(lt)//2]:.1f} ms, massimo {lt[-1]:.1f} ms su {len(lt)} giri")
    bad = [r for r in same if r['st'] != 'ok'] + wrong + [r for r in R if r['k'] == 'errore']
    for r in bad[:12]:
        print('  da guardare:', r)
    sys.exit(1 if bad or len(same) != len(pairs) else 0)
