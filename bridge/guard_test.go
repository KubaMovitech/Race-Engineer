package main

import (
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

func testHub() *Hub {
	return &Hub{subs: map[chan []byte]bool{}, last: map[string][]byte{}, cfg: &Config{Port: 8790, Hz: 4, ID: "test"}}
}

func ask1(h http.Handler, method, path, host string, hdr map[string]string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, path, strings.NewReader("{}"))
	r.Host = host
	r.RemoteAddr = "127.0.0.1:50000"
	for k, v := range hdr {
		r.Header.Set(k, v)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w
}

// Another web page open in the browser can send requests to localhost: none of them may read or change anything.
func TestForeignPagesAreRefused(t *testing.T) {
	h := testHub().routes("test")
	js := "application/json"
	bad := []struct {
		name, method, path, host string
		hdr                      map[string]string
	}{
		{"altra origine, testo semplice", "POST", "/update?channel=https://example.com/", "localhost:8790", map[string]string{"Origin": "https://example.com", "Content-Type": "text/plain"}},
		{"altra origine, json", "POST", "/team", "localhost:8790", map[string]string{"Origin": "https://example.com", "Content-Type": js}},
		{"origine nulla", "POST", "/update", "localhost:8790", map[string]string{"Origin": "null", "Content-Type": js}},
		{"altra porta dello stesso pc", "POST", "/update", "localhost:8790", map[string]string{"Origin": "http://localhost:3000", "Content-Type": js}},
		{"lettura da un altro sito", "GET", "/status", "localhost:8790", map[string]string{"Sec-Fetch-Site": "cross-site", "Sec-Fetch-Mode": "no-cors"}},
		{"diretta da un altro sito", "GET", "/version", "localhost:8790", map[string]string{"Origin": "https://example.com"}},
		{"nome che punta a questo pc", "GET", "/status", "example.com:8790", nil},
		{"nome che punta a questo pc, pagina", "GET", "/", "example.com", nil},
		{"aggiornamento senza json", "POST", "/update", "localhost:8790", map[string]string{"Origin": "http://localhost:8790"}},
		{"pagina dentro un altro sito", "GET", "/", "localhost:8790", map[string]string{"Sec-Fetch-Site": "cross-site", "Sec-Fetch-Mode": "navigate", "Sec-Fetch-Dest": "iframe"}},
	}
	for _, c := range bad {
		if w := ask1(h, c.method, c.path, c.host, c.hdr); w.Code < 400 {
			t.Errorf("%s: accettata (HTTP %d)", c.name, w.Code)
		}
	}
	good := []struct {
		name, method, path, host string
		hdr                      map[string]string
	}{
		{"la pagina dell'app", "GET", "/", "localhost:8790", map[string]string{"Sec-Fetch-Site": "none", "Sec-Fetch-Mode": "navigate", "Sec-Fetch-Dest": "document"}},
		{"il collegamento dal file HTML", "GET", "/", "localhost:8790", map[string]string{"Sec-Fetch-Site": "cross-site", "Sec-Fetch-Mode": "navigate", "Sec-Fetch-Dest": "document"}},
		{"l'app che legge", "GET", "/status", "localhost:8790", map[string]string{"Sec-Fetch-Site": "same-origin"}},
		{"con 127.0.0.1", "GET", "/version", "127.0.0.1:8790", nil},
		{"l'app che scrive", "POST", "/ovc", "127.0.0.1:8790", map[string]string{"Origin": "http://127.0.0.1:8790", "Content-Type": js}},
		{"OBS e programmi di questo pc", "GET", "/version", "localhost:8790", nil},
	}
	for _, c := range good {
		if w := ask1(h, c.method, c.path, c.host, c.hdr); w.Code != 200 {
			t.Errorf("%s: rifiutata (HTTP %d)", c.name, w.Code)
		}
	}
	if w := ask1(h, "GET", "/version", "localhost:8790", nil); w.Header().Get("Access-Control-Allow-Origin") != "" {
		t.Error("le risposte non devono essere leggibili da altri siti")
	}
}

// The channel is not a setting a request (or a file left by an older version) can change.
func TestChannelIsFixed(t *testing.T) {
	old := updOverride
	defer func() { updOverride = old }()
	updOverride = "http://127.0.0.1:1/"
	hub := testHub()
	ask1(hub.routes("t"), "POST", "/update?channel=https://example.com/", "localhost:8790", map[string]string{"Origin": "http://localhost:8790", "Content-Type": "application/json"})
	if updBase() != "http://127.0.0.1:1/" {
		t.Error("canale cambiato da una richiesta")
	}
	updOverride = ""
	p := cfgPath()
	defer os.Remove(p)
	os.WriteFile(p, []byte(`{"id":"x","port":8790,"hz":4,"updates":"https://example.com/"}`), 0644)
	c := loadCfg()
	if updBase() != DefaultUpdates {
		t.Error("canale preso dal file: " + updBase())
	}
	c.save()
	if b, _ := os.ReadFile(p); strings.Contains(string(b), "example.com") {
		t.Error("il canale vecchio resta nel file")
	}
}
