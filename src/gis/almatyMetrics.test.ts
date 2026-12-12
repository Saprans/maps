import test from 'node:test';
import assert from 'node:assert/strict';
import { ALMATY_CITY_BOUNDARY, ALMATY_DISTRICTS } from './almatyGeo';
import { INITIAL_ALMATY_PARKS } from './almatyParks';
import {
  accessibilityColorRGBA,
  canvasToLatLng,
  classifyAccessibilityZone,
  computeAlmatyCoverageStats,
  detectDistrictForPoint,
  distanceMeters,
  fitPolygonToViewport,
  isPointInPolygon,
  latLngToCanvas,
  nearestParkDistance,
} from './almatyMetrics';

test('Web Mercator canvas projection round-trips accurately for Almaty center', () => {
  const viewport = { centerLat: 43.25, centerLng: 76.92, zoom: 12 };
  const px = latLngToCanvas(43.2435, 76.8992, viewport, 1200, 800);
  const back = canvasToLatLng(px.x, px.y, viewport, 1200, 800);
  assert.ok(Math.abs(back.lat - 43.2435) < 1e-6);
  assert.ok(Math.abs(back.lng - 76.8992) < 1e-6);
});

test('metric distance in Almaty matches known ~1 km north-south span', () => {
  // 0.009 degrees latitude is ~1000 meters
  const d = distanceMeters(43.24, 76.9, 43.249, 76.9);
  assert.ok(d > 980 && d < 1020, `Expected ~1000m, got ${d}`);
});

test('nearestParkDistance returns 0 inside Mahatma Gandhi Park and increases outside', () => {
  const inside = nearestParkDistance(43.2435, 76.8992, INITIAL_ALMATY_PARKS);
  assert.equal(inside.distanceMeters, 0);
  assert.equal(inside.nearestPark?.id, 'alm-gandhi');

  // ~600m away from park center (minus 120m park radius -> ~480m)
  const nearby = nearestParkDistance(43.2435 + 0.0054, 76.8992, INITIAL_ALMATY_PARKS);
  assert.ok(nearby.distanceMeters > 0 && nearby.distanceMeters < 600);
});

test('all 8 Almaty districts exist and have parks assigned', () => {
  assert.equal(ALMATY_DISTRICTS.length, 8);
  const stats = computeAlmatyCoverageStats(INITIAL_ALMATY_PARKS, 500, 700, 40);
  assert.equal(stats.totalParks, INITIAL_ALMATY_PARKS.length);
  for (const d of ALMATY_DISTRICTS) {
    const ds = stats.byDistrict[d.id];
    assert.ok(ds.parkCount >= 8, `District ${d.id} has too few parks: ${ds.parkCount}`);
    assert.equal(ds.nearPct + ds.midPct + ds.farPct, 100);
  }
  assert.equal(stats.nearPct + stats.midPct + stats.farPct, 100);
  // Central Almaly should have higher <=500m coverage than peripheral Alatau
  assert.ok(
    stats.byDistrict.almaly.nearPct > stats.byDistrict.alatau.nearPct,
    'Almaly should have higher green accessibility than Alatau'
  );
});

test('point-in-polygon and district detection locate iconic Almaty landmarks', () => {
  // Park of 28 Panfilov Guardsmen -> Medeu
  assert.equal(isPointInPolygon(43.2586, 76.9548, ALMATY_CITY_BOUNDARY), true);
  assert.equal(detectDistrictForPoint(43.2586, 76.9548), 'medeu');

  // Mahatma Gandhi Park -> Almaly
  assert.equal(detectDistrictForPoint(43.2435, 76.8992), 'almaly');

  // First President Park -> Bostandyk
  assert.equal(detectDistrictForPoint(43.1932, 76.8855), 'bostandyk');

  // Point far outside Almaty (e.g. Astana) -> false
  assert.equal(isPointInPolygon(51.1694, 71.4491, ALMATY_CITY_BOUNDARY), false);
});

test('accessibility classification and colors transition from green to red with distance', () => {
  assert.equal(classifyAccessibilityZone(300, 500, 700), 'near');
  assert.equal(classifyAccessibilityZone(600, 500, 700), 'mid');
  assert.equal(classifyAccessibilityZone(1200, 500, 700), 'far');

  const nearDiscrete = accessibilityColorRGBA(200, 500, 700, 1500, 'discrete');
  const farDiscrete = accessibilityColorRGBA(1200, 500, 700, 1500, 'discrete');
  // Near is green-dominant, far is red-dominant
  assert.ok(nearDiscrete[1] > nearDiscrete[0]);
  assert.ok(farDiscrete[0] > farDiscrete[1]);

  const gradMid = accessibilityColorRGBA(800, 500, 700, 1600, 'gradient');
  const gradVeryFar = accessibilityColorRGBA(2000, 500, 700, 1600, 'gradient');
  assert.ok(gradVeryFar[0] > gradVeryFar[1]);
  assert.ok(gradMid[1] > gradVeryFar[1], 'Further points should become deeper red');
});

test('fitPolygonToViewport produces valid zoom inside Almaty bounds', () => {
  const vp = fitPolygonToViewport(ALMATY_CITY_BOUNDARY, 2400, 1600);
  assert.ok(vp.centerLat > 43.2 && vp.centerLat < 43.32);
  assert.ok(vp.centerLng > 76.85 && vp.centerLng < 76.98);
  assert.ok(vp.zoom >= 11 && vp.zoom <= 14);
});
