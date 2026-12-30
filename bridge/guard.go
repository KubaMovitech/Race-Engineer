package main

import (
	"net"
	"net/http"
	"strings"
)

// Every request to the bridge passes here first. The bridge listens only on this pc, but any web page open in the
// browser can send requests to localhost: without a check it could read the telemetry or change the settings.
//   - the address must be localhost (a site can make its own name point to 127.0.0.1);
//   - a request from another page is refused, whatever it asks; only opening the app itself from a link is allowed;
//   - whatever changes something is a POST with JSON; only the telemetries of the user are a PUT with the file (files.go).
func guard(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !isLocalHost(r.Host) || foreignPage(r) {
			http.Error(w, "solo dall'app di questo PC", http.StatusForbidden)
			return
		}
		file := r.Method == http.MethodPut && r.URL.Path == "/files" && r.Header.Get("Content-Type") == "application/octet-stream"
		if r.Method != http.MethodGet && r.Method != http.MethodHead && !file && !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
			http.Error(w, "POST json", http.StatusBadRequest)
			return
		}
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cross-Origin-Resource-Policy", "same-origin")
		w.Header().Set("Content-Security-Policy", "frame-ancestors 'self'")
		next.ServeHTTP(w, r)
	})
}

func isLocalHost(h string) bool {
	h = strings.ToLower(h)
	if n, _, err := net.SplitHostPort(h); err == nil {
		h = n
	}
	return h == "localhost" || h == "127.0.0.1" || h == "::1" || h == "[::1]"
}

func foreignPage(r *http.Request) bool {
	if o := r.Header.Get("Origin"); o != "" && !strings.EqualFold(o, "http://"+r.Host) {
		return true
	}
	switch r.Header.Get("Sec-Fetch-Site") {
	case "", "none", "same-origin": // OBS and old browsers send nothing
		return false
	}
	return !(r.Method == http.MethodGet && r.URL.Path == "/" && r.Header.Get("Sec-Fetch-Mode") == "navigate" && r.Header.Get("Sec-Fetch-Dest") == "document")
}
