package main

import (
	"encoding/binary"
	"math"
	"os"
	"path/filepath"
	"testing"
)

// a small MoTeC .ld: header, vehicle block, channels at 10 Hz in float32 (the lap number in int16, like some exports)
func testLd(t *testing.T, vehicle bool, ch map[string]func(tm float64) float64, secs int) string {
	t.Helper()
	const f, H, CH = 10, 0x2100, 124
	names := []string{}
	for _, k := range []string{"Ground Speed", "Lap Number", "Last Laptime", "Fuel Level", "Tyre Wear FL", "Tyre Wear FR", "Tyre Wear RL", "Tyre Wear RR"} {
		if ch[k] != nil {
			names = append(names, k)
		}
	}
	n := secs * f
	b := make([]byte, H+len(names)*CH+len(names)*n*4)
	put := func(o int, s string) { copy(b[o:], s) }
	le := binary.LittleEndian
	put(0x5e, "18/10/2026")
	put(0x7e, "16:10:41")
	put(0x9e, "Pilota Finto")
	put(0x15e, "Pista Finta")
	if vehicle {
		le.PutUint32(b[0x24:], 0x6e2)
		le.PutUint16(b[0x6e2+1152:], 0x1336)
		le.PutUint16(b[0x1336+1098:], 0x1f54)
		put(0x1f54, "Hyper")
		put(0x1f94, "Prova Custom Team 2026 #7")
	}
	le.PutUint32(b[8:], H)
	at := H + len(names)*CH
	for i, k := range names {
		p := H + i*CH
		if i+1 < len(names) {
			le.PutUint32(b[p+4:], uint32(p+CH))
		}
		le.PutUint32(b[p+8:], uint32(at))
		le.PutUint32(b[p+12:], uint32(n))
		le.PutUint16(b[p+18:], 7)
		le.PutUint16(b[p+20:], 4)
		if k == "Lap Number" {
			le.PutUint16(b[p+18:], 3)
			le.PutUint16(b[p+20:], 2)
		}
		le.PutUint16(b[p+22:], f)
		le.PutUint16(b[p+26:], 1)
		le.PutUint16(b[p+28:], 1)
		put(p+32, k)
		for j := 0; j < n; j++ {
			v := ch[k](float64(j) / f)
			if k == "Lap Number" {
				le.PutUint16(b[at+j*2:], uint16(int16(v)))
			} else {
				le.PutUint32(b[at+j*4:], math.Float32bits(float32(v)))
			}
		}
		at += n * 4
	}
	p := filepath.Join(t.TempDir(), "x.ld")
	if err := os.WriteFile(p, b, 0644); err != nil {
		t.Fatal(err)
	}
	return p
}

func TestReadLdRun(t *testing.T) {
	lap := func(tm float64) float64 { return math.Floor(tm / 60) }
	wear := func(k float64) func(float64) float64 { return func(tm float64) float64 { return tm / 60 * k } }
	ch := map[string]func(float64) float64{
		"Ground Speed": func(float64) float64 { return 200 }, "Lap Number": lap,
		// lap 3 does not count: the game writes −1
		"Last Laptime": func(tm float64) float64 {
			if lap(tm) == 4 {
				return -1
			}
			return 60.02
		},
		"Fuel Level":   func(tm float64) float64 { return 80 - tm/60*3 },
		"Tyre Wear FL": wear(1), "Tyre Wear FR": wear(1), "Tyre Wear RL": wear(2), "Tyre Wear RR": wear(2),
	}
	r, ok := readLdRun(testLd(t, true, ch, 400))
	if !ok || r.Car != "Prova Custom Team 2026 #7" || r.Class != "Hyper" || r.Venue != "Pista Finta" || r.Date != "18/10/2026 16:10:41" {
		t.Fatalf("intestazione: %+v", r)
	}
	// 6 minutes and 40 s: laps 0 and 6 are cut by the edges of the file
	if len(r.Laps) != 5 || r.Laps[0][0] != 1 || r.Laps[4][0] != 5 {
		t.Fatalf("giri: %v", r.Laps)
	}
	near := func(a, b float64) bool { return math.Abs(a-b) < 0.03 }
	l := r.Laps[1]
	if !near(l[1], 60.02) || !near(l[2], 74) || !near(l[3], 71) || !near(l[4], 3) || !near(l[5], 4.5) {
		t.Fatalf("secondo giro: %v", l)
	}
	if r.Laps[2][1] != 0 {
		t.Fatalf("il giro che non conta deve avere tempo 0: %v", r.Laps[2])
	}
	if cls, car := ldVehicle(openLd(t, testLd(t, false, ch, 100))); cls != "" || car != "" {
		t.Fatalf("senza blocco del veicolo: %q %q", cls, car)
	}
	delete(ch, "Fuel Level")
	if _, ok := readLdRun(testLd(t, true, ch, 200)); ok {
		t.Fatal("senza benzina il file non serve alla taratura")
	}
	if m := readLdMeta(testLd(t, true, ch, 100), 1, 1); m.Car != "Prova Custom Team 2026 #7" || m.Class != "Hyper" {
		t.Fatalf("Libreria: auto e classe dal blocco del veicolo: %+v", m)
	}
}

func openLd(t *testing.T, p string) *os.File {
	t.Helper()
	f, err := os.Open(p)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { f.Close() })
	return f
}
