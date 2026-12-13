var aoi = ee.Geometry.Rectangle([-4.20, 36.84, -4.12, 36.92]);
var FECHA_MAX = '2026-06-06';
var FECHA_MIN = '2024-01-08';
var UMBRAL_MNDWI = 0;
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
  var s2 = S2.filterBounds(aoi).filterDate(f, f.advance(1, 'day')).select(BANDAS).mosaic();
  var cs = CS.filterBounds(aoi).filterDate(f, f.advance(1, 'day')).mosaic();
  return s2.select(BANDAS).divide(10000)
    .updateMask(cs.select('cs_cdf').gte(UMBRAL_CS)).clip(aoi);
}
function agua(fecha) {
  return imagenDia(fecha).normalizedDifference(['B3', 'B11']).gt(UMBRAL_MNDWI)
    .unmask(0).updateMask(zona).rename('agua');
}

// Agua en el máximo y en el mínimo
var aguaMax = agua(FECHA_MAX);
var aguaMin = agua(FECHA_MIN);
var clases = ee.Image(0)
  .where(aguaMax.and(aguaMin.not()), 2)
  .where(aguaMin, 1)
  .updateMask(zona).selfMask().rename('clase').toByte();

Map.addLayer(imagenDia(FECHA_MIN), {bands: ['B4', 'B3', 'B2'], min: 0, max: 0.3},
  '1a. Sentinel-2 color verdadero ' + FECHA_MIN, false);
var PALETA = ['2166ac', 'e08214'];
Map.addLayer(clases, {min: 1, max: 2, palette: PALETA}, '1b. Agua en el mínimo y zona al descubierto');

// Superficies
function ha(mascara) {
  return ee.Number(mascara.selfMask().multiply(ee.Image.pixelArea()).divide(1e4).reduceRegion({
    reducer: ee.Reducer.sum(), geometry: aoi, scale: ESCALA, maxPixels: 1e10
  }).values().get(0));
}
var zonaHa = ha(zona.gt(0));
var haMax = ha(aguaMax);
var haMin = ha(aguaMin);
var haDescubierta = ha(aguaMax.and(aguaMin.not()));
var resultado = ee.Dictionary({
  ha_zona_jrc: zonaHa,
  ha_agua_maximo: haMax,
  ha_agua_minimo: haMin,
  ha_al_descubierto: haDescubierta,
  pct_minimo_sobre_maximo: haMin.divide(haMax).multiply(100),
  pct_descubierto_sobre_maximo: haDescubierta.divide(haMax).multiply(100)
});
resultado.evaluate(function (r) {
  print('2. Zona JRC (embalse lleno histórico): ' + r.ha_zona_jrc.toFixed(1) + ' ha');
  print('2. Agua el ' + FECHA_MAX + ' (máximo): ' + r.ha_agua_maximo.toFixed(1) + ' ha');
  print('2. Agua el ' + FECHA_MIN + ' (mínimo): ' + r.ha_agua_minimo.toFixed(1) + ' ha (' +
    r.pct_minimo_sobre_maximo.toFixed(1) + ' % del máximo)');
  print('2. Al descubierto en el mínimo: ' + r.ha_al_descubierto.toFixed(1) + ' ha (' +
    r.pct_descubierto_sobre_maximo.toFixed(1) + ' % del máximo)');
});

// Leyenda
var leyenda = ui.Panel({style: {position: 'bottom-left', padding: '8px 12px'}});
leyenda.add(ui.Label('La Viñuela · Sentinel-2 L2A (MNDWI)', {fontWeight: 'bold', margin: '0 0 6px 0'}));
[['Agua el ' + FECHA_MIN + ' (mínimo)', PALETA[0]],
 ['Al descubierto (agua el ' + FECHA_MAX + ', no el ' + FECHA_MIN + ')', PALETA[1]]
].forEach(function (c) {
  leyenda.add(ui.Panel([
    ui.Label('', {backgroundColor: '#' + c[1], padding: '8px', margin: '0 6px 4px 0'}),
    ui.Label(c[0], {margin: '0 0 4px 0'})
  ], ui.Panel.Layout.flow('horizontal')));
});
Map.add(leyenda);

// Exportar
Export.image.toDrive({image: clases, description: 'vinuela_descubierto', folder: 'APAIT',
  region: aoi, scale: ESCALA, crs: 'EPSG:25830', maxPixels: 1e10});
