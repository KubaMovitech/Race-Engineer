package main

import (
	"bytes"
	"compress/gzip"
	"os"
	"path/filepath"
	"testing"
	"time"
)

// the Libreria page sorts files by what is written in them: track, car, driver and date of a .ld (also .ld.gz), car of a .svm
func TestLibMeta(t *testing.T) {
	dir := t.TempDir()
	h := make([]byte, 0x200)
	put := func(off int, s string) { copy(h[off:], s) }
	put(0x5e, "18/10/2026")
	put(0x7e, "16:10:41")
	put(0x9e, "Test Driver")
	put(0xde, "Hypercar")
	put(0x15e, "Autodromo Nazionale Monza")
	ld := filepath.Join(dir, "a.ld")
	os.WriteFile(ld, h, 0644)
	m := readLdMeta(ld, 512, 1)
	if m.Venue != "Autodromo Nazionale Monza" || m.Car != "Hypercar" || m.Driver != "Test Driver" || m.Date != "18/10/2026" || m.Time != "16:10:41" {
		t.Fatalf("ld meta: %+v", m)
	}
	var gz bytes.Buffer
	zw := gzip.NewWriter(&gz)
	zw.Write(h)
	zw.Close()
	ldz := filepath.Join(dir, "b.ld.gz")
	os.WriteFile(ldz, gz.Bytes(), 0644)
	if m := readLdMeta(ldz, int64(gz.Len()), 1); m.Venue != "Autodromo Nazionale Monza" {
		t.Fatalf("ld.gz meta: %+v", m)
	}
	// a file too short is not an error: the fields stay empty
	short := filepath.Join(dir, "c.ld")
	os.WriteFile(short, []byte("LD"), 0644)
	if m := readLdMeta(short, 2, 1); m.Venue != "" {
		t.Fatalf("short: %+v", m)
	}
	svm := filepath.Join(dir, "x.svm")
	os.WriteFile(svm, []byte("VehicleClassSetting=\"BMW_M_Hybrid Hypercar WEC2026\"\n[GENERAL]\n"), 0644)
	if c := readSvmCar(svm, 50, 1); c != "BMW_M_Hybrid Hypercar WEC2026" {
		t.Fatalf("svm car %q", c)
	}
}

func TestDuckMeta(t *testing.T) {
	m := duckMeta(filepath.Join("x", "Autodromo_Nazionale_Monza_P_2026-12-15T22_16_45Z.duckdb"))
	want := time.Date(2026, 12, 15, 22, 16, 45, 0, time.UTC).Local()
	if m.Venue != "Autodromo Nazionale Monza" || m.Date != want.Format("02/01/2006") || m.Time != want.Format("15:04:05") {
		t.Fatalf("%+v", m)
	}
	if m := duckMeta("strano.duckdb"); m != (ldMeta{}) {
		t.Errorf("%+v", m)
	}
	if !isLd("a/B.DuckDB") || isLd("a.duckdb.wal") {
		t.Error("isLd")
	}
}
