package main

import (
	"errors"
	"syscall"
	"unsafe"
)

// the key is sealed by Windows for this user (DPAPI): copied to another PC, or read by another user, the file says nothing
const aiSealed = true

type dpBlob struct {
	n uint32
	p *byte
}

func dpapi(fn string, b []byte) ([]byte, error) {
	if len(b) == 0 {
		return nil, errors.New("vuoto")
	}
	const noUI = 1
	in, out := dpBlob{uint32(len(b)), &b[0]}, dpBlob{}
	r, _, err := syscall.NewLazyDLL("crypt32.dll").NewProc(fn).Call(uintptr(unsafe.Pointer(&in)), 0, 0, 0, 0, noUI, uintptr(unsafe.Pointer(&out)))
	if r == 0 {
		return nil, err
	}
	defer syscall.LocalFree(syscall.Handle(unsafe.Pointer(out.p)))
	return append([]byte{}, unsafe.Slice(out.p, out.n)...), nil
}

func aiSeal(b []byte) ([]byte, error) { return dpapi("CryptProtectData", b) }
func aiOpen(b []byte) ([]byte, error) { return dpapi("CryptUnprotectData", b) }
