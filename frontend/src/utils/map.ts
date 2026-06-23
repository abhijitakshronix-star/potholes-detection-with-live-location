export const mapTileUrl =
  import.meta.env.VITE_MAP_TILE_URL ??
  "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";

export const mapTileAttribution =
  import.meta.env.VITE_MAP_ATTRIBUTION ??
  "&copy; OpenStreetMap contributors &copy; CARTO";
