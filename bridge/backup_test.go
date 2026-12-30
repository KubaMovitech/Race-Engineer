package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestBackup(t *testing.T) {
	dir := t.TempDir()
	oldDir, oldNow := backupDir, backupNow
	defer func() { backupDir, backupNow, demoMode = oldDir, oldNow, false }()
	backupDir = func() string { return dir }
	now := time.Date(2026, 12, 1, 9, 0, 0, 0, time.Local)
	backupNow = func() time.Time { return now }
	h := testHub().routes("t")
	js := map[string]string{"Origin": "http://localhost:8790", "Content-Type": "application/json"}
	post := func(path, body string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("POST", path, strings.NewReader(body))
		r.Host, r.RemoteAddr = "localhost:8790", "127.0.0.1:5"
		for k, v := range js {
			r.Header.Set(k, v)
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}
	get := func(path string) *httptest.ResponseRecorder { return ask1(h, "GET", path, "localhost:8790", nil) }

	// 20 days, 8 different copies a day
	for d := 0; d < 20; d++ {
		for k := 0; k < 8; k++ {
			now = time.Date(2026, 12, 1+d, 9+k, 0, 0, 0, time.Local)
			if w := post("/backup?id=aaaaaa", fmt.Sprintf(`{"n":%d}`, d*100+k)); !strings.Contains(w.Body.String(), `"ok":true`) {
				t.Fatal(w.Body.String())
			}
		}
	}
	l := backupList("aaaaaa")
	if len(l) != backupLast+backupDays-1 {
		t.Errorf("tenute %d copie, attese %d", len(l), backupLast+backupDays-1)
	}
	if b := get("/backup?name=" + l[0].N).Body.String(); b != `{"n":1907}` {
		t.Error("l'ultima copia non è quella più recente: " + b)
	}
	if !strings.Contains(l[len(l)-1].N, "20261207-16") {
		t.Error("la più vecchia tenuta deve essere l'ultima di 14 giorni fa: " + l[len(l)-1].N)
	}
	// the same content again is not another copy
	now = now.Add(time.Hour)
	post("/backup?id=aaaaaa", `{"n":1907}`)
	if len(backupList("aaaaaa")) != len(l) {
		t.Error("copia identica salvata due volte")
	}
	// a browser that starts from nothing does not touch the copies of the other one
	for k := 0; k < 30; k++ {
		now = now.Add(time.Hour)
		post("/backup?id=bbbbbb", fmt.Sprintf(`{"vuoto":%d}`, k))
	}
	if len(backupList("aaaaaa")) != len(l) {
		t.Error("un browser nuovo ha cancellato le copie dell'altro")
	}
	// nothing outside the folder, nothing that is not JSON
	os.WriteFile(filepath.Join(filepath.Dir(dir), "fuori.json"), []byte(`{"x":1}`), 0644)
	for _, n := range []string{"../fuori.json", "..%5Cfuori.json", "fuori.json"} {
		if w := get("/backup?name=" + n); w.Code != http.StatusNotFound {
			t.Errorf("%s: HTTP %d", n, w.Code)
		}
	}
	for _, c := range [][2]string{{"/backup?id=../aa", `{}`}, {"/backup?id=", `{}`}, {"/backup?id=cccccc", `non json`}} {
		if w := post(c[0], c[1]); !strings.Contains(w.Body.String(), `"ok":false`) {
			t.Errorf("%s %s: accettata", c[0], c[1])
		}
	}
	// the demo never writes among the real copies
	demoMode = true
	if w := post("/backup?id=dddddd", `{}`); !strings.Contains(w.Body.String(), `"ok":false`) || len(backupList("dddddd")) != 0 {
		t.Error("la prova con dati simulati ha salvato una copia")
	}
}
