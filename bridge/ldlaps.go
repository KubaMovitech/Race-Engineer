package main

import (
	"encoding/binary"
	"encoding/json"
	"io"
	"io/fs"
	"math"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
)

// The laps of every MoTeC file of the user, for the calibration (app/calib.js): lap time, fuel and tyre wear at the start and at
// the end of each complete lap. Only those channels are read (a few hundred kB of a 100 MB file), once per file while size and time
// stay the same. Nothing about the driver leaves the file. Only to this PC.

type ldLap [6]float64 // lap number, time (s; ≤ 0 = the game did not count it), fuel at the start and at the end, wear at the start and at the end (mean of 4)

type ldRun struct {
	Date  string  `json:"d"`
	Car   string  `json:"car"`
	Class string  `json:"cls"`
	Venue string  `json:"trk"`
	Laps  []ldLap `json:"l"`
}

type ldChan struct {
	off        int64
	n, size, f int
	float      bool
	shift, k   float64
	data       []byte
}

func f16(h uint16) float64 {
	s, e, m := 1.0, int(h>>10)&0x1f, float64(h&0x3ff)
	if h&0x8000 != 0 {
		s = -1
	}
	switch e {
	case 0:
		return s * math.Pow(2, -14) * m / 1024
	case 31:
		return math.NaN()
	}
	return s * math.Pow(2, float64(e-15)) * (1 + m/1024)
}

func (c *ldChan) num(b []byte) float64 {
	switch {
	case c.float && c.size == 4:
		return float64(math.Float32frombits(binary.LittleEndian.Uint32(b)))
	case c.float:
		return f16(binary.LittleEndian.Uint16(b))
	case c.size == 4:
		return float64(int32(binary.LittleEndian.Uint32(b)))*c.k + c.shift
	case c.size == 2:
		return float64(int16(binary.LittleEndian.Uint16(b)))*c.k + c.shift
	}
	return float64(int8(b[0]))*c.k + c.shift
}

// the value of a channel at a time, read straight from the file
func (c *ldChan) at(r io.ReaderAt, t float64) float64 {
	if c == nil || c.n == 0 {
		return math.NaN()
	}
	i := int(t * float64(c.f))
	if i < 0 {
		i = 0
	}
	if i >= c.n {
		i = c.n - 1
	}
	var b [4]byte
	if _, err := r.ReadAt(b[:c.size], c.off+int64(i*c.size)); err != nil {
		return math.NaN()
	}
	return c.num(b[:c.size])
}

// class and car of the vehicle block, where LMU writes them (event → venue → vehicle): the car field of the header stays empty
func ldVehicle(r io.ReaderAt) (cls, car string) {
	var p [4]byte
	u16 := func(o int64) int64 {
		if _, err := r.ReadAt(p[:2], o); err != nil {
			return 0
		}
		return int64(binary.LittleEndian.Uint16(p[:2]))
	}
	if _, err := r.ReadAt(p[:4], 0x24); err != nil {
		return
	}
	ev := int64(binary.LittleEndian.Uint32(p[:4]))
	if ev <= 0 || ev > 1<<20 {
		return
	}
	vn := u16(ev + 1152)
	if vn == 0 {
		return
	}
	ve := u16(vn + 1098)
	if ve <= 0x200 {
		return
	}
	b := make([]byte, 128)
	if _, err := r.ReadAt(b, ve); err != nil {
		return
	}
	cls, car = hdrStr(b, 0, 64), hdrStr(b, 64, 64)
	bad := func(s string) bool {
		return s == "" || strings.ContainsFunc(s, func(c rune) bool { return c < 0x20 || c == 0xfffd })
	}
	if bad(cls) || bad(car) {
		return "", ""
	}
	return
}

func readLdRun(full string) (ldRun, bool) {
	f, err := os.Open(full)
	if err != nil {
		return ldRun{}, false
	}
	defer f.Close()
	st, err := f.Stat()
	if err != nil {
		return ldRun{}, false
	}
	size := st.Size()
	h := make([]byte, 0x1A0)
	if _, err := f.ReadAt(h, 0); err != nil {
		return ldRun{}, false
	}
	out := ldRun{Date: hdrStr(h, 0x5e, 16) + " " + hdrStr(h, 0x7e, 16), Car: hdrStr(h, 0xde, 64), Venue: hdrStr(h, 0x15e, 64)}
	cls, car := ldVehicle(f)
	out.Class = cls
	if out.Car == "" {
		out.Car = car
	}
	want := map[string]*ldChan{"Lap Number": nil, "Last Laptime": nil, "Fuel Level": nil, "Tyre Wear FL": nil, "Tyre Wear FR": nil, "Tyre Wear RL": nil, "Tyre Wear RR": nil}
	b := make([]byte, 124)
	for p, guard := int64(binary.LittleEndian.Uint32(h[8:])), 0; p > 0 && p+124 <= size && guard < 4000; guard++ {
		if _, err := f.ReadAt(b, p); err != nil {
			break
		}
		if c, ok := want[hdrStr(b, 32, 32)]; ok && c == nil {
			u := func(o int) float64 { return float64(int16(binary.LittleEndian.Uint16(b[o:]))) }
			sc := u(28)
			if sc == 0 {
				sc = 1
			}
			n := &ldChan{off: int64(binary.LittleEndian.Uint32(b[8:])), n: int(binary.LittleEndian.Uint32(b[12:])), f: int(binary.LittleEndian.Uint16(b[22:])),
				float: binary.LittleEndian.Uint16(b[18:]) == 7, size: 4, shift: u(24), k: u(26) / sc * math.Pow(10, -u(30))}
			switch binary.LittleEndian.Uint16(b[20:]) {
			case 1:
				n.size = 1
			case 2:
				n.size = 2
			}
			if n.f > 0 && n.n > 0 && n.off+int64(n.n)*int64(n.size) <= size && !(n.float && n.size == 1) {
				want[hdrStr(b, 32, 32)] = n
			}
		}
		nx := int64(binary.LittleEndian.Uint32(b[4:]))
		if nx == p {
			break
		}
		p = nx
	}
	lap, last, fuel := want["Lap Number"], want["Last Laptime"], want["Fuel Level"]
	if lap == nil || last == nil || fuel == nil {
		return out, false
	}
	raw := make([]byte, lap.n*lap.size)
	if _, err := f.ReadAt(raw, lap.off); err != nil {
		return out, false
	}
	// where the lap number changes: a lap counts when both its ends are in the file
	type edge struct {
		t float64
		n float64
	}
	E := []edge{}
	prev := math.NaN()
	for i := 0; i < lap.n; i++ {
		v := math.Round(lap.num(raw[i*lap.size:]))
		if v != prev && !math.IsNaN(prev) {
			E = append(E, edge{float64(i) / float64(lap.f), v})
		}
		prev = v
	}
	wear := func(t float64) float64 {
		s := 0.0
		for _, w := range []string{"FL", "FR", "RL", "RR"} {
			s += want["Tyre Wear "+w].at(f, t)
		}
		return s / 4
	}
	r4 := func(x float64) float64 {
		if math.IsNaN(x) || math.IsInf(x, 0) {
			return -1
		}
		return math.Round(x*1e4) / 1e4
	}
	end := float64(lap.n) / float64(lap.f)
	for i := 0; i+1 < len(E); i++ {
		a, z := E[i], E[i+1]
		d := z.t - a.t
		if z.n != a.n+1 || d < 20 || z.t+1 > end {
			continue
		}
		t := last.at(f, z.t+1) // the game writes the time of the lap just after the line
		if !(t > 0) || math.Abs(t-d) > 1 {
			t = 0
		}
		out.Laps = append(out.Laps, ldLap{a.n, r4(t), r4(fuel.at(f, a.t+.5)), r4(fuel.at(f, z.t-.5)), r4(wear(a.t + .5)), r4(wear(z.t - .5))})
	}
	return out, true
}

var lapScan struct {
	sync.Mutex
	busy        bool
	done, total int
	runs        map[metaKey]*ldRun // nil value: read, nothing to use in it
}

// every MoTeC of the user in the telemetry folders (never the reference laps)
func lapFiles() []metaKey {
	roots, err := telemetryRoots()
	if err != nil {
		return nil
	}
	out := []metaKey{}
	for _, root := range roots {
		if root.prefix == setPrefix {
			continue
		}
		base := root.dir
		filepath.WalkDir(base, func(p string, d fs.DirEntry, err error) error {
			if err != nil {
				return nil
			}
			if d.IsDir() {
				rel, _ := filepath.Rel(base, p)
				if strings.EqualFold(d.Name(), refDir) || strings.Count(rel, string(filepath.Separator)) >= 3 {
					return filepath.SkipDir
				}
				return nil
			}
			if !strings.HasSuffix(strings.ToLower(p), ".ld") || len(out) >= 5000 {
				return nil
			}
			if fi, err := d.Info(); err == nil && fi.Size() > 1<<20 && fi.Size() < 1<<30 && time.Since(fi.ModTime()) > 15*time.Second {
				out = append(out, metaKey{p, fi.Size(), fi.ModTime().Unix()})
			}
			return nil
		})
	}
	return out
}

func scanLaps(files []metaKey) {
	jobs := make(chan metaKey)
	var wg sync.WaitGroup
	for i := 0; i < 4; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for k := range jobs {
				r, ok := readLdRun(k.p)
				lapScan.Lock()
				if ok && len(r.Laps) > 0 {
					lapScan.runs[k] = &r
				} else {
					lapScan.runs[k] = nil
				}
				lapScan.done++
				lapScan.Unlock()
			}
		}()
	}
	for _, k := range files {
		jobs <- k
	}
	close(jobs)
	wg.Wait()
	lapScan.Lock()
	lapScan.busy = false
	lapScan.Unlock()
}

// GET /ldlaps → {"ok":true,"done":796,"total":796,"runs":[{"d","car","cls","trk","l":[[n,t,fuel0,fuel1,wear0,wear1]…]}…]}
// While the files are being read done < total and there are no runs: ask again.
func handleLdLaps(w http.ResponseWriter, r *http.Request) {
	if !localOnly(w, r) {
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	files := lapFiles()
	lapScan.Lock()
	defer lapScan.Unlock()
	if lapScan.runs == nil {
		lapScan.runs = map[metaKey]*ldRun{}
	}
	if !lapScan.busy {
		miss := []metaKey{}
		for _, k := range files {
			if _, ok := lapScan.runs[k]; !ok {
				miss = append(miss, k)
			}
		}
		if len(miss) > 0 {
			lapScan.busy, lapScan.done, lapScan.total = true, 0, len(miss)
			go scanLaps(miss)
		}
	}
	if lapScan.busy {
		json.NewEncoder(w).Encode(M{"ok": true, "done": lapScan.done, "total": lapScan.total})
		return
	}
	runs := []*ldRun{}
	for _, k := range files {
		if x := lapScan.runs[k]; x != nil {
			runs = append(runs, x)
		}
	}
	sort.Slice(runs, func(i, j int) bool { return runs[i].Date < runs[j].Date })
	json.NewEncoder(w).Encode(M{"ok": true, "done": len(files), "total": len(files), "runs": runs})
}
