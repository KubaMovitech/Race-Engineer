package main

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/anthropics/anthropic-sdk-go/option"
)

// a stand-in for the Anthropic service: remembers what it was asked and answers with the given events
type aiFake struct {
	key, body string
	calls     int
	status    int
	events    []string
}

func aiSetup(t *testing.T, f *aiFake) (http.Handler, string) {
	t.Helper()
	for _, k := range []string{"ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_PROFILE", "ANTHROPIC_BASE_URL"} {
		t.Setenv(k, "")
	}
	t.Setenv("ANTHROPIC_CONFIG_DIR", t.TempDir())
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		f.calls++
		f.key = r.Header.Get("X-Api-Key")
		b, _ := io.ReadAll(r.Body)
		f.body = string(b)
		if f.status >= 400 {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(f.status)
			io.WriteString(w, `{"type":"error","error":{"type":"x","message":"dettaglio del servizio"}}`)
			return
		}
		if strings.Contains(r.URL.Path, "/models/") {
			w.Header().Set("Content-Type", "application/json")
			io.WriteString(w, `{"type":"model","id":"`+aiModel+`","display_name":"Claude Opus 5.6","created_at":"2026-12-01T00:00:00Z"}`)
			return
		}
		w.Header().Set("Content-Type", "text/event-stream")
		for _, e := range f.events {
			var k struct {
				Type string `json:"type"`
			}
			json.Unmarshal([]byte(e), &k)
			io.WriteString(w, "event: "+k.Type+"\ndata: "+e+"\n\n")
		}
	}))
	file := filepath.Join(t.TempDir(), "sub", "ai.key")
	oldF, oldO, oldD := aiKeyFile, aiOpts, demoMode
	aiKeyFile = func() string { return file }
	aiOpts = []option.RequestOption{option.WithBaseURL(srv.URL), option.WithMaxRetries(0)}
	demoMode = false
	aiReset()
	t.Cleanup(func() { srv.Close(); aiKeyFile, aiOpts, demoMode = oldF, oldO, oldD; aiReset() })
	h := &Hub{subs: map[chan []byte]bool{}, last: map[string][]byte{}, cfg: &Config{}}
	return guard(h.routes("x")), file
}

func aiDo(h http.Handler, method, path, body string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, "http://localhost:8790"+path, strings.NewReader(body))
	r.RemoteAddr = "127.0.0.1:5000"
	if method == http.MethodPost {
		r.Header.Set("Content-Type", "application/json")
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w
}

const aiTestKey = "sk-ant-api03-prova_prova_prova_prova-0123456789"

func aiText(parts ...string) []string {
	o := []string{`{"type":"message_start","message":{"id":"m","type":"message","role":"assistant","model":"claude-opus-5-6","content":[],"stop_reason":null,"stop_sequence":null,"usage":{"input_tokens":1000,"output_tokens":1}}}`,
		`{"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}`}
	for _, p := range parts {
		b, _ := json.Marshal(p)
		o = append(o, `{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":`+string(b)+`}}`)
	}
	return append(o, `{"type":"content_block_stop","index":0}`)
}

func aiEnd(reason string) []string {
	return []string{`{"type":"message_delta","delta":{"stop_reason":"` + reason + `","stop_sequence":null},"usage":{"input_tokens":1000,"output_tokens":500}}`, `{"type":"message_stop"}`}
}

func aiLines(t *testing.T, s string) []M {
	t.Helper()
	o := []M{}
	for _, l := range strings.Split(strings.TrimSpace(s), "\n") {
		m := M{}
		if err := json.Unmarshal([]byte(l), &m); err != nil {
			t.Fatalf("riga non leggibile %q: %v", l, err)
		}
		o = append(o, m)
	}
	return o
}

func TestAIKey(t *testing.T) {
	f := &aiFake{}
	h, file := aiSetup(t, f)
	st := aiLines(t, aiDo(h, "GET", "/ai", "").Body.String())[0]
	if st["ready"] != false {
		t.Fatalf("senza chiave deve essere spenta: %v", st)
	}
	if r := aiLines(t, aiDo(h, "POST", "/ai/key", `{"key":"ciao"}`).Body.String())[0]; r["ok"] != false || r["error"] != "form" || f.calls != 0 {
		t.Fatalf("una chiave scritta male non parte nemmeno: %v, chiamate %d", r, f.calls)
	}
	f.status = 401
	if r := aiLines(t, aiDo(h, "POST", "/ai/key", `{"key":"`+aiTestKey+`"}`).Body.String())[0]; r["error"] != "key" {
		t.Fatalf("chiave rifiutata: %v", r)
	}
	if _, err := os.Stat(file); err == nil {
		t.Fatal("una chiave rifiutata non va salvata")
	}
	f.status = 0
	if r := aiLines(t, aiDo(h, "POST", "/ai/key", `{"key":" `+aiTestKey+` "}`).Body.String())[0]; r["ok"] != true || f.key != aiTestKey {
		t.Fatalf("chiave buona: %v", r)
	}
	b, err := os.ReadFile(file)
	if err != nil {
		t.Fatal(err)
	}
	if aiSealed && strings.Contains(string(b), "prova_prova") {
		t.Fatal("la chiave è leggibile nel file")
	}
	aiReset() // as after a restart
	s := aiDo(h, "GET", "/ai", "").Body.String()
	if st = aiLines(t, s)[0]; st["ready"] != true || st["src"] != "key" {
		t.Fatalf("dopo il riavvio la chiave c'è ancora: %v", st)
	}
	if strings.Contains(s, "prova_prova") {
		t.Fatal("la chiave non deve tornare alla pagina")
	}
	aiDo(h, "POST", "/ai/key", `{"key":""}`)
	if _, err := os.Stat(file); err == nil {
		t.Fatal("chiave tolta ma il file c'è ancora")
	}
}

func TestAIAsk(t *testing.T) {
	f := &aiFake{events: append(aiText("Perdi in ", "T3."), aiEnd("end_turn")...)}
	h, _ := aiSetup(t, f)
	ask := func(body string) []M { return aiLines(t, aiDo(h, "POST", "/ai/ask", body).Body.String()) }
	q := `{"turns":[{"role":"user","content":"I miei numeri"}]}`
	if r := ask(q); r[0]["error"] != "nokey" || f.calls != 0 {
		t.Fatalf("senza chiave: %v", r)
	}
	aiDo(h, "POST", "/ai/key", `{"key":"`+aiTestKey+`"}`)
	r := ask(q)
	if len(r) != 3 || r[0]["t"] != "Perdi in " || r[1]["t"] != "T3." || r[2]["done"] != true {
		t.Fatalf("risposta: %v", r)
	}
	if u := r[2]["usd"].(float64); u < .0139 || u > .0141 { // 1000 in, 500 out
		t.Fatalf("costo %v", u)
	}
	for _, w := range []string{`"model":"claude-opus-5-6"`, `"effort":"medium"`, `"fallbacks":"default"`, `"stream":true`, "I miei numeri", "Usa solo i numeri"} {
		if !strings.Contains(f.body, w) {
			t.Fatalf("manca %s nella richiesta %s", w, f.body)
		}
	}
	for _, bad := range []string{`{}`, `{"turns":[]}`, `{"turns":[{"role":"system","content":"x"}]}`, `{"turns":[{"role":"assistant","content":"x"}]}`, `{"turns":[{"role":"user","content":""}]}`, `{"turns":[{"role":"user","content":"` + strings.Repeat("a", 130<<10) + `"}]}`} {
		n := f.calls
		if r := ask(bad); r[0]["error"] != "form" || f.calls != n {
			t.Fatalf("richiesta sbagliata accettata: %v", r)
		}
	}
	// what the service says no to becomes a reason the page can explain
	f.events = append(aiText("mezza"), aiEnd("refusal")...)
	if r := ask(q); r[len(r)-1]["error"] != "refusal" {
		t.Fatalf("rifiuto: %v", r)
	}
	f.events = append(aiText("mezza"), aiEnd("max_tokens")...)
	if r := ask(q); r[len(r)-1]["cut"] != true {
		t.Fatalf("risposta tagliata: %v", r)
	}
	f.events = aiText("mezza") // the line drops halfway
	if r := ask(q); r[len(r)-1]["error"] != "net" {
		t.Fatalf("risposta interrotta: %v", r)
	}
	for code, want := range map[int]string{401: "key", 403: "denied", 429: "rate", 500: "down", 529: "down", 400: "bad"} {
		f.status = code
		if r := ask(q); r[0]["error"] != want {
			t.Fatalf("errore %d: %v", code, r)
		}
	}
}

// each question costs money: one at a time and not more than aiMaxHour in an hour, whatever the page does
func TestAILimit(t *testing.T) {
	f := &aiFake{events: append(aiText("ok"), aiEnd("end_turn")...)}
	h, _ := aiSetup(t, f)
	aiDo(h, "POST", "/ai/key", `{"key":"`+aiTestKey+`"}`)
	q := `{"turns":[{"role":"user","content":"x"}]}`
	n := f.calls
	for i := 0; i < aiMaxHour+3; i++ {
		aiDo(h, "POST", "/ai/ask", q)
	}
	if f.calls-n != aiMaxHour {
		t.Fatalf("domande partite %d, massimo %d", f.calls-n, aiMaxHour)
	}
	if r := aiLines(t, aiDo(h, "POST", "/ai/ask", q).Body.String()); r[0]["error"] != "limit" {
		t.Fatalf("%v", r)
	}
	aiReset()
	aiBusy.Lock()
	r := aiLines(t, aiDo(h, "POST", "/ai/ask", q).Body.String())
	aiBusy.Unlock()
	if r[0]["error"] != "busy" {
		t.Fatalf("%v", r)
	}
}

func TestAIOnlyThisPC(t *testing.T) {
	h, _ := aiSetup(t, &aiFake{})
	for _, p := range []string{"/ai", "/ai/key", "/ai/ask"} {
		r := httptest.NewRequest("POST", "http://localhost:8790"+p, strings.NewReader(`{}`))
		r.Header.Set("Content-Type", "application/json")
		r.RemoteAddr = "192.168.1.9:5000"
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != http.StatusForbidden {
			t.Fatalf("%s da un altro PC: %d", p, w.Code)
		}
	}
}

// the demo bridge never uses the real key nor the network
func TestAIDemo(t *testing.T) {
	f := &aiFake{}
	h, file := aiSetup(t, f)
	demoMode = true
	aiDo(h, "POST", "/ai/key", `{"key":"`+aiTestKey+`"}`)
	r := aiLines(t, aiDo(h, "POST", "/ai/ask", `{"turns":[{"role":"user","content":"x"}]}`).Body.String())
	if f.calls != 0 || r[len(r)-1]["done"] != true {
		t.Fatalf("chiamate %d, %v", f.calls, r)
	}
	if _, err := os.Stat(file); err == nil {
		t.Fatal("la prova non deve scrivere il file della chiave")
	}
}
