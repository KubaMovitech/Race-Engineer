package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"time"
)

// What the app remembers (history, notes, tests, pairings, settings) lives in the browser, which can lose it: cleared
// data, another browser, a full disk. The app sends a copy here now and then and can take one back. The copies stay on
// this PC, in the program's data folder, and never go to the team.
//
//	GET  /backup            → {"ok":true,"dir":"…","files":[{"n":"a1b2c3-20261231-184200.json","s":12345,"t":1798…}]}  newest first
//	GET  /backup?name=…     → the copy
//	POST /backup?id=a1b2c3  → body = JSON; id = the browser it comes from
//
// Kept for each browser: the last 5 and the last one of each of the 14 most recent days. A browser that lost its data
// comes back with a new id, so an empty copy never pushes out the good ones.
const (
	backupLast = 5
	backupDays = 14
	backupMax  = 32 << 20
)

// -data: another folder for everything the program keeps on this PC. For the trials, which must not touch the real one
var dataDirF string

var backupDir = func() string { return filepath.Join(appDataDir(), "backup") }
var backupNow = time.Now
var backupID = regexp.MustCompile(`^[0-9a-f]{6}$`)
var backupName = regexp.MustCompile(`^([0-9a-f]{6})-(\d{8})-(\d{6})\.json$`)

type backupFile struct {
	N string `json:"n"`
	S int64  `json:"s"`
	T int64  `json:"t"`
}

func backupList(id string) []backupFile {
	out := []backupFile{}
	ents, _ := os.ReadDir(backupDir())
	for _, e := range ents {
		m := backupName.FindStringSubmatch(e.Name())
		if m == nil || (id != "" && m[1] != id) {
			continue
		}
		t, err := time.ParseInLocation("20060102150405", m[2]+m[3], time.Local)
		st, e2 := e.Info()
		if err == nil && e2 == nil {
			out = append(out, backupFile{e.Name(), st.Size(), t.Unix()})
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].T > out[j].T })
	return out
}

// backupSave writes a copy (complete or not at all) and drops the ones past the limits. Same content as the last: nothing to do.
func backupSave(id string, b []byte) error {
	dir := backupDir()
	if err := os.MkdirAll(dir, 0755); err != nil {
		return err
	}
	if l := backupList(id); len(l) > 0 {
		if old, err := os.ReadFile(filepath.Join(dir, l[0].N)); err == nil && bytes.Equal(old, b) {
			return nil
		}
	}
	p := filepath.Join(dir, id+"-"+backupNow().Format("20060102-150405")+".json")
	if err := os.WriteFile(p+".tmp", b, 0600); err != nil {
		os.Remove(p + ".tmp")
		return err
	}
	if err := os.Rename(p+".tmp", p); err != nil {
		os.Remove(p + ".tmp")
		return err
	}
	days := map[string]bool{}
	for i, f := range backupList(id) {
		d := f.N[7:15]
		if i >= backupLast && (days[d] || len(days) >= backupDays) {
			os.Remove(filepath.Join(dir, f.N))
		}
		days[d] = true
	}
	return nil
}

func handleBackup(w http.ResponseWriter, r *http.Request) {
	if !localOnly(w, r) {
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	fail := func(s string) { json.NewEncoder(w).Encode(M{"ok": false, "error": s}) }
	if demoMode && store == nil { // simulated data must not end up among the real copies
		fail("prova con dati simulati: nessuna copia")
		return
	}
	if r.Method == http.MethodPost {
		id := r.URL.Query().Get("id")
		b, err := io.ReadAll(io.LimitReader(r.Body, backupMax+1))
		if err != nil || !backupID.MatchString(id) || len(b) > backupMax || !json.Valid(b) {
			fail("copia non valida")
			return
		}
		if err := backupSave(id, b); err != nil {
			fail(err.Error())
			return
		}
		json.NewEncoder(w).Encode(M{"ok": true, "t": backupNow().Unix()})
		return
	}
	if n := r.URL.Query().Get("name"); n != "" {
		b, err := os.ReadFile(filepath.Join(backupDir(), n))
		if !backupName.MatchString(n) || err != nil {
			http.NotFound(w, r)
			return
		}
		w.Write(b)
		return
	}
	json.NewEncoder(w).Encode(M{"ok": true, "dir": backupDir(), "files": backupList("")})
}
