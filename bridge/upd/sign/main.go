// The author's tool for the update signature (used by release.sh). Never prints a private key.
//
//	go run ./upd/sign -new                  creates the two keys (never overwrites them) and prints the public ones
//	go run ./upd/sign <path>/version.json   signs the file in place
//	go run ./upd/sign -check <path>/version.json
//
// The keys are in the folder DE_SIGN_DIR, or .data-engineer in the user's folder. DE_SIGN_KEY=spare uses the spare one.
package main

import (
	"bytes"
	"crypto/ed25519"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"databridge/upd"
)

func dir() string {
	if d := os.Getenv("DE_SIGN_DIR"); d != "" {
		return d
	}
	h, err := os.UserHomeDir()
	stop(err)
	return filepath.Join(h, ".data-engineer")
}

func stop(err error) {
	if err != nil {
		fmt.Fprintln(os.Stderr, "ERRORE:", err)
		os.Exit(1)
	}
}

func main() {
	a := os.Args[1:]
	switch {
	case len(a) == 1 && a[0] == "-new":
		stop(os.MkdirAll(dir(), 0700))
		for _, n := range []string{"main", "spare"} {
			p := filepath.Join(dir(), "update-"+n+".key")
			f, err := os.OpenFile(p, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600) // never over an existing key
			stop(err)
			pub, key, err := ed25519.GenerateKey(nil)
			stop(err)
			_, err = f.WriteString(base64.StdEncoding.EncodeToString(key.Seed()) + "\n")
			stop(err)
			stop(f.Close())
			fmt.Println(n, base64.StdEncoding.EncodeToString(pub))
		}
	case len(a) == 2 && a[0] == "-check":
		_, rm := read(a[1])
		stop(rm.Verify())
		fmt.Println("firma valida:", rm.Version)
	case len(a) == 1 && !strings.HasPrefix(a[0], "-"):
		n := os.Getenv("DE_SIGN_KEY")
		if n == "" {
			n = "main"
		}
		b, err := os.ReadFile(filepath.Join(dir(), "update-"+n+".key"))
		stop(err)
		seed, err := base64.StdEncoding.DecodeString(strings.TrimSpace(string(b)))
		if err == nil && len(seed) != ed25519.SeedSize {
			err = errors.New("chiave non valida")
		}
		stop(err)
		raw, rm := read(a[0])
		rm.Sign(ed25519.NewKeyFromSeed(seed))
		stop(rm.Verify()) // the bridge must accept it: a key that is not one of upd.Keys stops the release here
		raw["sig"] = rm.Sig
		var o bytes.Buffer
		e := json.NewEncoder(&o)
		e.SetEscapeHTML(false)
		e.SetIndent("", " ")
		stop(e.Encode(raw))
		stop(os.WriteFile(a[0], o.Bytes(), 0644))
		fmt.Println("firmato:", rm.Version)
	default:
		fmt.Fprintln(os.Stderr, "uso: sign -new | sign [-check] version.json")
		os.Exit(2)
	}
}

func read(p string) (map[string]any, *upd.Remote) {
	b, err := os.ReadFile(p)
	stop(err)
	raw, rm := map[string]any{}, &upd.Remote{}
	stop(json.Unmarshal(b, &raw))
	stop(json.Unmarshal(b, rm))
	return raw, rm
}
