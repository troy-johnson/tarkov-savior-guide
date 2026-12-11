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
	// The green logo is clearly greener than the grey one, and both have transparent corners.
	green := map[Kind]float64{}
	for _, k := range []Kind{Green, Grey} {
		img, err := Image(k, 48)
		if err != nil {
			t.Fatal(err)
		}
		var sum, n float64
		for y := 0; y < 48; y++ {
			for x := 0; x < 48; x++ {
				p := img.NRGBAAt(x, y)
				if p.A > 200 {
					sum += float64(p.G) - (float64(p.R)+float64(p.B))/2
					n++
				}
			}
		}
		green[k] = sum / n
		if img.NRGBAAt(0, 0).A > 40 {
			t.Fatalf("%s: corner is not transparent", k)
		}
	}
	if green[Green] < green[Grey]+10 {
		t.Fatalf("green %.1f, grey %.1f", green[Green], green[Grey])
	}
}
