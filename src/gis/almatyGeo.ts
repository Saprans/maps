import type { DistrictId, DistrictInfo, MapRoad, MapWater } from './types';

export const ALMATY_DEFAULT_VIEWPORT = {
  centerLat: 43.258,
  centerLng: 76.915,
  zoom: 11.45,
};

/**
 * Unified outer boundary of Almaty city (WGS84 [lat, lng] clockwise)
 * capturing Almaty's characteristic urban contour across all 8 districts:
 * Nauryzbay (SW), Alatau (NW), Zhetysu (N), Turksib/Airport (NE),
 * Medeu/Duman/foothills (E/SE), Bostandyk/foothills (S).
 */
export const ALMATY_CITY_BOUNDARY: [number, number][] = [
  // Southwest (Nauryzbay foothills)
  [43.162, 76.798],
  [43.175, 76.774],
  [43.196, 76.758],
  [43.220, 76.756],
  [43.242, 76.768],
  // West / Northwest (Alatau: Algabas, Madeniet, Sayaly, Ojet, Boraldai border)
  [43.262, 76.765],
  [43.282, 76.766],
  [43.298, 76.784],
  [43.314, 76.805],
  [43.332, 76.826],
  [43.344, 76.854],
  // North (Zhetysu: Kemel, Pervomayka)
  [43.356, 76.884],
  [43.364, 76.912],
  // Northeast (Turksib: Pervomayskie prudy, Almaty-1, Zhas Kanat, Airport, Zhuldyz)
  [43.380, 76.935],
  [43.384, 76.972],
  [43.376, 77.018],
  [43.366, 77.058],
  [43.344, 77.066],
  [43.324, 77.048],
  [43.306, 77.022],
  // East (Medeu: Kuldzhinka, Duman, Kensay, Alatau IYaF)
  [43.288, 77.032],
  [43.272, 77.058],
  [43.248, 77.068],
  [43.224, 77.062],
  [43.204, 77.050],
  // Southeast (Medeu valley / Gorny Gigant / Kamenskoe plato)
  [43.174, 77.064],
  [43.158, 77.048],
  [43.178, 77.012],
  [43.194, 76.982],
  [43.186, 76.956],
  // South (Bostandyk: Remizovka, Baganashyl, Nur-Alatau, Kazakhfilm, First President)
  [43.164, 76.932],
  [43.158, 76.900],
  [43.166, 76.866],
  [43.160, 76.832],
];

export const ALMATY_DISTRICTS: DistrictInfo[] = [
  {
    id: 'almaly',
    nameRu: 'Алмалинский район',
    nameKz: 'Алмалы ауданы',
    shortRu: 'Алмалинский',
    center: { lat: 43.254, lng: 76.915 },
    polygon: [
      [43.240, 76.876],
      [43.266, 76.876],
      [43.269, 76.948],
      [43.240, 76.948],
    ],
  },
  {
    id: 'medeu',
    nameRu: 'Медеуский район',
    nameKz: 'Медеу ауданы',
    shortRu: 'Медеуский',
    center: { lat: 43.240, lng: 76.988 },
    polygon: [
      [43.186, 76.948],
      [43.284, 76.948],
      [43.288, 77.032],
      [43.272, 77.058],
      [43.248, 77.068],
      [43.224, 77.062],
      [43.204, 77.050],
      [43.174, 77.064],
      [43.158, 77.048],
      [43.178, 77.012],
      [43.194, 76.982],
      [43.186, 76.956],
    ],
  },
  {
    id: 'bostandyk',
    nameRu: 'Бостандыкский район',
    nameKz: 'Бостандық ауданы',
    shortRu: 'Бостандыкский',
    center: { lat: 43.205, lng: 76.904 },
    polygon: [
      [43.166, 76.866],
      [43.210, 76.854],
      [43.216, 76.876],
      [43.240, 76.876],
      [43.240, 76.948],
      [43.186, 76.948],
      [43.164, 76.932],
      [43.158, 76.900],
    ],
  },
  {
    id: 'auezov',
    nameRu: 'Ауэзовский район',
    nameKz: 'Әуезов ауданы',
    shortRu: 'Ауэзовский',
    center: { lat: 43.229, lng: 76.847 },
    polygon: [
      [43.210, 76.814],
      [43.248, 76.814],
      [43.258, 76.876],
      [43.216, 76.876],
      [43.210, 76.854],
    ],
  },
  {
    id: 'nauryzbay',
    nameRu: 'Наурызбайский район',
    nameKz: 'Наурызбай ауданы',
    shortRu: 'Наурызбайский',
    center: { lat: 43.199, lng: 76.805 },
    polygon: [
      [43.162, 76.798],
      [43.175, 76.774],
      [43.196, 76.758],
      [43.220, 76.756],
      [43.242, 76.768],
      [43.248, 76.814],
      [43.210, 76.814],
      [43.210, 76.854],
      [43.166, 76.866],
      [43.160, 76.832],
    ],
  },
  {
    id: 'alatau',
    nameRu: 'Алатауский район',
    nameKz: 'Алатау ауданы',
    shortRu: 'Алатауский',
    center: { lat: 43.289, lng: 76.832 },
    polygon: [
      [43.242, 76.768],
      [43.262, 76.765],
      [43.282, 76.766],
      [43.298, 76.784],
      [43.314, 76.805],
      [43.332, 76.826],
      [43.344, 76.854],
      [43.348, 76.884],
      [43.266, 76.876],
      [43.258, 76.876],
      [43.248, 76.814],
    ],
  },
  {
    id: 'zhetysu',
    nameRu: 'Жетысуский район',
    nameKz: 'Жетісу ауданы',
    shortRu: 'Жетысуский',
    center: { lat: 43.307, lng: 76.915 },
    polygon: [
      [43.266, 76.876],
      [43.348, 76.884],
      [43.356, 76.884],
      [43.364, 76.912],
      [43.366, 76.942],
      [43.284, 76.948],
      [43.269, 76.948],
    ],
  },
  {
    id: 'turksib',
    nameRu: 'Турксибский район',
    nameKz: 'Түрксіб ауданы',
    shortRu: 'Турксибский',
    center: { lat: 43.342, lng: 76.982 },
    polygon: [
      [43.284, 76.948],
      [43.366, 76.942],
      [43.380, 76.935],
      [43.384, 76.972],
      [43.376, 77.018],
      [43.366, 77.058],
      [43.344, 77.066],
      [43.324, 77.048],
      [43.306, 77.022],
      [43.288, 77.032],
    ],
  },
];

export const DISTRICT_BY_ID: Record<DistrictId, DistrictInfo> = ALMATY_DISTRICTS.reduce(
  (acc, d) => {
    acc[d.id] = d;
    return acc;
  },
  {} as Record<DistrictId, DistrictInfo>
);

/** Major Almaty arterial avenues and highways for vector GIS basemap & overlay clarity */
export const ALMATY_MAJOR_ROADS: MapRoad[] = [
  {
    name: 'пр. Аль-Фараби',
    kind: 'highway',
    points: [
      [43.197, 76.866],
      [43.208, 76.890],
      [43.218, 76.925],
      [43.226, 76.956],
      [43.237, 76.975],
    ],
  },
  {
    name: 'ВОАД',
    kind: 'highway',
    points: [
      [43.237, 76.975],
      [43.255, 76.982],
      [43.274, 76.986],
      [43.296, 76.996],
    ],
  },
  {
    name: 'пр. Абая',
    kind: 'arterial',
    points: [
      [43.232, 76.814],
      [43.237, 76.854],
      [43.240, 76.896],
      [43.241, 76.935],
      [43.242, 76.960],
    ],
  },
  {
    name: 'ул. Толе би',
    kind: 'arterial',
    points: [
      [43.243, 76.820],
      [43.248, 76.865],
      [43.253, 76.908],
      [43.255, 76.950],
      [43.257, 76.976],
    ],
  },
  {
    name: 'пр. Райымбека',
    kind: 'highway',
    points: [
      [43.243, 76.768],
      [43.250, 76.822],
      [43.260, 76.875],
      [43.267, 76.925],
      [43.270, 76.964],
      [43.278, 77.015],
    ],
  },
  {
    name: 'пр. Рыскулова',
    kind: 'highway',
    points: [
      [43.262, 76.804],
      [43.274, 76.855],
      [43.284, 76.906],
      [43.290, 76.954],
      [43.298, 77.012],
      [43.314, 77.048],
    ],
  },
  {
    name: 'ул. Саина',
    kind: 'highway',
    points: [
      [43.197, 76.866],
      [43.224, 76.860],
      [43.255, 76.852],
      [43.285, 76.846],
      [43.318, 76.842],
    ],
  },
  {
    name: 'ул. Момышулы',
    kind: 'arterial',
    points: [
      [43.214, 76.840],
      [43.245, 76.835],
      [43.275, 76.824],
      [43.306, 76.828],
    ],
  },
  {
    name: 'пр. Сейфуллина',
    kind: 'arterial',
    points: [
      [43.216, 76.935],
      [43.255, 76.935],
      [43.296, 76.938],
      [43.341, 76.949],
    ],
  },
  {
    name: 'пр. Назарбаева',
    kind: 'arterial',
    points: [
      [43.218, 76.948],
      [43.252, 76.948],
      [43.276, 76.949],
    ],
  },
  {
    name: 'пр. Суюнбая',
    kind: 'arterial',
    points: [
      [43.272, 76.949],
      [43.310, 76.956],
      [43.346, 76.970],
      [43.372, 76.988],
    ],
  },
  {
    name: 'пр. Достык',
    kind: 'arterial',
    points: [
      [43.168, 77.056],
      [43.212, 76.974],
      [43.242, 76.959],
      [43.265, 76.958],
    ],
  },
  {
    name: 'ул. Розыбакиева',
    kind: 'secondary',
    points: [
      [43.192, 76.893],
      [43.226, 76.892],
      [43.260, 76.890],
    ],
  },
  {
    name: 'ул. Жандосова',
    kind: 'secondary',
    points: [
      [43.214, 76.805],
      [43.219, 76.854],
      [43.227, 76.892],
      [43.231, 76.915],
    ],
  },
  {
    name: 'ул. Тимирязева',
    kind: 'secondary',
    points: [
      [43.225, 76.892],
      [43.227, 76.922],
      [43.229, 76.950],
    ],
  },
  {
    name: 'ул. Северное кольцо',
    kind: 'arterial',
    points: [
      [43.278, 76.888],
      [43.312, 76.895],
      [43.350, 76.896],
    ],
  },
  {
    name: 'ул. Майлина',
    kind: 'arterial',
    points: [
      [43.302, 76.984],
      [43.334, 77.002],
      [43.356, 77.018],
    ],
  },
];

export const ALMATY_WATERWAYS: MapWater[] = [
  {
    name: 'р. Большая Алматинка',
    kind: 'river',
    points: [
      [43.155, 76.895],
      [43.192, 76.880],
      [43.222, 76.868],
      [43.241, 76.864],
      [43.275, 76.872],
      [43.320, 76.884],
      [43.368, 76.892],
    ],
  },
  {
    name: 'р. Есентай (Весновка)',
    kind: 'river',
    points: [
      [43.164, 76.938],
      [43.204, 76.932],
      [43.232, 76.924],
      [43.268, 76.920],
      [43.315, 76.918],
      [43.362, 76.920],
    ],
  },
  {
    name: 'р. Малая Алматинка',
    kind: 'river',
    points: [
      [43.165, 77.056],
      [43.208, 76.986],
      [43.236, 76.963],
      [43.262, 76.965],
      [43.305, 76.960],
      [43.355, 76.968],
      [43.384, 76.978],
    ],
  },
  {
    name: 'оз. Сайран',
    kind: 'lake',
    points: [
      [43.237, 76.861],
      [43.246, 76.862],
      [43.246, 76.867],
      [43.237, 76.866],
    ],
  },
];

/**
 * Iconic anchor green spaces shown with clean non-overlapping labels
 * on city-wide maps so viewers orient instantly without visual clutter.
 */
export const ANCHOR_PARK_IDS = new Set<string>([
  'bos-first-president',
  'bos-botanical',
  'med-gorky',
  'med-28-panfilov',
  'tur-baum',
  'tur-zheltoksan',
  'aue-family',
  'aue-sairan',
  'alm-gandhi',
  'zhe-gulder',
  'ala-alatau-park',
  'nau-shugyla',
  'med-kok-tobe',
]);

export interface OrientationLabel {
  labelRu: string;
  labelKz: string;
  lat: number;
  lng: number;
  kind: 'road' | 'landmark' | 'nature';
}

/** Sparse, high-value Almaty orientation markers to help readers locate streets & zones immediately */
export const ALMATY_ORIENTATION_LABELS: OrientationLabel[] = [
  { labelRu: 'пр. Аль-Фараби', labelKz: 'Әл-Фараби д-лы', lat: 43.214, lng: 76.915, kind: 'road' },
  { labelRu: 'пр. Абая', labelKz: 'Абай д-лы', lat: 43.240, lng: 76.885, kind: 'road' },
  { labelRu: 'пр. Райымбека', labelKz: 'Райымбек д-лы', lat: 43.264, lng: 76.895, kind: 'road' },
  { labelRu: 'пр. Рыскулова', labelKz: 'Рысқұлов д-лы', lat: 43.285, lng: 76.890, kind: 'road' },
  { labelRu: 'ул. Саина', labelKz: 'Саин көш.', lat: 43.268, lng: 76.850, kind: 'road' },
  { labelRu: 'ВОАД', labelKz: 'Шығыс айналма', lat: 43.268, lng: 76.986, kind: 'road' },
  { labelRu: 'Аэропорт', labelKz: 'Әуежай', lat: 43.352, lng: 77.040, kind: 'landmark' },
  { labelRu: 'Заилийский Алатау', labelKz: 'Іле Алатауы', lat: 43.145, lng: 76.935, kind: 'nature' },
];

