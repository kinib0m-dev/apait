/*******************************************************************************
 * APAIT · Proyecto GEE · Grupo F
 * 04 · CAMBIO DE LA LÁMINA DE AGUA ENTRE LAS FECHAS EXTREMAS
 *
 * Embalse de La Viñuela (Málaga). Basado en S3_1 y S3_4.
 * Genera: superficie en el máximo y en el mínimo, aumento neto,
 *         ganancia en píxeles observables ambos días y mapa con leyenda.
 ******************************************************************************/

// ===== 0. ZONA DE ESTUDIO Y PARÁMETROS ======================================
var aoi = ee.Geometry.Rectangle([-4.20, 36.84, -4.12, 36.92]);
var FECHA_MAX = '2026-06-06';     // fecha de máximo (3_serie_agua.js)
var FECHA_MIN = '2024-01-08';     // fecha de mínimo (3_serie_agua.js)
var UMBRAL_MNDWI = 0;                // umbral elegido en 2_otsu.js
var ESCALA = 20;
var UMBRAL_CS = 0.60;

Map.centerObject(aoi, 13);
Map.setOptions('SATELLITE');

var S2 = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED');
var CS = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');
var BANDAS = ['B2', 'B3', 'B4', 'B8', 'B11', 'B12'];
var zona = ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('max_extent').clip(aoi).selfMask();

function imagenDia(fecha) {
  var f = ee.Date.parse('YYYY-MM-dd', fecha);
  var s2 = S2.filterBounds(aoi).filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 70))
    .filterDate(f, f.advance(1, 'day')).select(BANDAS).mosaic();
  var cs = CS.filterBounds(aoi).filterDate(f, f.advance(1, 'day')).mosaic();
  return s2.select(BANDAS).divide(10000)
    .updateMask(cs.select('cs_cdf').gte(UMBRAL_CS)).clip(aoi);
}
function agua(fecha) {
  return imagenDia(fecha).normalizedDifference(['B3', 'B11']).gt(UMBRAL_MNDWI)
    .updateMask(zona).rename('agua');
}

// ===== 1. AGUA EN EL MÁXIMO Y EN EL MÍNIMO ==================================
var aguaMax = agua(FECHA_MAX);
var aguaMin = agua(FECHA_MIN);
// Los huecos no equivalen a tierra. La comparación píxel a píxel exige
// observación en las dos fechas. Las dos áreas totales se calculan por separado.
var comun = aguaMin.mask().and(aguaMax.mask()).updateMask(zona);
var ganancia = aguaMax.and(aguaMin.not()).updateMask(comun);
var perdida = aguaMin.and(aguaMax.not()).updateMask(comun);
// 1 = agua en enero (incluida la que después se pierde), 2 = ganancia en junio.
var clases = aguaMin.add(ganancia.multiply(2)).updateMask(comun)
  .selfMask().rename('clase').toByte();

Map.addLayer(imagenDia(FECHA_MIN), {bands: ['B4', 'B3', 'B2'], min: 0, max: 0.3},
  '1a. Sentinel-2 color verdadero ' + FECHA_MIN, false);
Map.addLayer(imagenDia(FECHA_MAX), {bands: ['B4', 'B3', 'B2'], min: 0, max: 0.3},
  '1a. Sentinel-2 color verdadero ' + FECHA_MAX, false);
Map.addLayer(imagenDia(FECHA_MIN).select('B4'), {min: 0, max: 0.3},
  '1a. Fondo gris ' + FECHA_MIN, false);
var PALETA = ['2166ac', 'e08214'];
Map.addLayer(clases, {min: 1, max: 2, palette: PALETA}, '1b. Agua en enero de 2024 y ganancia hasta junio de 2026');

// ===== 2. SUPERFICIES ========================================================
function ha(mascara) {
  return ee.Number(mascara.multiply(ee.Image.pixelArea()).divide(1e4).reduceRegion({
    reducer: ee.Reducer.sum(), geometry: aoi, scale: ESCALA, maxPixels: 1e10
  }).values().get(0));
}
var zonaHa = ha(zona.gt(0));
var haMax = ha(aguaMax);
var haMin = ha(aguaMin);
var resultado = ee.Dictionary({
  ha_zona_jrc: zonaHa,
  ha_agua_minimo: haMin,
  ha_agua_maximo: haMax,
  ha_diferencia_neta: haMax.subtract(haMin),
  pct_minimo_sobre_maximo: haMin.divide(haMax).multiply(100),
  ha_ganancia: ha(ganancia),
  ha_perdida: ha(perdida)
});
resultado.evaluate(function (r, error) {
  if (error) { print('2. Error:', error); return; }
  print('2. Huella histórica JRC: ' + r.ha_zona_jrc.toFixed(1) + ' ha');
  print('2. Agua el ' + FECHA_MIN + ' (mínimo): ' + r.ha_agua_minimo.toFixed(1) + ' ha (' +
    r.pct_minimo_sobre_maximo.toFixed(1) + ' % del máximo)');
  print('2. Agua el ' + FECHA_MAX + ' (máximo): ' + r.ha_agua_maximo.toFixed(1) + ' ha');
  print('2. Diferencia entre superficies totales: ' + r.ha_diferencia_neta.toFixed(1) + ' ha');
  print('2. Sobre píxeles válidos ambas fechas · Ganancia: ' + r.ha_ganancia.toFixed(1) +
    ' ha · Pérdida: ' + r.ha_perdida.toFixed(2) + ' ha');
});

// ===== 3. LEYENDA ============================================================
var leyenda = ui.Panel({style: {position: 'bottom-left', padding: '8px 12px'}});
leyenda.add(ui.Label('La Viñuela · Sentinel-2 L2A (MNDWI)', {fontWeight: 'bold', margin: '0 0 6px 0'}));
[['Agua el ' + FECHA_MIN + ' (mínimo)', PALETA[0]],
 ['Ganancia (agua el ' + FECHA_MAX + ', no el ' + FECHA_MIN + ')', PALETA[1]]
].forEach(function (c) {
  leyenda.add(ui.Panel([
    ui.Label('', {backgroundColor: '#' + c[1], padding: '8px', margin: '0 6px 4px 0'}),
    ui.Label(c[0], {margin: '0 0 4px 0'})
  ], ui.Panel.Layout.flow('horizontal')));
});
Map.add(leyenda);

// ===== 4. EXPORTAR ==========================================================
Export.image.toDrive({image: clases, description: 'vinuela_ganancia', folder: 'APAIT',
  region: aoi, scale: ESCALA, crs: 'EPSG:25830', maxPixels: 1e10});
