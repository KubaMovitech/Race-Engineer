package main

import (
	"encoding/json"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"
)

// the laps and the best lap come from the .ldx beside the .ld
func TestLdx(t *testing.T) {
	dir := t.TempDir()
	ld := filepath.Join(dir, "a.ld")
	os.WriteFile(ld, []byte("LD"), 0644)
	if m := readLdx(ld); m.Laps != nil || m.Best != 0 {
		t.Fatalf("no .ldx: %+v", m)
	}
	os.WriteFile(ld+"x", []byte(`<String Id="Total Laps" Value="8"/><String Id="Fastest Time" Value="1:15.841"/><String Id="Fastest Lap" Value="5"/>`), 0644)
	if m := readLdx(ld); m.Laps == nil || *m.Laps != 8 || m.Best != 75.841 || m.BestLap != 5 {
		t.Fatalf("%+v", m)
	}
	cut := filepath.Join(dir, "cut.ld")
	os.WriteFile(cut+"x", []byte(`<String Id="Total Laps" Value="12"/><String Id="Fastest Time" Value="0:00.129"/><String Id="Fastest Lap" Value="1"/>`), 0644)
	if m := readLdx(cut); m.Laps != nil || m.Best != 0 || m.BestLap != 0 {
		t.Fatalf("recording cut short: %+v", m)
	}
	for s, want := range map[string]float64{"": 0, "x": 0, "59.5": 59.5, "1:02:03.5": 3723.5, "-1": 0} {
		if g := parseLapTime(s); g != want {
			t.Errorf("%q: %v", s, g)
		}
	}
}

// the shops' telemetry beside the setups is listed and served; nothing else of that folder is
func TestShopTelemetry(t *testing.T) {
	ud := t.TempDir()
	dir := filepath.Join(ud, "player", "Settings", "Bahrain")
	os.MkdirAll(dir, 0755)
	os.MkdirAll(filepath.Join(ud, "Telemetry"), 0755)
	os.WriteFile(filepath.Join(dir, "GO V1.4 MOTEC.ld"), []byte("SHOP"), 0644)
	os.WriteFile(filepath.Join(dir, "GO V1.4.svm"), []byte("SVM"), 0644)
	userData.Store(ud)
	defer userData.Store("")
	get := func(url string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("GET", url, nil)
		r.RemoteAddr, r.Host = "127.0.0.1:5000", "localhost:8790"
		w := httptest.NewRecorder()
		if len(url) > 7 {
			handleLdFile(w, r)
		} else {
			handleLdLib(w, r)
		}
		return w
	}
	var L struct {
		Ok    bool
		Dirs  []string
		Files []struct{ P string }
	}
	json.Unmarshal(get("/ldlib").Body.Bytes(), &L)
	if !L.Ok || len(L.Dirs) != 1 || len(L.Files) != 1 || L.Files[0].P != "SET:/Bahrain/GO V1.4 MOTEC.ld" {
		t.Fatalf("%+v", L)
	}
	if w := get("/ldlib/file?p=SET:/Bahrain/GO%20V1.4%20MOTEC.ld"); w.Code != 200 || w.Body.String() != "SHOP" {
		t.Fatalf("file: %d", w.Code)
	}
	for _, bad := range []string{"SET:/Bahrain/GO%20V1.4.svm", "SET:/../../secret.ld", "SET:/"} {
		if w := get("/ldlib/file?p=" + bad); w.Code == 200 {
			t.Errorf("%s served", bad)
		}
	}
}

// Online every human is «isPlayer»: the one at this PC is the name found in most files. Only its laps are listed.
func TestResultsPlayer(t *testing.T) {
	drv := func(name, laps string) string {
		return `<Driver><Name>` + name + `</Name><CarType>Genesis GMR-001</CarType><CarClass>Hyper</CarClass><isPlayer>1</isPlayer><Position>4</Position><ClassPosition>2</ClassPosition><BestLapTime>75.8406</BestLapTime>` + laps + `</Driver>`
	}
	laps := `<Lap num="1" p="3" et="--.---" fcompound="0,Hard">--.----</Lap><Lap num="2" p="1" et="404.46" s1="28.3" fcompound="1,Medium">75.8406</Lap>`
	file := func(body string) string {
		return `<rFactorXML><RaceResults><Setting>Multiplayer</Setting><DateTime>1798568588</DateTime><TrackVenue>Indianapolis Motor Speedway</TrackVenue><TrackCourse>Indianapolis Road Course</TrackCourse><Practice1><DateTime>1798568593</DateTime>` + body + `</Practice1></RaceResults></rFactorXML>`
	}
	ud := t.TempDir()
	dir := filepath.Join(ud, "Log", "Results")
	os.MkdirAll(dir, 0755)
	os.WriteFile(filepath.Join(dir, "a.xml"), []byte(file(drv("Altro Uno", "")+drv("Io Pilota#1234", laps))), 0644)
	os.WriteFile(filepath.Join(dir, "b.xml"), []byte(file(drv("Io Pilota", laps)+drv("Altro Due", ""))), 0644)
	L := listResults(dir)
	if len(L) != 2 {
		t.Fatalf("%d files", len(L))
	}
	for _, f := range L {
		if !f.Mp || f.Course != "Indianapolis Road Course" || f.T0 != 1798568588 || len(f.Me) != 1 {
			t.Fatalf("%+v", f.resMeta)
		}
		m := f.Me[0]
		if m.name != "io pilota" || m.T0 != 1798568593 || m.N != 2 || m.CPos != 2 || m.Car != "Genesis GMR-001" || len(m.Laps) != 2 {
			t.Fatalf("%+v", m)
		}
		// names never leave the bridge: neither the player's nor the others'
		b, _ := json.Marshal(f)
		if string(mustJSON(m.Laps)) != `[[null,null,"Hard"],[75.8406,404.46,"Medium"]]` || containsAny(string(b), "Pilota", "pilota", "Altro") {
			t.Fatalf("json: %s", b)
		}
	}
}

// with few files other drivers are as frequent as the player: the name in the MoTeC files decides, otherwise nobody
func TestOwnDriver(t *testing.T) {
	m := func(names ...string) resMeta {
		r := resMeta{}
		for _, n := range names {
			r.drv = append(r.drv, resMe{name: n})
		}
		return r
	}
	two := []resMeta{m("io", "altro"), m("io", "altro")}
	for _, c := range []struct {
		files []resMeta
		rec   map[string]bool
		want  string
	}{{two, nil, ""}, {two, map[string]bool{"io": true}, "io"}, {two, map[string]bool{"negozio": true}, ""}, {append(two, m("io")), nil, "io"}, {nil, nil, ""}} {
		for i := 0; i < 20; i++ { // the order of a map changes at every run
			if g := ownDriver(c.files, c.rec); g != c.want {
				t.Fatalf("%v %v: %q", c.files, c.rec, g)
			}
		}
	}
}

func mustJSON(v any) []byte { b, _ := json.Marshal(v); return b }

func containsAny(s string, l ...string) bool {
	for _, x := range l {
		for i := 0; i+len(x) <= len(s); i++ {
			if s[i:i+len(x)] == x {
				return true
			}
		}
	}
	return false
}

// the setup diary: one entry per setup while it stays the same, a new one when a value or the name changes
func TestSetupLog(t *testing.T) {
	js := func(s string) any { var v any; json.Unmarshal([]byte(s), &v); return v }
	sum := js(`{"activeSetup":"Monza\\GO V1.5","currentTrackFolder":"Monza","car":{"displayProperties":{"displayName":"Genesis #17","fullTreePath":"WEC 2026, Hypercar"}}}`)
	// n = laps left: what depends on it is not setup
	gar := func(rw string, n int) any {
		return js(`{"VM_REAR_WING":{"stringValue":"` + rw + `"},"VM_X":{"stringValue":"N/D"},"WM_CAMBER-W_FL":{"stringValue":"-1.0 °"},"VM_FUEL_LEVEL":{"stringValue":"0.` + itoa(n) + `"},
			"VM_VIRTUAL_ENERGY":{"stringValue":"100% (` + itoa(n) + `.5 giri)"},"WM_COMPOUND-W_FL":{"stringValue":"` + itoa(n) + `% Dura"},"VM_BRAKE_PRESSURE":{"stringValue":"120 kgf (100%)"},"altro":3}`)
	}
	now := time.Unix(1800000000, 0)
	path := filepath.Join(t.TempDir(), "s.json")
	l := &setupLog{}
	l.load(path)
	add := func(rw string, ch int, after time.Duration) {
		r, ok := parseSetupRun(sum, gar(rw, ch), now.Add(after))
		if !ok {
			t.Fatal("not read")
		}
		l.note(r)
	}
	add("P18", 42, 0)
	add("P18", 41, 20*time.Second)
	add("P17", 41, 40*time.Second)
	add("P17", 41, 2*time.Hour)
	l2 := &setupLog{}
	l2.load(path)
	if len(l2.runs) != 3 || l2.runs[0].T1-l2.runs[0].T0 != 20 || l2.runs[0].Name != "Monza/GO V1.5" || len(l2.runs[0].Vals) != 6 {
		t.Fatalf("%+v", l2.runs)
	}
	if v := l2.runs[0].Vals; v["WM_CAMBER-W_FL"] != "-1.0 °" || v["WM_COMPOUND-W_FL"] != "Dura" || v["VM_VIRTUAL_ENERGY"] != "100%" || v["VM_BRAKE_PRESSURE"] != "120 kgf (100%)" {
		t.Errorf("%+v", v)
	}
	if _, ok := parseSetupRun(js(`{}`), gar("P18", 0), now); ok {
		t.Error("a setup without a name was kept")
	}
	r := httptest.NewRequest("GET", "/setuplog", nil)
	r.RemoteAddr, r.Host = "192.168.1.20:5000", "192.168.1.5:8790"
	w := httptest.NewRecorder()
	handleSetupLog(w, r)
	if w.Code != 403 {
		t.Errorf("LAN allowed: %d", w.Code)
	}
}
