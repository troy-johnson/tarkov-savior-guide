//go:build windows

package com

import (
	"fmt"
	"runtime"
	"syscall"
	"unsafe"

	"golang.org/x/sys/windows"
)

var (
	ole32             = windows.NewLazySystemDLL("ole32.dll")
	pCoCreateInstance = ole32.NewProc("CoCreateInstance")
)

const (
	clsctxInprocServer = 0x1
	mQueryInterface    = 0
	mRelease           = 2
)

// Object is the memory layout of a COM object: a pointer to its method table.
type Object struct {
	vtbl *[64]uintptr
}

// Call calls method number n of the object's method table (0 to 2 are the IUnknown methods).
func (o *Object) Call(n int, args ...uintptr) uintptr {
	r, _, _ := syscall.SyscallN(o.vtbl[n], append([]uintptr{uintptr(unsafe.Pointer(o))}, args...)...)
	return r
}

// Release calls IUnknown::Release.
func (o *Object) Release() { o.Call(mRelease) }

// Query calls IUnknown::QueryInterface.
func (o *Object) Query(iid *windows.GUID) (*Object, error) {
	var out *Object
	if hr := o.Call(mQueryInterface, uintptr(unsafe.Pointer(iid)), uintptr(unsafe.Pointer(&out))); Failed(hr) || out == nil {
		return nil, Error(hr)
	}
	return out, nil
}

// Create calls CoCreateInstance for an in-process object.
func Create(clsid, iid *windows.GUID) (*Object, error) {
	var out *Object
	hr, _, _ := pCoCreateInstance.Call(uintptr(unsafe.Pointer(clsid)), 0, clsctxInprocServer, uintptr(unsafe.Pointer(iid)), uintptr(unsafe.Pointer(&out)))
	if Failed(hr) || out == nil {
		return nil, Error(hr)
	}
	return out, nil
}

// Failed is true for an error HRESULT.
func Failed(hr uintptr) bool { return int32(hr) < 0 }

// Error makes an error from an HRESULT.
func Error(hr uintptr) error { return fmt.Errorf("error 0x%08X", uint32(hr)) }

// OnThread runs fn on its own OS thread with COM started (single-threaded apartment), and waits for it.
func OnThread(fn func() error) error {
	done := make(chan error, 1)
	go func() {
		runtime.LockOSThread()
		defer runtime.UnlockOSThread()
		if err := windows.CoInitializeEx(0, windows.COINIT_APARTMENTTHREADED); err != nil {
			done <- err
			return
		}
		defer windows.CoUninitialize()
		done <- fn()
	}()
	return <-done
}

// String converts a Go string for a COM call. It returns nil for a string with a NUL byte.
func String(s string) *uint16 {
	p, err := windows.UTF16PtrFromString(s)
	if err != nil {
		return nil
	}
	return p
}
