package icon

import (
	"encoding/binary"
	"testing"
)

func TestICO(t *testing.T) {
	b := ICO(Draw(16, Active), Draw(32, Active))
	if binary.LittleEndian.Uint16(b[2:]) != 1 || binary.LittleEndian.Uint16(b[4:]) != 2 {
		t.Fatal("header")
	}
	second := 6 + 16
	size := binary.LittleEndian.Uint32(b[second+8:])
	off := binary.LittleEndian.Uint32(b[second+12:])
	if int(off+size) != len(b) || b[second] != 32 {
		t.Fatalf("entry: off %d size %d len %d", off, size, len(b))
	}
	if Draw(32, Active).RGBAAt(16, 16).R != 0xff || Draw(32, Active).RGBAAt(0, 0).A != 0 {
		t.Fatal("drawing")
	}
}
