package main

import (
	"encoding/json"
	"errors"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func testStore(t *testing.T) *Store {
	t.Helper()
	oldS, oldB, oldW := store, backupDir, writeWhole
	b := t.TempDir()
	backupDir = func() string { return b }
	t.Cleanup(func() { store, backupDir, writeWhole = oldS, oldB, oldW })
	s, err := openStore(filepath.Join(t.TempDir(), "archivio"))
	if err != nil {
		t.Fatal(err)
	}
	store = s
	return s
}

func again(t *testing.T, s *Store) *Store {
	t.Helper()
	n, err := openStore(s.dir)
	if err != nil {
		t.Fatal(err)
	}
	return n
}

func TestStorePutAll(t *testing.T) {
	s := testStore(t)
	set := map[string]string{"pitwall:hist": `{"a":1}`, "pitwall:note:Autódromo José Carlos Pace|#007": `"frenare </script> prima"`}
	ch, bad, _, rev := s.Put(set, nil)
	if len(ch) != 2 || len(bad) != 0 {
		t.Fatal(ch, bad)
	}
	if ch, _, _, r := s.Put(set, nil); len(ch) != 0 || r != rev {
		t.Error("le stesse voci non sono una modifica")
	}
	n := again(t, s)
	if n.id != s.id || len(n.m) != 2 {
		t.Fatal("riaperto diverso", n.id, len(n.m))
	}
	for k, v := range set {
		if n.m[k].V != v {
			t.Error(k, n.m[k].V)
		}
	}
	for k, v := range map[string]string{"hist": `1`, "pitwall:x": `{rotto`, "pitwall:y": strings.Repeat(" ", storeMax) + "1"} {
		if _, bad, _, _ := s.Put(map[string]string{k: v}, nil); len(bad) != 1 {
			t.Error("accettata:", k)
		}
	}
}

// Windows does not tell capitals from small letters in the names of the files
func TestStoreChiaviSimili(t *testing.T) {
	s := testStore(t)
	s.Put(map[string]string{"pitwall:su:Tab": `1`, "pitwall:su:tab": `2`, `pitwall:C:\a/b?*`: `3`}, nil)
	if n := again(t, s); n.m["pitwall:su:Tab"].V != "1" || n.m["pitwall:su:tab"].V != "2" || n.m[`pitwall:C:\a/b?*`].V != "3" {
		t.Error(n.m)
	}
}

func TestStoreFileRovinato(t *testing.T) {
	s := testStore(t)
	s.Put(map[string]string{"pitwall:hist": `{"giri":12}`, "pitwall:tab": `"lib"`}, nil)
	if err := s.copy(); err != nil {
		t.Fatal(err)
	}
	for _, k := range []string{"pitwall:hist"} {
		os.WriteFile(filepath.Join(s.dir, storeFile(k)), []byte(`{"k":"pitwall:hist","v":"{\"gi`), 0600)
	}
	n := again(t, s)
	if n.m["pitwall:hist"].V != `{"giri":12}` || n.m["pitwall:tab"].V != `"lib"` {
		t.Error("la voce rovinata non è tornata", n.m)
	}
	if _, err := os.Stat(filepath.Join(s.dir, storeFile("pitwall:hist")+".bad")); err != nil {
		t.Error("il file rovinato non è stato messo da parte")
	}
	if again(t, n).m["pitwall:hist"].V != `{"giri":12}` {
		t.Error("tornata solo in memoria")
	}
}

func TestStoreDiscoPieno(t *testing.T) {
	s := testStore(t)
	s.Put(map[string]string{"pitwall:hist": `1`}, nil)
	good := writeWhole
	writeWhole = func(p string, b []byte) error {
		if strings.HasSuffix(p, storeFile("pitwall:hist")) {
			return errors.New("disco pieno")
		}
		return good(p, b)
	}
	ch, bad, _, _ := s.Put(map[string]string{"pitwall:hist": `2`, "pitwall:tab": `"tel"`}, nil)
	if len(ch) != 1 || bad["pitwall:hist"] != "disco pieno" {
		t.Error(ch, bad)
	}
	if n := again(t, s); s.m["pitwall:hist"].V != "1" || n.m["pitwall:hist"].V != "1" || n.m["pitwall:tab"].V != `"tel"` {
		t.Error("il valore vecchio deve restare e l'altra voce deve essere salvata")
	}
}

func TestStorePagina(t *testing.T) {
	s := testStore(t)
	s.Put(map[string]string{"pitwall:note:x": `"</script><b>"`}, nil)
	got := string(s.page([]byte("<title>x</title>" + storeMark + "<p>dopo</p>")))
	if strings.Count(got, "</script>") != 1 || !strings.HasPrefix(got, `<title>x</title><script type="application/json" id="deStore">{`) || !strings.HasSuffix(got, "</script><p>dopo</p>") {
		t.Error(got)
	}
	var d struct {
		ID   string
		Data map[string]string
		T    map[string]int64
	}
	if err := json.Unmarshal([]byte(got[strings.Index(got, "{"):strings.Index(got, "</script>")]), &d); err != nil || d.Data["pitwall:note:x"] != `"</script><b>"` || d.T["pitwall:note:x"] < time.Now().Add(-time.Minute).UnixMilli() {
		t.Error(err, d)
	}
	if old := "<title>vecchia</title>"; string(s.page([]byte(old))) != old {
		t.Error("una pagina senza segnale non si tocca")
	}
}

// through the program, as the app and as somebody else
func TestStoreSoloQuestoPC(t *testing.T) {
	s := testStore(t)
	hub := testHub()
	seen := make(chan []byte, 8)
	hub.subs[seen] = true
	h := hub.routes("t")
	ask := func(method, path, body, remote string, hd map[string]string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(method, path, strings.NewReader(body))
		r.Host, r.RemoteAddr = "localhost:8790", remote
		for k, v := range hd {
			r.Header.Set(k, v)
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}
	app := map[string]string{"Origin": "http://localhost:8790", "Content-Type": "application/json"}
	if w := ask("POST", "/store?page=p1", `{"set":{"pitwall:tab":"\"tel\""}}`, "127.0.0.1:5", app); !strings.Contains(w.Body.String(), `"ok":true`) {
		t.Fatal(w.Code, w.Body.String())
	}
	if m := string(<-seen); !strings.Contains(m, `"k":"store"`) || !strings.Contains(m, `"page":"p1"`) || !strings.Contains(m, `"pitwall:tab":"\"tel\""`) {
		t.Error("le altre pagine non lo sanno:", m)
	}
	// a big change is announced, not sent
	big, _ := json.Marshal(M{"set": M{"pitwall:big": `"` + strings.Repeat("x", storeTell) + `"`}})
	ask("POST", "/store?page=p1", string(big), "127.0.0.1:5", app)
	if m := string(<-seen); strings.Contains(m, `"set"`) || !strings.Contains(m, `"rev"`) {
		t.Error("troppo grande per il canale:", len(m))
	}
	// since that change, only what came after it; since before the start, everything
	if j := string(s.json(s.rev - 1)); strings.Contains(j, `"pitwall:tab"`) || !strings.Contains(j, `"pitwall:big"`) {
		t.Error("solo le voci cambiate", len(j))
	}
	if n := again(t, s); n.rev < s.rev || strings.Contains(string(n.json(s.rev-1)), `"pitwall:tab"`) || !strings.Contains(string(n.json(s.rev-1)), `"pitwall:big"`) {
		t.Error("il conto delle modifiche deve continuare dopo un riavvio")
	}
	if len(hub.last) != 0 {
		t.Error("l'archivio non resta nei messaggi per chi arriva dopo")
	}
	if w := ask("GET", "/store", "", "127.0.0.1:5", nil); !strings.Contains(w.Body.String(), `"pitwall:tab"`) {
		t.Error("lettura", w.Body.String())
	}
	var d struct{ Rev json.Number }
	json.Unmarshal(ask("GET", "/store", "", "127.0.0.1:5", nil).Body.Bytes(), &d)
	if w := ask("GET", "/store?rev="+d.Rev.String(), "", "127.0.0.1:5", nil); w.Code != 204 {
		t.Error("niente di nuovo:", w.Code)
	}
	for name, w := range map[string]*httptest.ResponseRecorder{
		"altro PC":           ask("GET", "/store", "", "192.168.1.9:5", nil),
		"altra pagina legge": ask("GET", "/store", "", "127.0.0.1:5", map[string]string{"Origin": "https://sito.example"}),
		"altra pagina scrive": ask("POST", "/store", `{"set":{"pitwall:tab":"1"}}`, "127.0.0.1:5",
			map[string]string{"Origin": "https://sito.example", "Content-Type": "application/json"}),
		"pagina con i dati, altro PC": ask("GET", "/", "", "192.168.1.9:5", nil),
	} {
		if strings.Contains(w.Body.String(), "pitwall:tab") || (w.Code == 200 && name != "pagina con i dati, altro PC") {
			t.Error(name, w.Code)
		}
	}
	if s.m["pitwall:tab"].V != `"tel"` {
		t.Error("cambiato da fuori")
	}
	store = nil
	if w := ask("GET", "/store", "", "127.0.0.1:5", nil); w.Code != 404 {
		t.Error("simulazione senza archivio:", w.Code)
	}
}

func TestStoreCopie(t *testing.T) {
	s := testStore(t)
	s.copyIfNew()
	if len(backupList("")) != 0 {
		t.Error("niente da copiare")
	}
	s.Put(map[string]string{"pitwall:hist": `{"a":1}`}, nil)
	s.copyIfNew()
	l := backupList(storeID)
	if len(l) != 1 {
		t.Fatal("copie", len(l))
	}
	b, _ := os.ReadFile(filepath.Join(backupDir(), l[0].N))
	var c struct {
		App  string
		V    int
		Data map[string]string
	}
	if json.Unmarshal(b, &c) != nil || c.App != "data-engineer" || c.V != 1 || c.Data["pitwall:hist"] != `{"a":1}` {
		t.Error(string(b))
	}
	if s.copyIfNew(); s.dirty || len(backupList(storeID)) != 1 {
		t.Error("nessuna modifica, nessuna copia nuova")
	}
}

// two pages start from the same history: the second is told what the first has written, and nothing is lost
func TestStoreInsieme(t *testing.T) {
	s := testStore(t)
	_, _, _, r0 := s.Put(map[string]string{"pitwall:hist": `{"a":1}`}, nil)
	base := map[string]int64{"pitwall:hist": r0}
	if ch, _, late, _ := s.Put(map[string]string{"pitwall:hist": `{"a":1,"b":2}`}, base); len(ch) != 1 || len(late) != 0 {
		t.Error("la prima si salva", ch, late)
	}
	n := again(t, s) // also over a restart
	ch, bad, late, r := n.Put(map[string]string{"pitwall:hist": `{"a":1,"c":3}`, "pitwall:tab": `"x"`}, base)
	if len(bad) != 0 || late["pitwall:hist"] != `{"a":1,"b":2}` || ch["pitwall:tab"] == "" || ch["pitwall:hist"] != "" {
		t.Error("la seconda deve saperlo", ch, late)
	}
	if ch, _, late, _ := n.Put(map[string]string{"pitwall:hist": `{"a":1,"b":2,"c":3}`}, map[string]int64{"pitwall:hist": r}); len(ch) != 1 || len(late) != 0 {
		t.Error("unita, si salva", ch, late)
	}
}
