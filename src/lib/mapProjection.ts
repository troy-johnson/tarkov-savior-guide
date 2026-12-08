// Game coordinates -> position on a tarkov.dev map image.
// Same math as tarkov.dev's Leaflet CRS (src/pages/map/index.jsx: getCRS, applyRotation, pos, getBounds).
export type MapInfo = {
  key: string;
  transform: [number, number, number, number];
  rotation: number;
  bounds: [[number, number], [number, number]]; // [[x, z], [x, z]] in game coordinates
  svg?: string | null;
  tiles?: string | null;
  minZoom?: number | null;
  maxZoom?: number | null;
};

// Projected pixel position at zoom 0.
export function projectPoint(map: MapInfo, x: number, z: number) {
  const r = (map.rotation * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  const rx = x * cos - z * sin;
  const rz = x * sin + z * cos;
  const [a, b, c, d] = map.transform;
  return { px: a * rx + b, py: -c * rz + d };
}

// Bounding box of the map image in zoom-0 pixels.
export function imageBox(map: MapInfo) {
  const [[x1, z1], [x2, z2]] = map.bounds;
  const corners = [projectPoint(map, x1, z1), projectPoint(map, x2, z2), projectPoint(map, x1, z2), projectPoint(map, x2, z1)];
  const xs = corners.map((p) => p.px);
  const ys = corners.map((p) => p.py);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

// Position as a fraction (0..1) of the map image width and height.
export function toImageFraction(map: MapInfo, x: number, z: number) {
  const box = imageBox(map);
  const p = projectPoint(map, x, z);
  return { fx: (p.px - box.minX) / (box.maxX - box.minX), fy: (p.py - box.minY) / (box.maxY - box.minY) };
}

// Tiles that cover the image box at `zoom`, for maps that have tiles instead of an SVG.
export function tileGrid(map: MapInfo, zoom: number) {
  const box = imageBox(map);
  const scale = 2 ** zoom;
  const tx0 = Math.floor((box.minX * scale) / 256);
  const tx1 = Math.floor((box.maxX * scale) / 256);
  const ty0 = Math.floor((box.minY * scale) / 256);
  const ty1 = Math.floor((box.maxY * scale) / 256);
  const width = (box.maxX - box.minX) * scale;
  const height = (box.maxY - box.minY) * scale;
  const tiles: Array<{ url: string; left: number; top: number; size: number }> = [];
  for (let tx = tx0; tx <= tx1; tx += 1) {
    for (let ty = ty0; ty <= ty1; ty += 1) {
      tiles.push({
        url: (map.tiles ?? '').replace('{z}', String(zoom)).replace('{x}', String(tx)).replace('{y}', String(ty)),
        // Percent of the image box.
        left: ((tx * 256 - box.minX * scale) / width) * 100,
        top: ((ty * 256 - box.minY * scale) / height) * 100,
        size: (256 / width) * 100,
      });
    }
  }
  return { tiles, aspect: width / height, tileHeightPct: (256 / height) * 100 };
}
