package main

import (
	"encoding/json"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

type fileRes struct {
	Ok           bool
	Src, P, Err2 string
	S            int64
}

func filesHub(t *testing.T) (put func(name, body, query string, hd map[string]string) (fileRes, *httptest.ResponseRecorder), get func(path string) *httptest.ResponseRecorder, tele, log string) {
	t.Helper()
	testStore(t)
	game := t.TempDir()
	ud := filepath.Join(game, "UserData")
	tele, log = filepath.Join(ud, "Telemetry"), filepath.Join(game, "LOG")
	for _, d := range []string{tele, log, filepath.Join(ud, "player", "Settings", "Monza")} {
		os.MkdirAll(d, 0755)
	}
	oldU, oldF := userData.Load(), filesDir
	userData.Store(ud)
	fd := filepath.Join(t.TempDir(), "file")
	filesDir = func() string { return fd }
	t.Cleanup(func() {
		if oldU != nil {
			userData.Store(oldU)
		} else {
			userData.Store("")
		}
		filesDir = oldF
	})
	h := testHub().routes("t")
	put = func(name, body, query string, hd map[string]string) (fileRes, *httptest.ResponseRecorder) {
		r := httptest.NewRequest("PUT", "/files?name="+strings.NewReplacer(" ", "%20", "\\", "%5C").Replace(name)+query, strings.NewReader(body))
		r.Host, r.RemoteAddr = "localhost:8790", "127.0.0.1:5"
		r.Header.Set("Origin", "http://localhost:8790")
		r.Header.Set("Content-Type", "application/octet-stream")
		for k, v := range hd {
			r.Header.Set(k, v)
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		var x fileRes
		json.Unmarshal(w.Body.Bytes(), &x)
		return x, w
	}
	get = func(path string) *httptest.ResponseRecorder { return ask1(h, "GET", path, "localhost:8790", nil) }
	return
}

// the same file is already in the game's folders: nothing is kept twice. Same name and size but other content: it is kept
func TestFilesStessoContenuto(t *testing.T) {
	put, get, tele, log := filesHub(t)
	os.WriteFile(filepath.Join(log, "Monza P1.ld"), []byte("giri veri"), 0644)
	os.MkdirAll(filepath.Join(tele, "vecchie"), 0755)
	os.WriteFile(filepath.Join(tele, "vecchie", "Spa.duckdb"), []byte("base dati"), 0644)
	if x, w := put("Monza P1.ld", "giri veri", "", nil); !x.Ok || x.Src != "ld" || x.P != "LOG:/Monza P1.ld" || x.S != 9 {
		t.Error(w.Body.String())
	}
	if x, w := put("Spa.duckdb", "base dati", "", nil); x.Src != "ld" || x.P != "vecchie/Spa.duckdb" {
		t.Error(w.Body.String())
	}
	if l, _ := os.ReadDir(filesDir()); len(l) != 0 {
		t.Error("copie inutili", len(l))
	}
	if x, w := put("Monza P1.ld", "giri VERI", "", nil); x.Src != "files" || x.P != "Monza P1.ld" {
		t.Error(w.Body.String())
	}
	if w := get("/files?name=Monza%20P1.ld"); w.Code != 200 || w.Body.String() != "giri VERI" {
		t.Error(w.Code, w.Body.String())
	}
	// a reference lap is kept even if the game has it
	if x, _ := put("Spa.duckdb", "base dati", "&keep=1", nil); x.Src != "files" {
		t.Error("il riferimento deve restare anche se si pulisce LMU")
	}
	if l, _ := os.ReadDir(filesDir()); len(l) != 2 {
		t.Error("file lasciati a metà", len(l))
	}
}

func TestFilesNome(t *testing.T) {
	put, get, tele, _ := filesHub(t)
	os.WriteFile(filepath.Join(filepath.Dir(tele), "fuori.ld"), []byte("x"), 0644)
	for _, n := range []string{"../fuori.ld", "..\\fuori.ld", "C:\\x.ld", "a/b.ld", ".ld", "CON.ld", "nul.ld", "x.exe", "x.ld:altro", ""} {
		if x, w := put(n, "x", "", nil); x.Ok {
			t.Error("accettato:", n, w.Body.String())
		}
		if w := get("/files?name=" + strings.NewReplacer("\\", "%5C", " ", "%20").Replace(n)); w.Code != 404 {
			t.Error("letto:", n, w.Code)
		}
	}
	for _, n := range []string{"Autódromo José Carlos Pace - R1.ld", "a.LD.gz", "b.duckdb.gz"} {
		if x, w := put(n, "x", "", nil); !x.Ok {
			t.Error("rifiutato:", n, w.Body.String())
		}
	}
}

func TestFilesAltraPagina(t *testing.T) {
	put, _, _, _ := filesHub(t)
	if _, w := put("a.ld", "x", "", map[string]string{"Origin": "https://sito.example"}); w.Code != 403 {
		t.Error("altro sito:", w.Code)
	}
	if _, w := put("a.ld", "x", "", map[string]string{"Content-Type": "text/plain"}); w.Code != 400 {
		t.Error("tipo non dichiarato:", w.Code)
	}
	// the bytes are accepted only here
	r := httptest.NewRequest("PUT", "/store", strings.NewReader("x"))
	r.Host, r.RemoteAddr = "localhost:8790", "127.0.0.1:5"
	r.Header.Set("Content-Type", "application/octet-stream")
	w := httptest.NewRecorder()
	testHub().routes("t").ServeHTTP(w, r)
	if w.Code != 400 {
		t.Error("file accettato altrove:", w.Code)
	}
	store = nil
	if x, w := put("a.ld", "x", "", nil); x.Ok || w.Code != 404 {
		t.Error("la simulazione non tiene file", w.Code)
	}
}

// cut half way, or removed
func TestFilesMetaTogli(t *testing.T) {
	put, get, _, _ := filesHub(t)
	put("a.ld", "intero", "", nil)
	if _, err := fileKeep("a.ld", strings.NewReader("int"), 6, false); err == nil {
		t.Error("accettato a metà")
	}
	if b := get("/files?name=a.ld").Body.String(); b != "intero" {
		t.Error("rovinato quello buono:", b)
	}
	if l, _ := os.ReadDir(filesDir()); len(l) != 1 {
		t.Error("resti", len(l))
	}
	h := testHub().routes("t")
	r := httptest.NewRequest("POST", "/files", strings.NewReader(`{"del":"a.ld"}`))
	r.Host, r.RemoteAddr = "localhost:8790", "127.0.0.1:5"
	r.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if !strings.Contains(w.Body.String(), `"ok":true`) || get("/files?name=a.ld").Code != 404 {
		t.Error("non tolto", w.Body.String())
	}
}
