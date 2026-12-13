/*******************************************************************************
 * APAIT · Proyecto GEE · Grupo F
 * 01 · ZONA DE ESTUDIO Y DATOS
 *
 * Embalse de La Viñuela (Málaga). Sequía 2018–2023 y recuperación.
 * Genera: zona JRC, nº de escenas y teselas, composites de agosto–septiembre 2018 y 2023.
 ******************************************************************************/

// ===== 0. ZONA DE ESTUDIO Y PARÁMETROS ======================================
// Rectángulo que engloba el embalse lleno (presa y colas del Guaro y Benamargosa)
var aoi = ee.Geometry.Rectangle([-4.20, 36.84, -4.12, 36.92]);
var INICIO = '2018-01-01';
var FIN    = '2026-12-01';
var PRE  = ['2018-08-15', '2018-09-15'];   // embalse a nivel medio
var POST = ['2023-08-15', '2023-09-15'];   // cerca del mínimo observado
var UMBRAL_CS = 0.60;                      // Cloud Score+ cs_cdf (1 = despejado)

Map.centerObject(aoi, 13);
Map.addLayer(ee.Image().paint(aoi, 0, 2), {palette: ['yellow']}, '0. AOI');

// ===== 1. ZONA DEL EMBALSE (JRC) ===========================================
var extMax = ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('max_extent').clip(aoi);
Map.addLayer(extMax.selfMask(), {palette: ['0000ff']}, '1. Extensión máxima histórica (JRC 1984–2021)');
print('1. Superficie máxima histórica JRC en el AOI (ha):',
  extMax.selfMask().multiply(ee.Image.pixelArea()).divide(1e4).reduceRegion({
    reducer: ee.Reducer.sum(), geometry: aoi, scale: 30, maxPixels: 1e10
  }).get('max_extent'));

// ===== 2. COLECCIÓN SENTINEL-2: Nº DE ESCENAS Y TESELAS ======================
var S2 = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED');
var CS = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');
var BANDAS = ['B2', 'B3', 'B4', 'B8', 'B11', 'B12'];
var visRGB  = {bands: ['B4', 'B3', 'B2'], min: 0, max: 0.3};

var col = S2.filterBounds(aoi).filterDate(INICIO, FIN);
print('2. Nº de escenas Sentinel-2 L2A ' + INICIO + ' a ' + FIN + ':', col.size());
print('2. Teselas MGRS:', col.aggregate_array('MGRS_TILE').distinct());

// ===== 3. MÁSCARA DE NUBES Y COMPOSITES =====================================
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
Map.addLayer(pre,  visRGB, '3a. Composite 15 ago – 14 sep 2018 (color verdadero)', false);
Map.addLayer(post, visRGB, '3b. Composite 15 ago – 14 sep 2023 (color verdadero)', false);

// ===== 4. CONTEXTO REGIONAL (junio–septiembre de 2023) ======================
// La región de contexto no interviene en las mediciones del embalse.
var contexto = ee.Geometry.Rectangle([-4.45, 36.68, -3.90, 37.02]);
var situacion = S2.filterBounds(contexto).filterDate('2023-06-01', '2023-10-01')
  .linkCollection(CS, ['cs_cdf']).map(mascaraS2).median().clip(contexto);
Map.addLayer(situacion, visRGB, '4. Situación · verano de 2023', false);
Map.addLayer(ee.Image().paint(aoi, 1, 2), {palette: ['ffff00']}, '4. Límite del AOI', false);
