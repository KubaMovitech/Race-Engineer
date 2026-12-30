package main

import (
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"databridge/upd"
)

// a channel on this pc, with an app newer than ours and our own bridge (so no exe is replaced)
func testChannel(t *testing.T, key ed25519.PrivateKey, edit func(*upd.Remote), app []byte) string {
	good := make([]byte, 2000)
	copy(good, "<html>nuova app</html>")
	if app == nil {
		app = good
	}
	sum := sha256.Sum256(good)
	rm := &upd.Remote{Version: "999.0.0", Date: "2026-12-31", Notes: []string{"prova"}}
	rm.App.File, rm.App.Sha256 = "Data_Engineer.html", hex.EncodeToString(sum[:])
	rm.Bridge.File, rm.Bridge.Sha256 = "DataEngineerBridge.exe", selfSha()
	if key != nil {
		rm.Sign(key)
	}
	if edit != nil {
		edit(rm)
	}
	s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/version.json" {
			json.NewEncoder(w).Encode(rm)
			return
		}
		w.Write(app)
	}))
	t.Cleanup(s.Close)
	return s.URL + "/"
}

func TestOnlySignedUpdates(t *testing.T) {
	pub, key, _ := ed25519.GenerateKey(nil)
	_, other, _ := ed25519.GenerateKey(nil)
	old := upd.Keys
	upd.Keys = []string{base64.StdEncoding.EncodeToString(pub)}
	defer func() { upd.Keys = old }()
	page := filepath.Join(exeDir(), "app.html")
	clean := func() { os.Remove(page); os.Remove(filepath.Join(exeDir(), "app.version")) }
	clean()
	defer clean()
	relay := "wss://example.com"
	bad := map[string]string{
		"senza firma":         testChannel(t, nil, nil, nil),
		"firmato da altri":    testChannel(t, other, nil, nil),
		"impronta cambiata":   testChannel(t, key, func(r *upd.Remote) { r.Bridge.Sha256 = "00" }, nil),
		"versione cambiata":   testChannel(t, key, func(r *upd.Remote) { r.Version = "999.0.1" }, nil),
		"note cambiate":       testChannel(t, key, func(r *upd.Remote) { r.Notes = []string{"pro", "va"} }, nil),
		"server aggiunto":     testChannel(t, key, func(r *upd.Remote) { r.Relay = &relay }, nil),
		"pagina diversa":      testChannel(t, key, nil, []byte("<html>altra pagina</html>")),
		"firma non leggibile": testChannel(t, key, func(r *upd.Remote) { r.Sig = "???" }, nil),
	}
	for name, base := range bad {
		if _, _, err := applyUpdate(base); err == nil {
			t.Errorf("%s: aggiornamento accettato", name)
		}
		if _, err := os.Stat(page); err == nil {
			t.Errorf("%s: pagina scritta su disco", name)
			clean()
		}
	}
	rm, changed, err := applyUpdate(testChannel(t, key, nil, nil))
	if err != nil || changed || rm.Version != "999.0.0" {
		t.Fatalf("aggiornamento firmato rifiutato: %v", err)
	}
	if _, v := servedApp(); v != "999.0.0" {
		t.Error("la pagina nuova non è servita, versione " + v)
	}
}

// the version.json published in the repository must carry a valid signature (from 3.4.1)
func TestPublishedChannelIsSigned(t *testing.T) {
	b, err := os.ReadFile("../version.json")
	if err != nil {
		t.Skip("version.json assente")
	}
	var rm upd.Remote
	if err := json.Unmarshal(b, &rm); err != nil {
		t.Fatal(err)
	}
	if newer("3.4.1", rm.Version) {
		t.Skip("versione pubblicata prima delle firme: " + rm.Version)
	}
	if err := rm.Verify(); err != nil {
		t.Fatal(err)
	}
}
