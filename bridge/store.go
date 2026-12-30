package main

import (
	"bytes"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

// What the app remembers (history, notes, tests, pairings, settings) is kept here, in a folder of this PC, and no longer
// in the browser. One file for each entry: {"k":key,"t":time,"v":text}; the name is a fingerprint of the key, because
// Windows does not tell capitals from small letters. A damaged file loses one entry, which comes back from the last copy.
// The page gets everything written inside itself (storePage), so it can read it at once as it did from the browser.
//
//	GET  /store        → {"id":"…","rev":n,"data":{key:text},"t":{key:ms}}      ?rev=n → only what changed since n, 204 for nothing
//	POST /store?page=x → body {"set":{key:text},"base":{key:n}}; {"ok":true,"rev":n}, or {"ok":false,"bad":{key:reason}}: the others are saved.
//	                     base = the rev the page knew when it changed that entry (sent for the collections). When somebody else has
//	                     changed it since, it is not saved: "late":{key:text now}, and the page joins the two and sends again
//	POST /store/copy   → a copy now, in the folder of backup.go
//
// Only this PC. Nothing here goes to the team: Hub.send speaks only to the pages of this PC.
const (
	storePrefix = "pitwall:"
	storeMax    = 16 << 20 // one entry
	storeBody   = 64 << 20 // one request
	storeID     = "000000" // the id of its copies among those of the browsers (backup.go)
	storeMark   = "<!--DE_STORE-->"
	storeTell   = 256 << 10 // a bigger change is announced and not sent: the pages read it
)

type storeEntry struct {
	K string `json:"k"`
	T int64  `json:"t"`
	R int64  `json:"r"` // rev of its last change
	V string `json:"v"`
}

type Store struct {
	mu    sync.Mutex
	dir   string
	id    string
	m     map[string]storeEntry
	rev   int64 // grows at every change, and from one start to the next
	dirty bool  // changed since the last copy
}

var store *Store // nil = the app keeps using the browser (simulation, folder that cannot be written)

func storeFile(k string) string {
	h := sha256.Sum256([]byte(k))
	return hex.EncodeToString(h[:12]) + ".json"
}

// complete or not at all, and really on disk before it takes the place of the old one
var writeWhole = func(p string, b []byte) error {
	f, err := os.OpenFile(p+".tmp", os.O_CREATE|os.O_TRUNC|os.O_WRONLY, 0600)
	if err == nil {
		_, err = f.Write(b)
		if e := f.Sync(); err == nil {
			err = e
		}
		if e := f.Close(); err == nil {
			err = e
		}
		for i := 0; err == nil; i++ { // an antivirus may be reading the old one: try again for a moment
			if e := os.Rename(p+".tmp", p); e == nil {
				return nil
			} else if i == 9 {
				err = e
			}
			time.Sleep(20 * time.Millisecond)
		}
	}
	if err != nil {
		os.Remove(p + ".tmp")
	}
	return err
}

func openStore(dir string) (*Store, error) {
	if err := os.MkdirAll(dir, 0755); err != nil {
		return nil, err
	}
	s := &Store{dir: dir, m: map[string]storeEntry{}, rev: time.Now().UnixMilli()}
	if b, err := os.ReadFile(filepath.Join(dir, "id")); err == nil && len(b) == 16 {
		s.id = string(b)
	} else {
		x := make([]byte, 8)
		rand.Read(x)
		s.id = hex.EncodeToString(x)
		if err := writeWhole(filepath.Join(dir, "id"), []byte(s.id)); err != nil {
			return nil, err
		}
	}
	ents, err := os.ReadDir(dir)
	if err != nil {
		return nil, err
	}
	var bad []string
	for _, e := range ents {
		n := e.Name()
		if !strings.HasSuffix(n, ".json") {
			continue
		}
		b, err := os.ReadFile(filepath.Join(dir, n))
		var x storeEntry
		if err != nil || json.Unmarshal(b, &x) != nil || storeFile(x.K) != n || !json.Valid([]byte(x.V)) {
			bad = append(bad, n)
			continue
		}
		s.m[x.K] = x
		s.rev = max(s.rev, x.R)
	}
	if len(bad) > 0 {
		s.repair(bad)
	}
	return s, nil
}

// a damaged file is put aside; the entry comes back from the newest copy that has it
func (s *Store) repair(bad []string) {
	want := map[string]bool{}
	for _, n := range bad {
		os.Rename(filepath.Join(s.dir, n), filepath.Join(s.dir, n+".bad"))
		want[n] = true
	}
	for _, f := range backupList(storeID) {
		if len(want) == 0 {
			break
		}
		var c struct {
			Data map[string]string `json:"data"`
		}
		b, err := os.ReadFile(filepath.Join(backupDir(), f.N))
		if err != nil || json.Unmarshal(b, &c) != nil {
			continue
		}
		for k, v := range c.Data {
			if n := storeFile(k); want[n] && s.put(k, v) == nil {
				delete(want, n)
				fmt.Println("Archivio: una voce rovinata è tornata dalla copia", f.N)
			}
		}
	}
	if len(want) > 0 {
		fmt.Printf("Archivio: %d voci rovinate senza copia, messe da parte in %s\n", len(want), s.dir)
	}
}

func (s *Store) put(k, v string) error {
	e := storeEntry{k, time.Now().UnixMilli(), s.rev + 1, v}
	b, err := json.Marshal(e)
	if err == nil {
		err = writeWhole(filepath.Join(s.dir, storeFile(k)), b)
	}
	if err == nil {
		s.m[k] = e
	}
	return err
}

// Put saves the entries one by one; bad says which ones were not, and why; late the ones that somebody else changed after base,
// as they are now. An entry equal to the saved one is left alone.
func (s *Store) Put(set map[string]string, base map[string]int64) (changed, bad, late map[string]string, rev int64) {
	s.mu.Lock()
	defer s.mu.Unlock()
	changed, bad, late = map[string]string{}, map[string]string{}, map[string]string{}
	for k, v := range set {
		var err error
		if !strings.HasPrefix(k, storePrefix) || len(k) > 300 || len(v) > storeMax || !json.Valid([]byte(v)) {
			err = errors.New("voce non valida")
		} else if old, ok := s.m[k]; ok && old.V == v {
			continue
		} else if n, asked := base[k]; ok && asked && old.R > n {
			late[k] = old.V
			continue
		} else {
			err = s.put(k, v)
		}
		if err != nil {
			bad[k] = err.Error()
		} else {
			changed[k] = v
		}
	}
	if len(changed) > 0 {
		s.rev++
		s.dirty = true
	}
	return changed, bad, late, s.rev
}

// everything, or what changed after since; nil when there is nothing
func (s *Store) json(since int64) []byte {
	s.mu.Lock()
	defer s.mu.Unlock()
	if since == s.rev {
		return nil
	}
	d, t := make(map[string]string, len(s.m)), make(map[string]int64, len(s.m))
	for k, e := range s.m {
		if since <= 0 || since > s.rev || e.R > since {
			d[k], t[k] = e.V, e.T
		}
	}
	b, _ := json.Marshal(M{"id": s.id, "rev": s.rev, "data": d, "t": t})
	return b
}

// storePage writes the archive inside the page, where the page asks for it. A page without the mark (an older one) stays as it
// is and uses the browser. json.Marshal writes < as \u003c: the text cannot close the script.
func (s *Store) page(b []byte) []byte {
	i := bytes.Index(b, []byte(storeMark))
	if i < 0 {
		return b
	}
	return bytes.Join([][]byte{b[:i], []byte(`<script type="application/json" id="deStore">`), s.json(0), []byte("</script>"), b[i+len(storeMark):]}, nil)
}

// copy: the archive as one file among the copies, in the same shape the app has always written
func (s *Store) copy() error {
	s.mu.Lock()
	d := make(map[string]string, len(s.m))
	for k, e := range s.m {
		d[k] = e.V
	}
	s.dirty = false
	s.mu.Unlock()
	if len(d) == 0 {
		return nil
	}
	b, err := json.Marshal(M{"app": "data-engineer", "v": 1, "ver": VERSION, "data": d})
	if err == nil {
		err = backupSave(storeID, b)
	}
	if err != nil {
		s.mu.Lock()
		s.dirty = true
		s.mu.Unlock()
	}
	return err
}

// the copies make themselves while the program is on: a few minutes after a change, and when it closes
func (s *Store) keepCopies(every time.Duration) {
	for range time.Tick(every) {
		s.copyIfNew()
	}
}

func (s *Store) copyIfNew() {
	if s == nil {
		return
	}
	s.mu.Lock()
	d := s.dirty
	s.mu.Unlock()
	if d {
		if err := s.copy(); err != nil {
			fmt.Println("Archivio: copia non riuscita:", err)
		}
	}
}

func (h *Hub) handleStore(w http.ResponseWriter, r *http.Request) {
	if !localOnly(w, r) {
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	if store == nil {
		http.NotFound(w, r)
		return
	}
	if r.Method != http.MethodPost {
		n, _ := strconv.ParseInt(r.URL.Query().Get("rev"), 10, 64)
		if b := store.json(n); b != nil {
			w.Write(b)
		} else {
			w.WriteHeader(http.StatusNoContent)
		}
		return
	}
	var q struct {
		Set  map[string]string `json:"set"`
		Base map[string]int64  `json:"base"`
	}
	b, err := io.ReadAll(io.LimitReader(r.Body, storeBody+1))
	if err != nil || len(b) > storeBody || json.Unmarshal(b, &q) != nil {
		json.NewEncoder(w).Encode(M{"ok": false, "error": "richiesta non valida"})
		return
	}
	changed, bad, late, rev := store.Put(q.Set, q.Base)
	if len(changed) > 0 {
		n := 0
		for k, v := range changed {
			n += len(k) + len(v)
		}
		m := M{"rev": rev, "page": r.URL.Query().Get("page")}
		if n <= storeTell {
			m["set"] = changed
		}
		js, _ := json.Marshal(m)
		h.send("store", js, false)
	}
	json.NewEncoder(w).Encode(M{"ok": len(bad) == 0, "rev": rev, "bad": bad, "late": late})
}

func (h *Hub) handleStoreCopy(w http.ResponseWriter, r *http.Request) {
	if !localOnly(w, r) {
		return
	}
	w.Header().Set("Content-Type", "application/json")
	if store == nil || r.Method != http.MethodPost {
		http.NotFound(w, r)
		return
	}
	if err := store.copy(); err != nil {
		json.NewEncoder(w).Encode(M{"ok": false, "error": err.Error()})
		return
	}
	json.NewEncoder(w).Encode(M{"ok": true, "t": backupNow().Unix()})
}
