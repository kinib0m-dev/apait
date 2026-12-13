/*******************************************************************************
 * APAIT · Proyecto GEE · Grupo F
 * 02 · UMBRAL DEL MNDWI: BIBLIOGRAFÍA (0) FRENTE A OTSU
 *
 * Embalse de La Viñuela (Málaga). Basado en la demo S2_3 (sesion_2c.js).
 * Genera: histogramas de MNDWI en una fecha de embalse alto y otra de
 *         embalse bajo, umbral de Otsu, mapa de comparación y hectáreas.
 ******************************************************************************/

// ===== 0. ZONA DE ESTUDIO Y PARÁMETROS ======================================
var aoi = ee.Geometry.Rectangle([-4.20, 36.84, -4.12, 36.92]);
var FECHA_ALTA = '2026-06-06';   // fecha despejada con el embalse alto
var FECHA_BAJA = '2024-01-08';   // fecha despejada cerca del mínimo
var ESCALA = 20;
var UMBRAL_BIBLIO = 0;               // MNDWI > 0 = agua (Xu, 2006)
var UMBRAL_CS = 0.60;
var BUFFER_M = 300;                  // margen alrededor de la zona JRC para el histograma

Map.centerObject(aoi, 13);
Map.addLayer(ee.Image().paint(aoi, 0, 2), {palette: ['yellow']}, '0. AOI');

var S2 = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED');
var CS = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');
var BANDAS = ['B2', 'B3', 'B4', 'B8', 'B11', 'B12'];

// Zona JRC y región del histograma: la zona + un margen de orilla,
// para que el histograma tenga dos modas comparables (agua / tierra).
var extMax = ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('max_extent').clip(aoi);
var zona = extMax.selfMask().rename('zona');
var regionHist = zona.reduceToVectors({geometry: aoi, scale: 30, maxPixels: 1e10})
  .geometry().buffer(BUFFER_M);
Map.addLayer(ee.Image().paint(regionHist, 0, 2), {palette: ['ff00ff']}, '0b. Región del histograma', false);

function imagenDia(fecha) {
  var f = ee.Date.parse('YYYY-MM-dd', fecha);
  var s2 = S2.filterBounds(aoi).filterDate(f, f.advance(1, 'day')).select(BANDAS).mosaic();
  var cs = CS.filterBounds(aoi).filterDate(f, f.advance(1, 'day')).mosaic();
  return s2.select(BANDAS).divide(10000)
    .updateMask(cs.select('cs_cdf').gte(UMBRAL_CS)).clip(aoi);
}

// ===== OTSU (igual que en sesion_2c.js) =====================================
function otsu(histograma) {
  histograma = ee.Dictionary(histograma);
  var cuentas = ee.Array(histograma.get('histogram'));
  var medias  = ee.Array(histograma.get('bucketMeans'));
  var n       = medias.length().get([0]);
  var total   = cuentas.reduce(ee.Reducer.sum(), [0]).get([0]);
  var suma    = medias.multiply(cuentas).reduce(ee.Reducer.sum(), [0]).get([0]);
  var media   = suma.divide(total);
  var varEntre = ee.List.sequence(1, n.subtract(1)).map(function (i) {
    var cA = cuentas.slice(0, 0, i);
    var nA = cA.reduce(ee.Reducer.sum(), [0]).get([0]);
    var mA = medias.slice(0, 0, i).multiply(cA).reduce(ee.Reducer.sum(), [0]).get([0]).divide(nA);
    var nB = total.subtract(nA);
    var mB = suma.subtract(nA.multiply(mA)).divide(nB);
    return nA.multiply(mA.subtract(media).pow(2)).add(nB.multiply(mB.subtract(media).pow(2)));
  });
  return medias.slice(0, 0, n.subtract(1)).sort(varEntre).get([-1]);
}

function hectareas(mascara) {
  return ee.Number(mascara.selfMask().updateMask(zona).multiply(ee.Image.pixelArea()).divide(1e4)
    .reduceRegion({reducer: ee.Reducer.sum(), geometry: aoi, scale: ESCALA, maxPixels: 1e10})
    .values().get(0));
}

// ===== 1-4. ANÁLISIS PARA CADA FECHA ========================================
function analizar(fecha, etiqueta) {
  var img = imagenDia(fecha);
  var mndwi = img.normalizedDifference(['B3', 'B11']).rename('MNDWI');
  Map.addLayer(img, {bands: ['B4', 'B3', 'B2'], min: 0, max: 0.3}, etiqueta + ' · color verdadero ' + fecha, false);
  Map.addLayer(mndwi, {min: -0.6, max: 0.6, palette: ['ffffff', '00ffff', '0000ff']}, etiqueta + ' · MNDWI ' + fecha, false);

  print(ui.Chart.image.histogram({image: mndwi, region: regionHist, scale: ESCALA, maxBuckets: 200})
    .setOptions({title: 'Histograma MNDWI · Sentinel-2 L2A · ' + fecha + ' (' + etiqueta + ')',
      hAxis: {title: 'MNDWI'}, vAxis: {title: 'nº de píxeles'}, legend: {position: 'none'}}));

  var hist = mndwi.reduceRegion({reducer: ee.Reducer.histogram(255, 0.01),
    geometry: regionHist, scale: ESCALA, maxPixels: 1e10}).get('MNDWI');
  // Los 100 intervalos fijos son para dibujar; Otsu usa el histograma adaptativo de arriba.
  var fijo = mndwi.reduceRegion({reducer: ee.Reducer.fixedHistogram(-1, 1, 100),
    geometry: regionHist, scale: ESCALA, maxPixels: 1e10}).get('MNDWI');
  print(fecha + ' · 100 frecuencias para histogramas_mndwi.json', ee.Array(fijo).slice(1, 1, 2).project([0]));
  var umbralOtsu = ee.Number(otsu(hist));
  var aguaB = mndwi.gt(UMBRAL_BIBLIO);
  var aguaO = mndwi.gt(umbralOtsu);
  var comp = aguaB.add(aguaO.multiply(2)).selfMask().updateMask(zona);
  Map.addLayer(comp, {min: 1, max: 3, palette: ['ffd700', 'ff00ff', '0000ff']},
    etiqueta + ' · comparación ' + fecha + ' (amarillo: solo 0 · magenta: solo Otsu · azul: ambos)');
  ee.Dictionary({
    otsu: umbralOtsu, ha0: hectareas(aguaB), haOtsu: hectareas(aguaO)
  }).evaluate(function (d, error) {
    if (error) { print(etiqueta + ' · Error:', error); return; }
    print(etiqueta + ' ' + fecha + ' · umbral Otsu = ' + d.otsu.toFixed(3) +
      ' · agua con MNDWI > 0: ' + d.ha0.toFixed(1) + ' ha · agua con Otsu: ' + d.haOtsu.toFixed(1) + ' ha' +
      ' · diferencia relativa: ' + (100 * (d.haOtsu / d.ha0 - 1)).toFixed(2) + ' %');
  });
}

analizar(FECHA_ALTA, 'ALTO');
analizar(FECHA_BAJA, 'BAJO');
