export type DistrictId =
  | 'almaly'
  | 'medeu'
  | 'bostandyk'
  | 'auezov'
  | 'turksib'
  | 'zhetysu'
  | 'alatau'
  | 'nauryzbay';

export type ParkCategory = 'park' | 'square' | 'boulevard' | 'grove' | 'garden';

export type MapMode = 'raw' | 'accessibility' | 'both';

export type SingleMapVariant = 'raw' | 'accessibility';

export type HeatmapStyle = 'discrete' | 'gradient';

export type BasemapStyle = 'satellite' | 'light' | 'vector';

export type MapLanguage = 'ru' | 'kz';

export type ExportResolution = 'hd' | 'uhd';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface ParkItem {
  id: string;
  nameRu: string;
  nameKz: string;
  district: DistrictId;
  category: ParkCategory;
  lat: number;
  lng: number;
  /** Approximate effective park radius in meters so distance starts from park edge */
  radiusMeters: number;
  isCustom?: boolean;
}

export interface DistrictInfo {
  id: DistrictId;
  nameRu: string;
  nameKz: string;
  shortRu: string;
  center: LatLng;
  /** Simplified accurate WGS84 polygon vertices [lat, lng] */
  polygon: [number, number][];
}

export interface MapRoad {
  name: string;
  kind: 'arterial' | 'highway' | 'secondary';
  points: [number, number][];
}

export interface MapWater {
  name: string;
  kind: 'river' | 'lake';
  points: [number, number][];
}

export interface ViewportState {
  centerLat: number;
  centerLng: number;
  zoom: number;
}

export interface MapRenderConfig {
  variant: SingleMapVariant;
  basemap: BasemapStyle;
  heatmapStyle: HeatmapStyle;
  language: MapLanguage;
  nearMeters: number;
  midMeters: number;
  farRedMeters: number;
  showDistrictBorders: boolean;
  showDistrictLabels: boolean;
  showParkMarkers: boolean;
  showParkLabels: boolean;
  showRadiusRings: boolean;
  showLegend: boolean;
  selectedDistrict: DistrictId | 'all';
  selectedParkId: string | null;
  hoveredParkId: string | null;
  opacity: number;
}

export interface DistrictCoverageStats {
  districtId: DistrictId;
  parkCount: number;
  nearPct: number; // <= nearMeters (0-500m)
  midPct: number; // nearMeters..midMeters (500-700m)
  farPct: number; // > midMeters (>700m red)
  avgDistMeters: number;
}

export interface CityCoverageStats {
  totalParks: number;
  nearPct: number;
  midPct: number;
  farPct: number;
  avgDistMeters: number;
  byDistrict: Record<DistrictId, DistrictCoverageStats>;
}
