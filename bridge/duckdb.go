package main

import (
	"crypto/sha256"
	_ "embed"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// The reader of the .duckdb telemetry (app/duck.js) runs in the browser. Its small part is in the program; the big one
// (34 MB) is downloaded once from the official package, checked against the fingerprint written here and kept in the
// program's data folder: from then on the files open without internet, whatever the browser forgets.
//
//	GET /duckdb/1.32.0/<file>
const duckVersion = "1.32.0"

//go:embed duckdb/duckdb.mjs
var duckModule []byte

type duckFile struct {
	sha, ctype string
	max        int64
}

var duckFiles = map[string]duckFile{
	"duckdb-eh.wasm":              {"4c221bfa59c11f24dbd750e70c90b9252eca6eec5633936e6a2ec766e55fd879", "application/wasm", 64 << 20},
	"duckdb-browser-eh.worker.js": {"f8ab72b6b90b3ad83077d47426d4a99d5d9a4c7e07cba1a2be37d655adc7c1ab", "text/javascript; charset=utf-8", 4 << 20},
}
var duckSource = "https://cdn.jsdelivr.net/npm/@duckdb/duckdb-wasm@" + duckVersion + "/dist/"
var duckDir = func() string { return filepath.Join(appDataDir(), "duckdb", duckVersion) }
var duckMu sync.Mutex
var duckGood = map[string]bool{} // checked since the program started

func duckSum(p string) string {
	f, err := os.Open(p)
	if err != nil {
		return ""
	}
	defer f.Close()
	h := sha256.New()
	if _, err := io.Copy(h, f); err != nil {
		return ""
	}
	return hex.EncodeToString(h.Sum(nil))
}

// duckGet gives the path of a file of the reader, downloading it when it is not there or is not the right one.
func duckGet(name string) (string, error) {
	want, ok := duckFiles[name]
	if !ok {
		return "", errors.New("file sconosciuto")
	}
	duckMu.Lock()
	defer duckMu.Unlock()
	p := filepath.Join(duckDir(), name)
	if _, err := os.Stat(p); err == nil && (duckGood[p] || duckSum(p) == want.sha) {
		duckGood[p] = true
		return p, nil
	}
	if err := os.MkdirAll(duckDir(), 0755); err != nil {
		return "", err
	}
	r, err := (&http.Client{Timeout: 4 * time.Minute}).Get(duckSource + name)
	if err != nil {
		return "", err
	}
	defer r.Body.Close()
	if r.StatusCode != http.StatusOK {
		return "", fmt.Errorf("scaricamento: %s", r.Status)
	}
	t, err := os.CreateTemp(duckDir(), name+".*")
	if err != nil {
		return "", err
	}
	defer os.Remove(t.Name())
	h := sha256.New()
	_, err = io.Copy(io.MultiWriter(t, h), io.LimitReader(r.Body, want.max))
	if e := t.Close(); err == nil {
		err = e
	}
	if err != nil {
		return "", err
	}
	if hex.EncodeToString(h.Sum(nil)) != want.sha {
		return "", errors.New("il file scaricato non è quello atteso")
	}
	if err := os.Rename(t.Name(), p); err != nil {
		return "", err
	}
	duckGood[p] = true
	return p, nil
}

func handleDuck(w http.ResponseWriter, r *http.Request) {
	name, ok := strings.CutPrefix(r.URL.Path, "/duckdb/"+duckVersion+"/")
	if !ok || r.Method != http.MethodGet && r.Method != http.MethodHead {
		http.NotFound(w, r)
		return
	}
	if name == "duckdb.mjs" {
		w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
		w.Header().Set("Cache-Control", "no-cache")
		w.Write(duckModule)
		return
	}
	f, ok := duckFiles[name]
	if !ok {
		http.NotFound(w, r)
		return
	}
	p, err := duckGet(name)
	if err != nil {
		http.Error(w, "lettore DuckDB non disponibile: "+err.Error(), http.StatusBadGateway)
		return
	}
	w.Header().Set("Content-Type", f.ctype)
	w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	http.ServeFile(w, r, p)
}

// duckPrefetch gets the reader ready in the background, only for who has .duckdb files in the game's folder.
func duckPrefetch(have func() bool) {
	if !have() {
		return
	}
	for n := range duckFiles {
		if _, err := duckGet(n); err != nil {
			return // no internet now: the app tries again when a file is opened
		}
	}
}
