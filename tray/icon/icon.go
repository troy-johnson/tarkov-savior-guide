// Package icon draws the tray icon and encodes it as a Windows .ico file.
package icon

import (
	"bytes"
	"encoding/binary"
	"image"
	"image/color"
	"math"
)

// Colors of the icon background.
var (
	Active = color.RGBA{0x2f, 0x7d, 0x5a, 0xff}
	Paused = color.RGBA{0x80, 0x80, 0x80, 0xff}
)

// Draw makes a round icon with an upward arrow (the "exfil" sign) in white.
func Draw(size int, bg color.RGBA) *image.RGBA {
	img := image.NewRGBA(image.Rect(0, 0, size, size))
	c := float64(size) / 2
	r := c - 0.5
	for y := 0; y < size; y++ {
		for x := 0; x < size; x++ {
			fx, fy := float64(x)+0.5, float64(y)+0.5
			d := math.Hypot(fx-c, fy-c)
			a := math.Max(0, math.Min(1, r-d+0.5)) // soft edge
			if a == 0 {
				continue
			}
			px := bg
			// Arrow: a stem and a head, in units of the icon size.
			u, v := (fx-c)/float64(size), (fy-c)/float64(size)
			stem := math.Abs(u) < 0.09 && v > -0.08 && v < 0.30
			head := v >= -0.32 && v <= -0.04 && math.Abs(u) < (v+0.32)*1.05
			if stem || head {
				px = color.RGBA{0xff, 0xff, 0xff, 0xff}
			}
			px.A = uint8(a * 255)
			img.SetRGBA(x, y, px)
		}
	}
	return img
}

// ICO encodes images as one .ico file with 32-bit BMP entries.
func ICO(imgs ...*image.RGBA) []byte {
	var head, body bytes.Buffer
	le := binary.LittleEndian
	binary.Write(&head, le, [3]uint16{0, 1, uint16(len(imgs))})
	offset := 6 + 16*len(imgs)
	for _, img := range imgs {
		w, h := img.Bounds().Dx(), img.Bounds().Dy()
		maskRow := ((w + 31) / 32) * 4
		size := 40 + w*h*4 + maskRow*h
		binary.Write(&head, le, struct {
			W, H, Colors, Reserved uint8
			Planes, BPP            uint16
			Size, Offset           uint32
		}{uint8(w), uint8(h), 0, 0, 1, 32, uint32(size), uint32(offset)})
		offset += size
		binary.Write(&body, le, struct {
			Size                  uint32
			W, H                  int32
			Planes, BPP           uint16
			Compression, ImgSize  uint32
			XPPM, YPPM, Used, Imp int32
		}{40, int32(w), int32(2 * h), 1, 32, 0, uint32(w * h * 4), 0, 0, 0, 0})
		for y := h - 1; y >= 0; y-- { // bottom-up rows, BGRA
			for x := 0; x < w; x++ {
				p := img.RGBAAt(x, y)
				body.Write([]byte{p.B, p.G, p.R, p.A})
			}
		}
		body.Write(make([]byte, maskRow*h)) // the alpha channel does the masking
	}
	return append(head.Bytes(), body.Bytes()...)
}
