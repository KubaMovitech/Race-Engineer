package main

import (
	"encoding/json"
	"html"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"unicode/utf8"
)

// The game's results (UserData\Log\Results\*.xml) seen from the app, like the telemetry: the list (path, size,
// time, with track, date, sessions and the player's own laps) and each file on request. The app attaches
// the results of the same session when it opens a telemetry, and lists them in the Libreria. Only to this PC.

func resultsDir() string {
	ud, _ := userData.Load().(string)
	if ud == "" {
		return ""
	}
	d := filepath.Join(ud, "Log", "Results")
	if st, err := os.Stat(d); err == nil && st.IsDir() {
		return d
	}
	return ""
}

func isResults(p string) bool { return strings.HasSuffix(strings.ToLower(p), ".xml") }

type resMeta struct {
	Venue  string   `json:"venue,omitempty"`
	Course string   `json:"course,omitempty"` // the layout: the name MoTeC gives to the track
	Time   string   `json:"time,omitempty"`
	T0     int64    `json:"t0,omitempty"` // start (unix)
	Mp     bool     `json:"mp,omitempty"` // online session
	Sess   []string `json:"sess,omitempty"`
	Me     []resMe  `json:"me,omitempty"` // the player's part of each session
	drv    []resMe
}

// one driver in one session: what the Libreria needs to say how it went without opening the file
type resMe struct {
	Sess string   `json:"s"`
	T0   int64    `json:"t0,omitempty"` // start of the session: the zero of the lap clock
	N    int      `json:"n"`            // drivers in the session
	Car  string   `json:"car,omitempty"`
	Cls  string   `json:"cls,omitempty"`
	Pos  int      `json:"pos,omitempty"`
	CPos int      `json:"cpos,omitempty"`
	Best float64  `json:"best,omitempty"`
	Laps []resLap `json:"laps,omitempty"`
	name string
}

// a lap as [time or null, start on the session clock or null, tyre]
type resLap struct {
	Time, Et float64
	Tyre     string
}

func (l resLap) MarshalJSON() ([]byte, error) {
	n := func(v float64) any {
		if v < 0 {
			return nil
		}
		return v
	}
	return json.Marshal([]any{n(l.Time), n(l.Et), l.Tyre})
}

var (
	resMetaCache sync.Map
	resSessRe    = regexp.MustCompile(`<(Practice\d*|Qualify\d*|Warmup|Race\d*)>`)
	resLapRe     = regexp.MustCompile(`<Lap ([^>]*)>([^<]*)</Lap>`)
	resAttrRe    = regexp.MustCompile(`(\w+)="([^"]*)"`)
	resNumRe     = regexp.MustCompile(`#\d+$`)
)

// text of the first <tag> in x
func xmlTag(x, tag string) string {
	i := strings.Index(x, "<"+tag+">")
	if i < 0 {
		return ""
	}
	x = x[i+len(tag)+2:]
	j := strings.IndexByte(x, '<')
	if j < 0 {
		return ""
	}
	return strings.TrimSpace(html.UnescapeString(x[:j]))
}

// a driver as the app compares them: lower case, without the «#1234» the game adds to equal names
func drvKey(s string) string {
	return strings.ToLower(strings.TrimSpace(resNumRe.ReplaceAllString(strings.TrimSpace(s), "")))
}

func parseResDriver(x string) resMe {
	atoi := func(s string) int { n, _ := strconv.Atoi(s); return n }
	d := resMe{name: drvKey(xmlTag(x, "Name")), Car: xmlTag(x, "CarType"), Cls: xmlTag(x, "CarClass"), Pos: atoi(xmlTag(x, "Position")), CPos: atoi(xmlTag(x, "ClassPosition"))}
	if d.Car == "" {
		d.Car = xmlTag(x, "VehName")
	}
	d.Best, _ = strconv.ParseFloat(xmlTag(x, "BestLapTime"), 64)
	if d.Best < 0 {
		d.Best = 0
	}
	for _, m := range resLapRe.FindAllStringSubmatch(x, -1) {
		l := resLap{Time: -1, Et: -1}
		if v, err := strconv.ParseFloat(strings.TrimSpace(m[2]), 64); err == nil && v > 0 {
			l.Time = v
		}
		for _, a := range resAttrRe.FindAllStringSubmatch(m[1], -1) {
			switch a[1] {
			case "et":
				if v, err := strconv.ParseFloat(a[2], 64); err == nil {
					l.Et = v
				}
			case "fcompound":
				l.Tyre = a[2][strings.LastIndexByte(a[2], ',')+1:]
			}
		}
		d.Laps = append(d.Laps, l)
	}
	return d
}

// text of the file: UTF-8 when valid, else latin-1 (older results files)
func resText(b []byte) string {
	if utf8.Valid(b) {
		return string(b)
	}
	r := make([]rune, 0, len(b))
	for _, c := range b {
		r = append(r, rune(c))
	}
	return string(r)
}

// track, date, sessions and the laps of every human driver, read once per file
func readResMeta(full string, s, t int64) resMeta {
	k := metaKey{full, s, t}
	if v, ok := resMetaCache.Load(k); ok {
		return v.(resMeta)
	}
	m := resMeta{}
	if b, err := os.ReadFile(full); err == nil {
		m = parseResMeta(resText(b))
	}
	resMetaCache.Store(k, m)
	return m
}

func parseResMeta(x string) resMeta {
	unix := func(s string) int64 { n, _ := strconv.ParseInt(s, 10, 64); return n }
	heads := resSessRe.FindAllStringSubmatchIndex(x, -1)
	top := x
	if len(heads) > 0 {
		top = x[:heads[0][0]]
	}
	m := resMeta{Venue: xmlTag(top, "TrackVenue"), Course: xmlTag(top, "TrackCourse"), Time: xmlTag(top, "TimeString"), T0: unix(xmlTag(top, "DateTime")), Mp: strings.EqualFold(xmlTag(top, "Setting"), "Multiplayer")}
	if m.Course == m.Venue {
		m.Course = ""
	}
	seen := map[string]bool{}
	for i, h := range heads {
		name, end := x[h[2]:h[3]], len(x)
		if i+1 < len(heads) {
			end = heads[i+1][0]
		}
		if !seen[name] {
			seen[name] = true
			m.Sess = append(m.Sess, name)
		}
		body := x[h[1]:end]
		first := strings.Index(body, "<Driver>")
		if first < 0 {
			continue
		}
		t0 := unix(xmlTag(body[:first], "DateTime"))
		parts := strings.Split(body[first:], "<Driver>")[1:]
		for _, p := range parts {
			if xmlTag(p, "isPlayer") != "1" {
				continue
			}
			d := parseResDriver(p)
			d.Sess, d.T0, d.N = name, t0, len(parts)
			if d.T0 == 0 {
				d.T0 = m.T0
			}
			m.drv = append(m.drv, d)
		}
	}
	return m
}

// the names in the headers of the MoTeC files this PC recorded (not the shops' ones, in another folder)
func recordedDrivers() map[string]bool {
	out := map[string]bool{}
	dir := gameLogDir()
	if dir == "" {
		return out
	}
	l, _ := os.ReadDir(dir)
	for _, e := range l {
		if e.IsDir() || !strings.HasSuffix(strings.ToLower(e.Name()), ".ld") {
			continue
		}
		if fi, err := e.Info(); err == nil && fi.Size() > 0 {
			if d := drvKey(readLdMeta(filepath.Join(dir, e.Name()), fi.Size(), fi.ModTime().Unix()).Driver); d != "" {
				out[d] = true
			}
		}
	}
	return out
}

// Online, isPlayer marks every human. The one at this PC is the name written in its MoTeC files; without them, the name
// found in most results files, and nobody while two names are equal: no data is better than another driver's.
func ownDriver(files []resMeta, recorded map[string]bool) string {
	n := map[string]int{}
	for _, f := range files {
		seen := map[string]bool{}
		for _, d := range f.drv {
			if d.name != "" && !seen[d.name] {
				seen[d.name] = true
				n[d.name]++
			}
		}
	}
	pick := func(ok func(string) bool) (string, bool) {
		best, tie := "", false
		for k, v := range n {
			if !ok(k) || v < n[best] {
				continue
			}
			tie = best != "" && v == n[best]
			best = k
		}
		return best, tie
	}
	if best, tie := pick(func(k string) bool { return recorded[k] }); best != "" && !tie {
		return best
	}
	if best, tie := pick(func(string) bool { return true }); !tie {
		return best
	}
	return ""
}

type resEntry struct {
	svmEntry
	resMeta
}

func listResults(base string) []resEntry {
	files := []resEntry{}
	filepath.WalkDir(base, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		rel, _ := filepath.Rel(base, p)
		if d.IsDir() {
			if strings.Count(rel, string(filepath.Separator)) >= 2 {
				return filepath.SkipDir
			}
			return nil
		}
		if !isResults(p) || len(files) >= 5000 {
			return nil
		}
		if fi, err := d.Info(); err == nil && fi.Size() > 0 && fi.Size() < 64<<20 {
			files = append(files, resEntry{svmEntry: svmEntry{filepath.ToSlash(rel), fi.Size(), fi.ModTime().Unix()}})
		}
		return nil
	})
	// the first time every file is read (150 MB on a PC used for a year): a few at a time
	var wg sync.WaitGroup
	slots := make(chan struct{}, 4)
	metas := make([]resMeta, len(files))
	for i := range files {
		wg.Add(1)
		slots <- struct{}{}
		go func(i int) {
			defer func() { <-slots; wg.Done() }()
			metas[i] = readResMeta(filepath.Join(base, filepath.FromSlash(files[i].P)), files[i].S, files[i].T)
		}(i)
	}
	wg.Wait()
	me := ownDriver(metas, recordedDrivers())
	for i, m := range metas {
		for _, d := range m.drv {
			if me != "" && d.name == me {
				m.Me = append(m.Me, d)
			}
		}
		files[i].resMeta = m
	}
	return files
}

// the results are read as soon as the program starts, so the Libreria finds them ready
func warmLibrary() {
	if base := resultsDir(); base != "" {
		listResults(base)
	}
}

// GET /reslib → {"ok":true,"dir":"…\\Log\\Results","files":[{"p":"2026_12_15_22_16_45-36P1.xml","s":51234,"t":1765837000,"venue":"…","course":"…","time":"…","t0":1765836000,"sess":["Practice1"],"me":[{"s":"Practice1","t0":…,"n":29,"car":"…","cls":"Hyper","best":75.84,"laps":[[75.91,1388.2,"Hard"]]}]}]}
func handleResLib(w http.ResponseWriter, r *http.Request) {
	if !localOnly(w, r) {
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	base := resultsDir()
	if base == "" {
		json.NewEncoder(w).Encode(M{"ok": false, "error": "cartella Log\\Results di LMU non trovata: il gioco la crea alla fine della prima sessione"})
		return
	}
	json.NewEncoder(w).Encode(M{"ok": true, "dir": base, "files": listResults(base)})
}

// GET /reslib/file?p=<path from the list> → the .xml file
func handleResFile(w http.ResponseWriter, r *http.Request) {
	if !localOnly(w, r) {
		return
	}
	base := resultsDir()
	if base == "" {
		http.Error(w, "cartella dei risultati non trovata", http.StatusNotFound)
		return
	}
	rel := filepath.FromSlash(r.URL.Query().Get("p"))
	full := filepath.Join(base, rel)
	if rel == "" || !isResults(full) || !strings.HasPrefix(full, base+string(filepath.Separator)) {
		http.Error(w, "file non valido", http.StatusBadRequest)
		return
	}
	st, err := os.Stat(full)
	if err != nil || st.IsDir() || st.Size() >= 64<<20 {
		http.Error(w, "file non trovato", http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "application/xml")
	w.Header().Set("Cache-Control", "no-store")
	http.ServeFile(w, r, full)
}
