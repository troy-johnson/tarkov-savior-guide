package logparse

import (
	"regexp"
	"strings"
)

// Scene bundle -> game location id (nameId), from json.tarkov.dev/regular/maps (scenePath, nameId) on 2026-12-10.
var sceneToLocation = map[string]string{
	"maps/factory_day_preset.bundle":     "factory4_day",
	"maps/customs_preset.bundle":         "bigmap",
	"maps/woods_preset.bundle":           "Woods",
	"maps/lighthouse_preset.bundle":      "Lighthouse",
	"maps/shoreline_preset.bundle":       "Shoreline",
	"maps/rezerv_base_preset.bundle":     "RezervBase",
	"maps/shopping_mall.bundle":          "Interchange",
	"maps/city_preset.bundle":            "TarkovStreets",
	"maps/factory_night_preset.bundle":   "factory4_night",
	"maps/laboratory_preset.bundle":      "laboratory",
	"maps/sandbox_preset.bundle":         "Sandbox",
	"maps/sandbox_high_preset.bundle":    "Sandbox_high",
	"maps/terminal_preset.bundle":        "Terminal",
	"maps/labyrinth_preset.bundle":       "Labyrinth",
	"maps/sandbox_start_preset.bundle":   "Sandbox_start",
	"maps/icebreaker.bundle":             "Icebreaker",
	"maps/laboratory_dark_preset.bundle": "laboratory_dark",
}

var knownLocations = func() map[string]string {
	m := map[string]string{}
	for _, id := range sceneToLocation {
		m[strings.ToLower(id)] = id
	}
	return m
}()

var safeMapRe = regexp.MustCompile(`^[A-Za-z0-9_-]{1,40}$`)

// NormalizeMap returns the game location id for a location id in any letter case ("interchange" ->
// "Interchange"). An unknown id that looks safe is kept as it is; anything else gives "".
func NormalizeMap(raw string) string {
	raw = strings.TrimSpace(raw)
	if id, ok := knownLocations[strings.ToLower(raw)]; ok {
		return id
	}
	if safeMapRe.MatchString(raw) {
		return raw
	}
	return ""
}

// MapFromScene returns the location id for a scene bundle path, or "" when the bundle is unknown.
func MapFromScene(scene string) string {
	return sceneToLocation[strings.ToLower(scene)]
}
