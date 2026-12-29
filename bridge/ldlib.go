package main

import (
	"encoding/json"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// The game's telemetry folders seen from the app, like the setup library: the list of .ld (MoTeC) and .duckdb
// (LMU's own format) files (path, size, time) and each file on request, so new sessions arrive by themselves.
// Two places: UserData\Telemetry (the .duckdb, and the .ld when MoTeC writes there) and the game's own LOG folder
// (<Le Mans Ultimate>\LOG, where the MoTeC export writes the .ld). Paths from LOG start with "LOG:/" (a colon
// cannot be in a Windows file name, so they never clash with a subfolder of Telemetry).
// The subfolder "Riferimenti" holds reference laps (e.g. the shops' telemetry) to compare with. The setup shops also put
// their telemetry beside the setups (UserData\player\Settings\<pista>): listed with "SET:/" in front, always references.
// Like the setups, these files answer only to this PC.

const refDir = "Riferimenti"

func telemetryDir() (string, error) {
	ud, _ := userData.Load().(string)
	if ud == "" {
		return "", errString("apri Le Mans Ultimate una volta con il bridge acceso: serve per trovare la cartella del gioco")
	}
	d := filepath.Join(ud, "Telemetry")
	if st, err := os.Stat(d); err != nil || !st.IsDir() {
		return "", errString("cartella Telemetry di LMU non trovata: attiva la registrazione della telemetria nelle opzioni del gioco")
	}
	// the place for the reference laps, ready for the user
	os.MkdirAll(filepath.Join(d, refDir), 0755)
	return d, nil
}

const (
	logPrefix = "LOG:/"
	setPrefix = "SET:/"
)

// <Le Mans Ultimate>\LOG next to UserData, when it is there
func gameLogDir() string {
	ud, _ := userData.Load().(string)
	if ud == "" {
		return ""
	}
	d := filepath.Join(filepath.Dir(ud), "LOG")
	if st, err := os.Stat(d); err == nil && st.IsDir() {
		return d
	}
	return ""
}

type telRoot struct{ prefix, dir string }

// the telemetry folders that exist; the error of UserData\Telemetry only when neither is there
func telemetryRoots() ([]telRoot, error) {
	roots := []telRoot{}
	d, err := telemetryDir()
	if err == nil {
		roots = append(roots, telRoot{"", d})
	}
	if l := gameLogDir(); l != "" {
		roots = append(roots, telRoot{logPrefix, l})
	}
	if d, err := settingsDir(); err == nil {
		roots = append(roots, telRoot{setPrefix, d})
	}
	if len(roots) == 0 || (len(roots) == 1 && roots[0].prefix == setPrefix && err != nil) {
		return nil, err
	}
	return roots, nil
}

type errString string

func (e errString) Error() string { return string(e) }

func isLd(p string) bool {
	l := strings.ToLower(p)
	return strings.HasSuffix(l, ".ld") || strings.HasSuffix(l, ".ld.gz") || isDuck(l)
}

func isDuck(p string) bool { return strings.HasSuffix(strings.ToLower(p), ".duckdb") }

// GET /ldlib → {"ok":true,"dir":"…\\Telemetry","files":[{"p":"2026-10-18 - 16-10-41 - Monza - P1.ld","s":30593710,"t":1760000000,"venue":"Monza","car":"…","driver":"…","date":"…","time":"…"}]}
func handleLdLib(w http.ResponseWriter, r *http.Request) {
	if !localOnly(w, r) {
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	roots, err := telemetryRoots()
	if err != nil {
		json.NewEncoder(w).Encode(M{"ok": false, "error": err.Error()})
		return
	}
	type ldEntry struct {
		svmEntry
		ldMeta
		ldxMeta
		// the game is still writing it (changed in the last 15 s): the app waits before opening it
		W bool `json:"w,omitempty"`
	}
	now := time.Now()
	files := []ldEntry{}
	dirs := []string{}
	for _, root := range roots {
		base := root.dir
		if root.prefix != setPrefix {
			dirs = append(dirs, base)
		}
		filepath.WalkDir(base, func(p string, d fs.DirEntry, err error) error {
			if err != nil {
				return nil
			}
			rel, _ := filepath.Rel(base, p)
			if d.IsDir() {
				if strings.Count(rel, string(filepath.Separator)) >= 3 {
					return filepath.SkipDir
				}
				return nil
			}
			if !isLd(p) || len(files) >= 5000 {
				return nil
			}
			if fi, err := d.Info(); err == nil && fi.Size() > 0 && fi.Size() < 1<<30 {
				// a .duckdb with its .wal beside it is still open in the game
				busy := now.Sub(fi.ModTime()) < 15*time.Second
				if isDuck(p) {
					if _, err := os.Stat(p + ".wal"); err == nil {
						busy = true
					}
				}
				// with the track, car, driver and date of the header, so the app can sort them without opening them
				files = append(files, ldEntry{svmEntry{root.prefix + filepath.ToSlash(rel), fi.Size(), fi.ModTime().Unix()}, readLdMeta(p, fi.Size(), fi.ModTime().Unix()), readLdx(p), busy})
			}
			return nil
		})
	}
	json.NewEncoder(w).Encode(M{"ok": true, "dir": dirs[0], "dirs": dirs, "files": files})
}

// GET /ldlib/file?p=<path from the list> → the .ld or .duckdb file
func handleLdFile(w http.ResponseWriter, r *http.Request) {
	if !localOnly(w, r) {
		return
	}
	q := r.URL.Query().Get("p")
	var base string
	if strings.HasPrefix(q, logPrefix) {
		q, base = strings.TrimPrefix(q, logPrefix), gameLogDir()
	} else if strings.HasPrefix(q, setPrefix) {
		q = strings.TrimPrefix(q, setPrefix)
		if d, err := settingsDir(); err == nil {
			base = d
		}
	} else if d, err := telemetryDir(); err == nil {
		base = d
	}
	if base == "" {
		http.Error(w, "cartella delle telemetrie non trovata", http.StatusNotFound)
		return
	}
	rel := filepath.FromSlash(q)
	full := filepath.Join(base, rel)
	if rel == "" || !isLd(full) || !strings.HasPrefix(full, base+string(filepath.Separator)) {
		http.Error(w, "file non valido", http.StatusBadRequest)
		return
	}
	st, err := os.Stat(full)
	if err != nil || st.IsDir() || st.Size() >= 1<<30 {
		http.Error(w, "file non trovato", http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "application/octet-stream")
	w.Header().Set("Cache-Control", "no-store")
	http.ServeFile(w, r, full)
}
