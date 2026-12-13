var aoi = ee.Geometry.Rectangle([-4.20, 36.84, -4.12, 36.92]);
var INICIO = '2018-01-01';
var FIN    = '2026-12-01';
var PRE  = ['2018-08-15', '2018-09-15'];
var POST = ['2023-08-15', '2023-09-15'];
var UMBRAL_CS = 0.60;                      

Map.centerObject(aoi, 13);
Map.addLayer(ee.Image().paint(aoi, 0, 2), {palette: ['yellow']}, '0. AOI');

// Zona del embalse
var extMax = ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('max_extent').clip(aoi);
Map.addLayer(extMax.selfMask(), {palette: ['0000ff']}, '1. Extensión máxima histórica (JRC 1984-2021)');
print('1. Superficie máxima histórica JRC en el AOI (ha):',
  extMax.selfMask().multiply(ee.Image.pixelArea()).divide(1e4).reduceRegion({
    reducer: ee.Reducer.sum(), geometry: aoi, scale: 30, maxPixels: 1e10
  }).get('max_extent'));

// Escenas y teselas
var S2 = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED');
var CS = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');
var BANDAS = ['B2', 'B3', 'B4', 'B8', 'B11', 'B12'];
var visRGB  = {bands: ['B4', 'B3', 'B2'], min: 0, max: 0.3};

var col = S2.filterBounds(aoi).filterDate(INICIO, FIN);
print('2. Nº de escenas Sentinel-2 L2A ' + INICIO + ' a ' + FIN + ':', col.size());
print('2. Teselas MGRS:', col.aggregate_array('MGRS_TILE').distinct());

// Máscara de nubes y composites
function mascaraS2(img) {
  return img.select(BANDAS).divide(10000)
    .updateMask(img.select('cs_cdf').gte(UMBRAL_CS))
    .set('system:time_start', img.get('system:time_start'));
}
function compositeS2(fechas) {
  return S2.filterBounds(aoi).filterDate(fechas[0], fechas[1])
    .linkCollection(CS, ['cs_cdf']).map(mascaraS2).median().clip(aoi);
}
print('3. Escenas PRE (' + PRE.join(' a ') + '):', S2.filterBounds(aoi).filterDate(PRE[0], PRE[1]).size());
print('3. Escenas POST (' + POST.join(' a ') + '):', S2.filterBounds(aoi).filterDate(POST[0], POST[1]).size());

var pre  = compositeS2(PRE);
var post = compositeS2(POST);
Map.addLayer(pre,  visRGB, '3a. Composite agosto 2018 (color verdadero)', false);
Map.addLayer(post, visRGB, '3b. Composite agosto 2023 (color verdadero)', false);
