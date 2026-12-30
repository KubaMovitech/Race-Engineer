package main

import (
	"encoding/json"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

// the running game gives its UserData folder with a separator at the end («…\Le Mans Ultimate\UserData\»): <gioco>\LOG,
// where the MoTeC files are, must be found all the same and not looked for inside UserData, where a Log folder exists too
func TestUserDataTrailingSeparator(t *testing.T) {
	game := t.TempDir()
	ud := filepath.Join(game, "UserData")
	for _, d := range []string{filepath.Join(game, "LOG"), filepath.Join(ud, "Telemetry"), filepath.Join(ud, "Log", "Results"), filepath.Join(ud, "player", "Settings")} {
		os.MkdirAll(d, 0755)
	}
	os.WriteFile(filepath.Join(game, "LOG", "Monza P1.ld"), []byte("LDLOG"), 0644)
	defer userData.Store("")
	sep := string(filepath.Separator)
	for _, v := range []string{ud, ud + sep, ud + sep + sep} {
		userData.Store(v)
		if d := gameLogDir(); d != filepath.Join(game, "LOG") {
			t.Errorf("%q: LOG = %q", v, d)
		}
		r := httptest.NewRequest("GET", "/libstatus", nil)
		r.RemoteAddr, r.Host = "127.0.0.1:5000", "localhost:8790"
		w := httptest.NewRecorder()
		handleLibStatus(w, r)
		var s struct{ Log struct{ Dir string } }
		json.Unmarshal(w.Body.Bytes(), &s)
		if s.Log.Dir != filepath.Join(game, "LOG") {
			t.Errorf("%q: libstatus LOG = %q", v, s.Log.Dir)
		}
	}
}
