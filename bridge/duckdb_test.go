package main

import (
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// The reader is downloaded once, only if it is the expected file, and then works without internet.
func TestDuckReader(t *testing.T) {
	body, hits := "contenuto giusto", 0
	src := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { hits++; w.Write([]byte(body)) }))
	sum := sha256.Sum256([]byte("contenuto giusto"))
	dir, oldDir, oldSrc, oldFiles := t.TempDir(), duckDir, duckSource, duckFiles
	defer func() { duckDir, duckSource, duckFiles = oldDir, oldSrc, oldFiles }()
	duckDir, duckSource = func() string { return dir }, src.URL+"/"
	duckFiles = map[string]duckFile{"a.wasm": {hex.EncodeToString(sum[:]), "application/wasm", 1 << 20}}
	get := func(p string) *httptest.ResponseRecorder {
		w := httptest.NewRecorder()
		handleDuck(w, httptest.NewRequest("GET", p, nil))
		return w
	}
	at := "/duckdb/" + duckVersion + "/"
	body = "contenuto cambiato"
	if w := get(at + "a.wasm"); w.Code != http.StatusBadGateway {
		t.Fatalf("file diverso da quello atteso: servito (%d)", w.Code)
	}
	if e, _ := os.ReadDir(dir); len(e) != 0 {
		t.Fatalf("un file sbagliato è rimasto sul disco: %v", e)
	}
	body = "contenuto giusto"
	if w := get(at + "a.wasm"); w.Code != 200 || w.Body.String() != body || w.Header().Get("Content-Type") != "application/wasm" {
		t.Fatalf("file giusto non servito: %d", w.Code)
	}
	n := hits
	src.Close()
	duckGood = map[string]bool{} // as after a restart
	if w := get(at + "a.wasm"); w.Code != 200 || hits != n {
		t.Fatalf("senza internet: %d", w.Code)
	}
	os.WriteFile(filepath.Join(dir, "a.wasm"), []byte("rovinato"), 0644)
	duckGood = map[string]bool{}
	if w := get(at + "a.wasm"); w.Code == 200 {
		t.Fatal("un file rovinato sul disco non va servito")
	}
	for _, p := range []string{at + "..%2f..%2fconfig.json", at + "altro.js", "/duckdb/9.9.9/a.wasm"} {
		if w := get(p); w.Code != 404 {
			t.Fatalf("%s: %d", p, w.Code)
		}
	}
	if w := get(at + "duckdb.mjs"); w.Code != 200 || !strings.Contains(w.Body.String(), "AsyncDuckDB") {
		t.Fatal("il modulo del lettore non è nel programma")
	}
}
