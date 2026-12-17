package main

import (
	"encoding/json"
	"html"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"unicode/utf8"
)

// The game's results (UserData\Log\Results\*.xml) seen from the app, like the telemetry: the list (path, size,
// time, with track, date and sessions read from the top of each file) and each file on request. The app attaches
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
	Venue string   `json:"venue,omitempty"`
	Time  string   `json:"time,omitempty"`
	Sess  []string `json:"sess,omitempty"`
}

var (
	resMetaCache sync.Map
	resVenueRe   = regexp.MustCompile(`<TrackVenue>([^<]*)</TrackVenue>`)
	resTimeRe    = regexp.MustCompile(`<TimeString>([^<]*)</TimeString>`)
	resSessRe    = regexp.MustCompile(`<(Practice\d*|Qualify\d*|Warmup|Race\d*)>`)
)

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

// track, date and sessions from the first 64 KB (the header and the start of each session are there)
func readResMeta(full string, s, t int64) resMeta {
	k := metaKey{full, s, t}
	if v, ok := resMetaCache.Load(k); ok {
		return v.(resMeta)
	}
	m := resMeta{}
	if f, err := os.Open(full); err == nil {
		b, _ := io.ReadAll(io.LimitReader(f, 64<<10))
		f.Close()
		x := resText(b)
		if v := resVenueRe.FindStringSubmatch(x); v != nil {
			m.Venue = strings.TrimSpace(html.UnescapeString(v[1]))
		}
		if v := resTimeRe.FindStringSubmatch(x); v != nil {
			m.Time = strings.TrimSpace(v[1])
		}
		seen := map[string]bool{}
		for _, v := range resSessRe.FindAllStringSubmatch(x, -1) {
			if !seen[v[1]] {
				seen[v[1]] = true
				m.Sess = append(m.Sess, v[1])
			}
		}
	}
	resMetaCache.Store(k, m)
	return m
}

// GET /reslib → {"ok":true,"dir":"…\\Log\\Results","files":[{"p":"2026_12_15_22_16_45-36P1.xml","s":51234,"t":1765837000,"venue":"…","time":"…","sess":["Practice1"]}]}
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
	type resEntry struct {
		svmEntry
		resMeta
	}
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
			files = append(files, resEntry{svmEntry{filepath.ToSlash(rel), fi.Size(), fi.ModTime().Unix()}, readResMeta(p, fi.Size(), fi.ModTime().Unix())})
		}
		return nil
	})
	json.NewEncoder(w).Encode(M{"ok": true, "dir": base, "files": files})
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
