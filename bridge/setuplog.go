package main

import (
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

// Which setup each run was driven with. The files of a run do not say it (the .duckdb has it only sometimes), but
// while the player is on track the game does: name of the loaded setup, car and every value shown in the garage.
// The bridge writes it down as it changes, in lmu_setups.json next to the program; the Libreria finds the setup of a
// run by its time. It stays on this PC: the list answers only to this computer.

const setupLogMax = 300

type setupRun struct {
	T0    int64             `json:"t0"`             // first and last time it was seen on track (unix)
	T1    int64             `json:"t1"`             //
	Name  string            `json:"name"`           // «Monza/GO V1.5 …», as in the Settings folder, without .svm
	Car   string            `json:"car"`            // as the game shows it
	Cls   string            `json:"cls,omitempty"`  // «WEC 2026, Hypercar, …»
	Track string            `json:"track"`          // the game's folder for the track
	Vals  map[string]string `json:"vals,omitempty"` // VM_* (car) and WM_*-W_FL (wheel) → value shown
}

type setupLog struct {
	mu   sync.Mutex
	path string
	runs []setupRun
}

var setups = &setupLog{}

func setupLogPath() string { return filepath.Join(filepath.Dir(cfgPath()), "lmu_setups.json") }

func (l *setupLog) load(path string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.path, l.runs = path, nil
	if b, err := os.ReadFile(path); err == nil {
		json.Unmarshal(b, &l.runs)
	}
}

// Part of what the garage shows changes while driving: «(42.5 giri)» after fuel and energy, «93% Dura» on a used tyre.
// It is not setup: left out, or every lap would look like a new one.
var (
	setupLaps = regexp.MustCompile(`\s*\([\d.,]+ [^\d\s%)]+\)$`)
	setupWorn = regexp.MustCompile(`^\d+% `)
)

// fuel and energy on board, not to be compared to say that the setup changed
var setupLoad = regexp.MustCompile(`^VM_(FUEL|VIRTUAL_ENERGY|NUM_PITSTOPS|PITSTOP)|^WM_COMPOUND`)

// settings the car does not have
var noSetting = regexp.MustCompile(`(?i)^(|n/?a|n/d|non[ -](adjustable|regolabile)|separat[ao]|detached)$`)

// what the game says → one entry; false when the setup in use is not known
func parseSetupRun(summary, garage any, now time.Time) (setupRun, bool) {
	name, _ := jget(summary, "activeSetup").(string)
	car, _ := jget(summary, "car", "displayProperties", "displayName").(string)
	cls, _ := jget(summary, "car", "displayProperties", "fullTreePath").(string)
	track, _ := jget(summary, "currentTrackFolder").(string)
	r := setupRun{T0: now.Unix(), T1: now.Unix(), Name: strings.ReplaceAll(name, `\`, "/"), Car: car, Cls: cls, Track: track, Vals: map[string]string{}}
	if g, ok := garage.(map[string]any); ok {
		for k, v := range g {
			m, ok := v.(map[string]any)
			if !ok || !strings.HasPrefix(k, "VM_") && !strings.HasPrefix(k, "WM_") {
				continue
			}
			s, _ := m["stringValue"].(string)
			s = setupLaps.ReplaceAllString(strings.TrimSpace(s), "")
			if strings.HasPrefix(k, "WM_COMPOUND") {
				s = setupWorn.ReplaceAllString(s, "")
			}
			if noSetting.MatchString(s) || len(s) > 48 {
				continue
			}
			r.Vals[k] = s
		}
	}
	return r, r.Name != "" && len(r.Vals) > 0
}

func sameSetup(a, b setupRun) bool {
	if a.Name != b.Name || a.Car != b.Car || a.Track != b.Track || len(a.Vals) != len(b.Vals) {
		return false
	}
	for k, v := range a.Vals {
		if b.Vals[k] != v && !setupLoad.MatchString(k) {
			return false
		}
	}
	return true
}

// the same setup seen again within 10 minutes makes its entry longer; anything else is a new entry
func (l *setupLog) note(r setupRun) {
	l.mu.Lock()
	defer l.mu.Unlock()
	write := true
	if n := len(l.runs); n > 0 && sameSetup(l.runs[n-1], r) && r.T0-l.runs[n-1].T1 < 600 {
		write = r.T1-l.runs[n-1].T1 >= 15
		l.runs[n-1].T1 = r.T1
	} else {
		l.runs = append(l.runs, r)
	}
	if n := len(l.runs); n > setupLogMax {
		l.runs = append([]setupRun{}, l.runs[n-setupLogMax:]...)
	}
	if !write || l.path == "" {
		return
	}
	if b, err := json.Marshal(l.runs); err == nil {
		tmp := l.path + ".new"
		if os.WriteFile(tmp, b, 0644) == nil {
			os.Rename(tmp, l.path)
		}
	}
}

// GET /setuplog → {"ok":true,"runs":[{"t0":…,"t1":…,"name":"Monza/GO V1.5 …","car":"…","track":"Monza","vals":{"VM_…":"…"}}]}
func handleSetupLog(w http.ResponseWriter, r *http.Request) {
	if !localOnly(w, r) {
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	setups.mu.Lock()
	defer setups.mu.Unlock()
	runs := setups.runs
	if runs == nil {
		runs = []setupRun{}
	}
	json.NewEncoder(w).Encode(M{"ok": true, "runs": runs})
}
