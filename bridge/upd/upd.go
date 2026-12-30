// Package upd is what the update channel says (version.json) and its signature.
//
// The SHA-256 of the two files comes from the same place as the files: alone it only catches a broken download.
// The signature (Ed25519, field "sig") proves who published them: the private keys stay with the author, outside the
// repository, and the bridge has only the public ones. Bridges up to 3.4.0 ignore the field.
package upd

import (
	"crypto/ed25519"
	"encoding/base64"
	"errors"
	"strconv"
	"strings"
)

// Keys: the public keys a version may be signed with. The second one is the spare, to be used (and then replaced)
// only if the first is lost: with neither of them no bridge can update itself any more.
var Keys = []string{
	"tUwIAlZD7AyFLdtXDRH108uV2hIGxscWxi9n37LFc0o=",
	"hz0YXFivdvNO4b8zhmpdEoas9FRxOpK9QNgqOvXzH4M=",
}

type File struct {
	File   string `json:"file"`
	Sha256 string `json:"sha256"`
}

type Remote struct {
	Version string   `json:"version"`
	Date    string   `json:"date"`
	Notes   []string `json:"notes"`
	Relay   *string  `json:"relay,omitempty"` // team server; absent = keep the last one known
	Bridge  File     `json:"bridge"`
	App     File     `json:"app"`
	Sig     string   `json:"sig,omitempty"`
}

// message is what gets signed: every field with its length in front, so no two different versions give the same bytes.
func (r *Remote) message() []byte {
	f := []string{"data-engineer-update/1", r.Version, r.Date, r.Bridge.File, strings.ToLower(r.Bridge.Sha256), r.App.File, strings.ToLower(r.App.Sha256)}
	if r.Relay != nil {
		f = append(f, "relay", *r.Relay)
	} else {
		f = append(f, "no relay")
	}
	f = append(f, r.Notes...)
	var b strings.Builder
	for _, s := range f {
		b.WriteString(strconv.Itoa(len(s)) + ":" + s + ",")
	}
	return []byte(b.String())
}

func (r *Remote) Sign(key ed25519.PrivateKey) {
	r.Sig = base64.StdEncoding.EncodeToString(ed25519.Sign(key, r.message()))
}

// Verify: nil only when one of our keys signed exactly this content.
func (r *Remote) Verify() error {
	if r.Sig == "" {
		return errors.New("aggiornamento senza firma: non installato")
	}
	sig, err := base64.StdEncoding.DecodeString(r.Sig)
	if err == nil {
		for _, k := range Keys {
			if pub, e := base64.StdEncoding.DecodeString(k); e == nil && len(pub) == ed25519.PublicKeySize && ed25519.Verify(pub, r.message(), sig) {
				return nil
			}
		}
	}
	return errors.New("firma dell'aggiornamento non valida: non installato")
}
