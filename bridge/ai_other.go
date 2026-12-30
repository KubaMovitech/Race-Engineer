//go:build !windows

package main

// elsewhere the file is only readable by its owner
const aiSealed = false

func aiSeal(b []byte) ([]byte, error) { return b, nil }
func aiOpen(b []byte) ([]byte, error) { return b, nil }
