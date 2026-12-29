// Command gen copies the website's location names into the tray app for embedding.
package main

import (
	"encoding/json"
	"log"
	"os"
)

func main() {
	data, err := os.ReadFile("../../src/data/location-ids.json")
	if err != nil {
		log.Fatal(err)
	}
	var site struct {
		IDs map[string]string `json:"ids"`
	}
	if err := json.Unmarshal(data, &site); err != nil {
		log.Fatal(err)
	}
	out, err := json.MarshalIndent(site.IDs, "", "  ")
	if err != nil {
		log.Fatal(err)
	}
	if err := os.WriteFile("location-ids.json", append(out, '\n'), 0o644); err != nil {
		log.Fatal(err)
	}
}
