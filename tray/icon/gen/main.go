// Command gen makes every icon file from the logo art in tray/icon. Run it from tray/icon with
// "go generate" (or "go run ./gen -from <folder>" to copy new art in first).
//
// Input, in tray/icon:
//
//	exfil-green.svg, exfil-grey.svg
//	png/exfil-<green|grey>-<size>.png for the sizes in wantSizes, square, with transparency
//
// Output:
//
//	../cmd/exfil-tray/rsrc_windows_amd64.syso  application icon, manifest and version info of the exe
//	../../public/favicon.svg                    site favicon and header logo (green)
//	../../public/favicon.png                    32 px favicon (green)
//	../../public/apple-touch-icon.png           180 px home-screen icon (green, on the dark tile colour)
//	../../public/icon-192.png, icon-512.png     web app manifest icons (green)
//
// The tray icon needs no output file: the app embeds png/ and builds its .ico at start.
package main

import (
	"bytes"
	"flag"
	"fmt"
	"image"
	"image/color"
	"image/draw"
	"image/png"
	"log"
	"os"
	"path/filepath"

	"github.com/tc-hib/winres"
	"github.com/tc-hib/winres/version"
	xdraw "golang.org/x/image/draw"
)

var wantSizes = []int{16, 20, 24, 32, 40, 48, 64, 128, 256, 512}

// exeSizes are the sizes in the exe's application icon.
var exeSizes = []int{16, 20, 24, 32, 40, 48, 64, 128, 256}

// tile is the colour behind the apple-touch icon, because iOS shows transparent pixels as black.
var tile = color.NRGBA{0x1c, 0x1f, 0x1c, 0xff}

func main() {
	from := flag.String("from", "", "folder with new art (same file names) to copy into tray/icon first")
	flag.Parse()
	log.SetFlags(0)
	if *from != "" {
		must(copyArt(*from))
	}
	for _, k := range []string{"green", "grey"} {
		if _, err := os.Stat("exfil-" + k + ".svg"); err != nil {
			log.Fatalf("missing exfil-%s.svg: %v", k, err)
		}
		for _, s := range wantSizes {
			if _, err := load(k, s); err != nil {
				log.Fatal(err)
			}
		}
	}
	must(writeSyso("../cmd/exfil-tray/rsrc_windows_amd64.syso"))
	svg, err := os.ReadFile("exfil-green.svg")
	must(err)
	must(os.WriteFile("../../public/favicon.svg", svg, 0o644))
	fav, err := os.ReadFile("png/exfil-green-32.png")
	must(err)
	must(os.WriteFile("../../public/favicon.png", fav, 0o644))
	must(writeTouchIcon("../../public/apple-touch-icon.png"))
	must(writeResized("../../public/icon-192.png", 192))
	big, err := os.ReadFile("png/exfil-green-512.png")
	must(err)
	must(os.WriteFile("../../public/icon-512.png", big, 0o644))
	fmt.Println("icons written")
}

func must(err error) {
	if err != nil {
		log.Fatal(err)
	}
}

func copyArt(dir string) error {
	names := []string{"exfil-green.svg", "exfil-grey.svg"}
	for _, k := range []string{"green", "grey"} {
		for _, s := range wantSizes {
			names = append(names, fmt.Sprintf("png/exfil-%s-%d.png", k, s))
		}
	}
	for _, n := range names {
		b, err := os.ReadFile(filepath.Join(dir, n))
		if err != nil {
			return err
		}
		if err := os.WriteFile(n, b, 0o644); err != nil {
			return err
		}
	}
	return nil
}

func load(kind string, size int) (image.Image, error) {
	name := fmt.Sprintf("png/exfil-%s-%d.png", kind, size)
	b, err := os.ReadFile(name)
	if err != nil {
		return nil, err
	}
	img, err := png.Decode(bytes.NewReader(b))
	if err != nil {
		return nil, fmt.Errorf("%s: %w", name, err)
	}
	if r := img.Bounds(); r.Dx() != size || r.Dy() != size {
		return nil, fmt.Errorf("%s is %dx%d, want %dx%d", name, r.Dx(), r.Dy(), size, size)
	}
	return img, nil
}

func writeSyso(path string) error {
	var imgs []image.Image
	for _, s := range exeSizes {
		img, err := load("green", s)
		if err != nil {
			return err
		}
		imgs = append(imgs, img)
	}
	ico, err := winres.NewIconFromImages(imgs)
	if err != nil {
		return err
	}
	rs := &winres.ResourceSet{}
	if err := rs.SetIcon(winres.Name("APP"), ico); err != nil {
		return err
	}
	// A normal user app: no admin rights. Sharp text on high-DPI screens.
	rs.SetManifest(winres.AppManifest{
		Identity:            winres.AssemblyIdentity{Name: "Exfil", Version: [4]uint16{1, 0, 0, 0}},
		Description:         "Exfil",
		Compatibility:       winres.Win10AndAbove,
		ExecutionLevel:      winres.AsInvoker,
		DPIAwareness:        winres.DPIPerMonitorV2,
		UseCommonControlsV6: true,
	})
	var vi version.Info
	vi.SetFileVersion("1.0.0.0")
	vi.SetProductVersion("1.0.0.0")
	for k, v := range map[string]string{
		version.ProductName:      "Exfil",
		version.FileDescription:  "Exfil tray app",
		version.OriginalFilename: "exfil-tray.exe",
		version.InternalName:     "exfil-tray",
		version.Comments:         "Not affiliated with or approved by Battlestate Games.",
	} {
		if err := vi.Set(0x0409, k, v); err != nil {
			return err
		}
	}
	rs.SetVersionInfo(vi)
	f, err := os.Create(path)
	if err != nil {
		return err
	}
	if err := rs.WriteObject(f, winres.ArchAMD64); err != nil {
		f.Close()
		return err
	}
	return f.Close()
}

func writeTouchIcon(path string) error {
	src, err := load("green", 512)
	if err != nil {
		return err
	}
	dst := image.NewNRGBA(image.Rect(0, 0, 180, 180))
	draw.Draw(dst, dst.Bounds(), &image.Uniform{tile}, image.Point{}, draw.Src)
	xdraw.CatmullRom.Scale(dst, dst.Bounds(), src, src.Bounds(), xdraw.Over, nil)
	var buf bytes.Buffer
	if err := png.Encode(&buf, dst); err != nil {
		return err
	}
	return os.WriteFile(path, buf.Bytes(), 0o644)
}

func writeResized(path string, size int) error {
	src, err := load("green", 512)
	if err != nil {
		return err
	}
	dst := image.NewNRGBA(image.Rect(0, 0, size, size))
	xdraw.CatmullRom.Scale(dst, dst.Bounds(), src, src.Bounds(), xdraw.Src, nil)
	var buf bytes.Buffer
	if err := png.Encode(&buf, dst); err != nil {
		return err
	}
	return os.WriteFile(path, buf.Bytes(), 0o644)
}
