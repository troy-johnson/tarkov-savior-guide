package icon

import (
	"encoding/binary"
	"testing"
)

func TestTrayICO(t *testing.T) {
	for _, k := range []Kind{Green, Grey} {
		b, err := Tray(k)
		if err != nil {
			t.Fatal(err)
		}
		le := binary.LittleEndian
		if le.Uint16(b[2:]) != 1 || int(le.Uint16(b[4:])) != len(TraySizes) {
			t.Fatal("header")
		}
		end := 0
		for i, s := range TraySizes {
			e := b[6+16*i:]
			if int(e[0]) != s || int(e[1]) != s || le.Uint16(e[6:]) != 32 {
				t.Fatalf("entry %d: %v", i, e[:8])
			}
			end = int(le.Uint32(e[12:]) + le.Uint32(e[8:]))
		}
		if end != len(b) {
			t.Fatalf("last entry ends at %d, file has %d bytes", end, len(b))
		}
	}
}

func TestColors(t *testing.T) {
	// The cloud's colour at the top middle of the 48 px icon.
	for k, want := range map[Kind][3]uint8{Green: {0x3f, 0xbf, 0x6a}, Grey: {0x6e, 0x73, 0x6e}} {
		img, err := Image(k, 48)
		if err != nil {
			t.Fatal(err)
		}
		p := img.NRGBAAt(24, 6)
		if p.A != 255 || absDiff(p.R, want[0]) > 6 || absDiff(p.G, want[1]) > 6 || absDiff(p.B, want[2]) > 6 {
			t.Fatalf("%s: got %v", k, p)
		}
		if img.NRGBAAt(0, 0).A > 40 {
			t.Fatalf("%s: corner is not transparent", k)
		}
	}
}

func absDiff(a, b uint8) uint8 {
	if a > b {
		return a - b
	}
	return b - a
}
