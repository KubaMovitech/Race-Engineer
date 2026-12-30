#!/usr/bin/env python3
"""Write the synthetic run of make_fixture_ld.py as LMU's own telemetry database (.duckdb): same laps, same speeds, with the
place on the track, fuel and wind the way that file records them. Needs `pip install duckdb`.

usage: python3 tools/make_fixture_duckdb.py out.duckdb
"""
import os, sys, tempfile
import duckdb
from make_fixture_ld import build, HZ


def main(path):
    ch = build()
    n = len(ch['Ground Speed'])
    if os.path.exists(path):
        os.remove(path)
    db = duckdb.connect(path)
    db.execute('CREATE TABLE metadata(key VARCHAR, value VARCHAR)')
    db.execute('CREATE TABLE channelsList(channelName VARCHAR, frequency INTEGER, unit VARCHAR)')
    db.execute('CREATE TABLE eventsList(eventName VARCHAR, unit VARCHAR)')
    # the .ld says 27/10/2026 12:00:00 local time: here UTC, one hour before
    for k, v in {'TrackName': 'Fixture Raceway', 'TrackVenue': 'Fixture Raceway', 'DriverName': 'Test Driver', 'CarName': 'Test Car', 'RecordingTime': '2026-10-27T11_00_00Z'}.items():
        db.execute('INSERT INTO metadata VALUES (?, ?)', [k, v])
    t0 = 100.0

    # the values go through a text file: as parameters of the query they took 45 s here and many minutes on GitHub's computers
    def fill(name, kind, names, cols):
        with tempfile.TemporaryDirectory() as tmp:
            p = os.path.join(tmp, 'v.csv').replace('\\', '/')
            with open(p, 'w', newline='\n') as f:
                f.writelines(','.join(map(repr, r)) + '\n' for r in zip(*(map(float, c) for c in cols)))
            spec = ', '.join("'%s': '%s'" % (c, kind) for c in names)
            db.execute('CREATE TABLE "%s" AS SELECT * FROM read_csv(\'%s\', header=false, auto_detect=false, columns={%s})' % (name, p.replace("'", "''"), spec))

    def table(name, f, unit, cols):
        db.execute('INSERT INTO channelsList VALUES (?, ?, ?)', [name, f, unit])
        names = ['value'] if len(cols) == 1 else ['value%d' % (i + 1) for i in range(len(cols))]
        rows = len(cols[0])
        fill(name, 'FLOAT', names, cols)
        assert db.execute('SELECT count(*) FROM "%s"' % name).fetchone()[0] == rows

    def every(name, f, fn=lambda x: x):
        step = HZ // f
        return [fn(x) for x in ch[name][::step]]

    db.execute('INSERT INTO channelsList VALUES (?, ?, ?)', ['GPS Time', 50, 's'])
    fill('GPS Time', 'DOUBLE', ['value'], [[t0 + i / 50 for i in range(n)]])
    table('Ground Speed', 50, 'km/h', [every('Ground Speed', 50)])
    table('Throttle Pos Unfiltered', 50, '%', [every('Throttle Pos', 50)])
    table('Brake Pos Unfiltered', 50, '%', [every('Brake Pos', 50)])
    table('Steering Pos', 50, '', [every('Steering', 50)])
    table('G Force Lat', 50, 'G', [every('G Force Lat', 50)])
    table('G Force Long', 50, 'G', [every('G Force Long', 50, lambda x: -x)])
    table('GPS Latitude', 10, 'deg', [every('GPS Latitude', 10)])
    table('GPS Longitude', 10, 'deg', [every('GPS Longitude', 10, lambda x: x + 135)])
    table('Path Lateral', 10, 'm', [every('Path Lateral', 10)])
    table('Track Edge', 10, 'm', [every('Track Edge', 10)])
    table('Fuel Level', 10, 'l', [every('Fuel Level', 10)])
    table('Wind Speed', 10, 'm/s', [[7 + (i % 50) / 50 for i in range(n // 5)]])
    table('Virtual Energy', 10, '%', [[100 - i / (n / 5) * 40 for i in range(n // 5)]])
    for name, src, unit in [('Lap', 'Lap Number', ''), ('Lap Time', 'Last Laptime', 's'), ('Gear', 'Gear', ''), ('Current Sector', 'Current Sector', '')]:
        ts, v = [], []
        for i, x in enumerate(ch[src]):
            if not v or x != v[-1]:
                ts.append(t0 + i / HZ)
                v.append(float(x))
        db.execute('INSERT INTO eventsList VALUES (?, ?)', [name, unit])
        fill(name, 'DOUBLE', ['ts', 'value'], [ts, v])
    db.close()


if __name__ == '__main__':
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    main(sys.argv[1])
