// Package icon holds the Exfil logo art (png/) and encodes it as a Windows .ico file for the tray. The green
// logo shows that Exfil is connected and reads the logs; the grey logo shows every other state.
// To change the art, replace the files in this folder and run "go generate" (see gen/main.go).
package icon

//go:generate go run ./gen

import (
	"bytes"
	"embed"
	"encoding/binary"
	"fmt"
	"image"
	"image/draw"
	"image/png"
)

//go:embed png/*.png
var files embed.FS

// Kind is the color of the cloud.
type Kind string

const (
	Green Kind = "green"
	Grey  Kind = "grey"
)

// TraySizes are the sizes in the tray icon. Windows picks the one that fits the screen scale.
var TraySizes = []int{16, 20, 24, 32, 40, 48}

// PNG returns the logo as a PNG file of one of the sizes in png/ (16 to 512 pixels).
func PNG(k Kind, size int) ([]byte, error) {
	return files.ReadFile(fmt.Sprintf("png/exfil-%s-%d.png", k, size))
}

// Image returns the logo as an NRGBA image (straight alpha, as .ico files want).
func Image(k Kind, size int) (*image.NRGBA, error) {
	b, err := PNG(k, size)
	if err != nil {
		return nil, err
	}
	img, err := png.Decode(bytes.NewReader(b))
	if err != nil {
		return nil, err
	}
	out := image.NewNRGBA(img.Bounds())
	draw.Draw(out, out.Bounds(), img, img.Bounds().Min, draw.Src)
	return out, nil
}

// Tray returns the tray icon as an .ico file with all TraySizes.
func Tray(k Kind) ([]byte, error) {
	var imgs []*image.NRGBA
	for _, s := range TraySizes {
		img, err := Image(k, s)
		if err != nil {
			return nil, err
		}
		imgs = append(imgs, img)
	}
	return ICO(imgs...), nil
}

// ICO encodes images as one .ico file with 32-bit BMP entries.
func ICO(imgs ...*image.NRGBA) []byte {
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
				p := img.NRGBAAt(img.Bounds().Min.X+x, img.Bounds().Min.Y+y)
				body.Write([]byte{p.B, p.G, p.R, p.A})
			}
		}
		body.Write(make([]byte, maskRow*h)) // the alpha channel does the masking
	}
	return append(head.Bytes(), body.Bytes()...)
}
