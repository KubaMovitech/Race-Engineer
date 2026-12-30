package main

import (
	"crypto/sha256"
	"encoding/json"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

// The telemetries the user opens are read from where they are: the folders of the game. Here go only those that are not
// there (dragged in from somewhere else) and the reference laps, which must stay when the game's folders are cleaned.
//
//	PUT  /files?name=x.ld[&keep=1]  the bytes. When the game's folders have the same file (same name and same content) nothing
//	                                is kept: {"ok":true,"src":"ld","p":path in /ldlib}. Otherwise, or with keep: {"ok":true,"src":"files","p":name}
//	GET  /files?name=x.ld           the file
//	POST /files  {"del":"x.ld"}     removes it
//
// Only this PC, only the app (guard.go).
var filesDir = func() string { return filepath.Join(appDataDir(), "file") }

const fileMax = 1 << 30

var fileDevice = regexp.MustCompile(`(?i)^(con|prn|aux|nul|com\d|lpt\d)(\.|$)`)

// a plain name of a telemetry: it cannot point outside the folder
func fileNameOk(n string) bool {
	if n == "" || len(n) > 200 || n[0] == '.' || strings.ContainsAny(n, `/\:*?"<>|`) || fileDevice.MatchString(n) {
		return false
	}
	for _, c := range n {
		if c < 32 {
			return false
		}
	}
	return isLd(n) || strings.HasSuffix(strings.ToLower(n), ".duckdb.gz")
}

func fileSum(p string) (sum [32]byte, err error) {
	f, err := os.Open(p)
	if err != nil {
		return
	}
	defer f.Close()
	h := sha256.New()
	if _, err = io.Copy(h, f); err == nil {
		copy(sum[:], h.Sum(nil))
	}
	return
}

// the same file in the folders of the game: its path as /ldlib gives it, "" when there is none
func sameInGame(name string, size int64, sum [32]byte) (path string, t int64) {
	roots, err := telemetryRoots()
	if err != nil {
		return
	}
	for _, root := range roots {
		filepath.WalkDir(root.dir, func(p string, d fs.DirEntry, err error) error {
			if err != nil {
				return nil
			}
			rel, _ := filepath.Rel(root.dir, p)
			if d.IsDir() {
				if strings.Count(rel, string(filepath.Separator)) >= 3 { // as deep as the list of /ldlib
					return filepath.SkipDir
				}
				return nil
			}
			if !strings.EqualFold(d.Name(), name) || !isLd(p) {
				return nil
			}
			if fi, err := d.Info(); err == nil && fi.Size() == size {
				if s, err := fileSum(p); err == nil && s == sum {
					path, t = root.prefix+filepath.ToSlash(rel), fi.ModTime().Unix()
					return filepath.SkipAll
				}
			}
			return nil
		})
		if path != "" {
			return
		}
	}
	return
}

func handleFiles(w http.ResponseWriter, r *http.Request) {
	if !localOnly(w, r) {
		return
	}
	if store == nil { // the simulation keeps nothing
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	name := r.URL.Query().Get("name")
	if r.Method == http.MethodGet || r.Method == http.MethodHead {
		p := filepath.Join(filesDir(), name)
		if st, err := os.Stat(p); !fileNameOk(name) || err != nil || st.IsDir() {
			http.Error(w, "file non trovato", http.StatusNotFound)
			return
		}
		w.Header().Set("Content-Type", "application/octet-stream")
		http.ServeFile(w, r, p)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	fail := func(e string) { json.NewEncoder(w).Encode(M{"ok": false, "error": e}) }
	if r.Method == http.MethodPost {
		var q struct{ Del string }
		if json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&q) != nil || !fileNameOk(q.Del) {
			fail("nome non valido")
			return
		}
		if err := os.Remove(filepath.Join(filesDir(), q.Del)); err != nil && !os.IsNotExist(err) {
			fail(err.Error())
			return
		}
		json.NewEncoder(w).Encode(M{"ok": true})
		return
	}
	if r.Method != http.MethodPut || !fileNameOk(name) {
		fail("nome non valido")
		return
	}
	res, err := fileKeep(name, http.MaxBytesReader(w, r.Body, fileMax), r.ContentLength, r.URL.Query().Get("keep") == "1")
	if err != nil {
		fail(err.Error())
		return
	}
	json.NewEncoder(w).Encode(res)
}

// want = the size the page announced: a transfer cut half way must not take the place of a whole file
func fileKeep(name string, body io.Reader, want int64, keep bool) (M, error) {
	if err := os.MkdirAll(filesDir(), 0755); err != nil {
		return nil, err
	}
	f, err := os.CreateTemp(filesDir(), "arrivo-*.tmp")
	if err != nil {
		return nil, err
	}
	defer os.Remove(f.Name())
	h := sha256.New()
	n, err := io.Copy(io.MultiWriter(f, h), body)
	if e := f.Sync(); err == nil {
		err = e
	}
	if e := f.Close(); err == nil {
		err = e
	}
	if err == nil && (n == 0 || want >= 0 && n != want) {
		err = errString("file arrivato a metà")
	}
	if err != nil {
		return nil, err
	}
	var sum [32]byte
	copy(sum[:], h.Sum(nil))
	if !keep {
		if p, t := sameInGame(name, n, sum); p != "" {
			return M{"ok": true, "src": "ld", "p": p, "s": n, "t": t}, nil
		}
	}
	p := filepath.Join(filesDir(), name)
	if err := os.Rename(f.Name(), p); err != nil {
		return nil, err
	}
	// what is on the disk, read again
	if got, err := fileSum(p); err != nil || got != sum {
		return nil, errString("il file riletto non è uguale")
	}
	st, err := os.Stat(p)
	if err != nil {
		return nil, err
	}
	return M{"ok": true, "src": "files", "p": name, "s": n, "t": st.ModTime().Unix()}, nil
}
