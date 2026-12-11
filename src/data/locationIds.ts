import raw from './location-ids.json';

// Built by scripts/build_map_intel.py from json.tarkov.dev maps: game location ids and normalizedNames (lower case)
// to our map names. The Exfil tray app's "live-raid" record holds the raw id from the game log.
export const LOCATION_IDS = (raw as { ids: Record<string, string> }).ids;
