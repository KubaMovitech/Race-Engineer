package main

import (
	"io"
	"os"
	"regexp"
	"strconv"
	"strings"
	"sync"
)

// Beside each MoTeC .ld the game writes a small .ldx with the number of laps and the fastest one: enough for the
// Libreria to say what a session was without opening the .ld (tens of MB).
// The «_Setup_…» values of the .ldx are NOT used: on real files they stay the same for every car and every setup
// (2 different sets in 793 files), so they are not the setup of the run. The setup comes from setuplog.go.
// The .svm the game writes beside each .ld is not it either: 780 files, all with the same content (a default Ferrari 296).

type ldxMeta struct {
	Laps    *int    `json:"laps,omitempty"` // laps counted by MoTeC, nil when there is no .ldx
	Best    float64 `json:"best,omitempty"` // seconds
	BestLap int     `json:"bestLap,omitempty"`
}

var (
	ldxCache  sync.Map
	ldxLapsRe = regexp.MustCompile(`Id="Total Laps" Value="(\d+)"`)
	ldxBestRe = regexp.MustCompile(`Id="Fastest Time" Value="([^"]+)"`)
	ldxLapRe  = regexp.MustCompile(`Id="Fastest Lap" Value="(\d+)"`)
)

// "1:15.841", "75.841" or "1:02:15.841" → seconds; 0 when it is not a time
func parseLapTime(s string) float64 {
	t := 0.0
	for _, p := range strings.Split(strings.TrimSpace(s), ":") {
		v, err := strconv.ParseFloat(p, 64)
		if err != nil || v < 0 {
			return 0
		}
		t = t*60 + v
	}
	return r3(t)
}

func readLdx(ld string) ldxMeta {
	l := strings.ToLower(ld)
	if !strings.HasSuffix(l, ".ld") {
		return ldxMeta{}
	}
	p := ld + "x"
	fi, err := os.Stat(p)
	if err != nil || fi.IsDir() {
		return ldxMeta{}
	}
	k := metaKey{p, fi.Size(), fi.ModTime().Unix()}
	if v, ok := ldxCache.Load(k); ok {
		return v.(ldxMeta)
	}
	m := ldxMeta{}
	if f, err := os.Open(p); err == nil {
		b, _ := io.ReadAll(io.LimitReader(f, 64<<10))
		f.Close()
		x := string(b)
		if v := ldxLapsRe.FindStringSubmatch(x); v != nil {
			if n, err := strconv.Atoi(v[1]); err == nil {
				m.Laps = &n
			}
		}
		if v := ldxBestRe.FindStringSubmatch(x); v != nil {
			m.Best = parseLapTime(v[1])
		}
		// a recording cut short: «12 laps, best 0.129» on a file of 0.6 MB. No track is lapped in 10 seconds
		if m.Best > 0 && m.Best < 10 {
			m.Best, m.Laps = 0, nil
		}
		if v := ldxLapRe.FindStringSubmatch(x); v != nil && m.Best > 0 {
			m.BestLap, _ = strconv.Atoi(v[1])
		}
	}
	ldxCache.Store(k, m)
	return m
}
