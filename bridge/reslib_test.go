package main

import (
	"encoding/json"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// the game folder as on the user's PC: <gioco>\LOG (MoTeC .ld), UserData\Telemetry (.duckdb), UserData\Log\Results (.xml)
func TestLogAndResults(t *testing.T) {
	game := t.TempDir()
	ud := filepath.Join(game, "UserData")
	for _, d := range []string{filepath.Join(game, "LOG"), filepath.Join(ud, "Telemetry"), filepath.Join(ud, "Log", "Results"), filepath.Join(ud, "player", "Settings")} {
		os.MkdirAll(d, 0755)
	}
	os.WriteFile(filepath.Join(game, "LOG", "Monza P1.ld"), []byte("LDLOG"), 0644)
	os.WriteFile(filepath.Join(ud, "Telemetry", "Autodromo_Nazionale_Monza_P_2026-12-15T22_16_45Z.duckdb"), []byte("DUCK"), 0644)
	xml := `<?xml version="1.0" encoding="utf-8"?><rFactorXML><RaceResults><TrackVenue>Autodromo Nazionale Monza</TrackVenue><TimeString>2026/12/15 22:30:00</TimeString><Practice1><Driver></Driver></Practice1></RaceResults></rFactorXML>`
	os.WriteFile(filepath.Join(ud, "Log", "Results", "2026_12_15_22_30_00-36P1.xml"), []byte(xml), 0644)
	os.WriteFile(filepath.Join(ud, "Log", "secret.xml"), []byte("no"), 0644)
	userData.Store(ud)
	defer userData.Store("")
	get := func(url string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("GET", url, nil)
		r.RemoteAddr, r.Host = "127.0.0.1:5000", "localhost:8790"
		w := httptest.NewRecorder()
		switch {
		case strings.HasPrefix(url, "/ldlib/file"):
			handleLdFile(w, r)
		case strings.HasPrefix(url, "/ldlib"):
			handleLdLib(w, r)
		case strings.HasPrefix(url, "/reslib/file"):
			handleResFile(w, r)
		default:
			handleResLib(w, r)
		}
		return w
	}
	var L struct {
		Ok    bool
		Dirs  []string
		Files []struct{ P, Venue string }
	}
	json.Unmarshal(get("/ldlib").Body.Bytes(), &L)
	got := map[string]string{}
	for _, f := range L.Files {
		got[f.P] = f.Venue
	}
	if !L.Ok || len(L.Dirs) != 2 || len(L.Files) != 2 || got["LOG:/Monza P1.ld"] != "" || got["Autodromo_Nazionale_Monza_P_2026-12-15T22_16_45Z.duckdb"] != "Autodromo Nazionale Monza" {
		t.Fatalf("ldlib: %+v", L)
	}
	if w := get("/ldlib/file?p=LOG:/Monza%20P1.ld"); w.Code != 200 || w.Body.String() != "LDLOG" {
		t.Fatalf("LOG file: %d %s", w.Code, w.Body.String())
	}
	for _, bad := range []string{"LOG:/../UserData/Telemetry/x.ld", "LOG:/../../secret.ld"} {
		if w := get("/ldlib/file?p=" + bad); w.Code == 200 {
			t.Errorf("%s served", bad)
		}
	}
	var R struct {
		Ok    bool
		Files []struct {
			P, Venue, Time string
			Sess           []string
		}
	}
	json.Unmarshal(get("/reslib").Body.Bytes(), &R)
	if !R.Ok || len(R.Files) != 1 || R.Files[0].Venue != "Autodromo Nazionale Monza" || R.Files[0].Time != "2026/12/15 22:30:00" || len(R.Files[0].Sess) != 1 || R.Files[0].Sess[0] != "Practice1" {
		t.Fatalf("reslib: %+v", R)
	}
	if w := get("/reslib/file?p=2026_12_15_22_30_00-36P1.xml"); w.Code != 200 || !strings.Contains(w.Body.String(), "TrackVenue") {
		t.Fatalf("results file: %d", w.Code)
	}
	for _, bad := range []string{"../secret.xml", "../../Telemetry/x.xml"} {
		if w := get("/reslib/file?p=" + bad); w.Code == 200 {
			t.Errorf("%s served", bad)
		}
	}
	// only this PC
	r := httptest.NewRequest("GET", "/reslib", nil)
	r.RemoteAddr, r.Host = "192.168.1.20:5000", "192.168.1.5:8790"
	w := httptest.NewRecorder()
	handleResLib(w, r)
	if w.Code != 403 {
		t.Errorf("LAN allowed: %d", w.Code)
	}
}
