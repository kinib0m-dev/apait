var aoi = ee.Geometry.Rectangle([-4.20, 36.84, -4.12, 36.92]);
var INICIO = '2018-01-01';
var FIN    = '2026-12-01';
var ESCALA_SERIE = 20;
var UMBRAL_MNDWI = 0;       // elegido en otsu.js (los dos Otsu, -0,045 y 0,195, lo rodean)
var UMBRAL_CS = 0.60;
var MIN_VALIDO = 0.95;
var VENTANA_DIAS = 20;
var MAX_DESVIO = 0.15;

Map.centerObject(aoi, 13);
Map.addLayer(ee.Image().paint(aoi, 0, 2), {palette: ['yellow']}, '0. AOI');

// Zona del embalse
var extMax = ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('max_extent').clip(aoi);
var zona = extMax.selfMask().rename('zona');
Map.addLayer(zona, {palette: ['00ffff'], opacity: 0.4}, '1. Zona de análisis (JRC max_extent)', false);

// Mosaicos diarios sin nubes
var S2 = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED');
var CS = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');
var BANDAS = ['B2', 'B3', 'B4', 'B8', 'B11', 'B12'];

var s2col = S2.filterBounds(aoi).filterDate(INICIO, FIN)
  .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 70));
var cscol = CS.filterBounds(aoi).filterDate(INICIO, FIN);
print('2. Nº de escenas Sentinel-2 (< 70 % nubes):', s2col.size());

function imagenDia(fecha) {
  var f = ee.Date.parse('YYYY-MM-dd', fecha);
  var s2 = s2col.filterDate(f, f.advance(1, 'day')).select(BANDAS).mosaic();
  var cs = cscol.filterDate(f, f.advance(1, 'day')).mosaic();
  return s2.select(BANDAS).divide(10000)
    .updateMask(cs.select('cs_cdf').gte(UMBRAL_CS))
    .clip(aoi)
    .set('system:time_start', f.millis())
    .set('fecha', fecha);
}
function fechas(coleccion) {
  return coleccion.aggregate_array('system:time_start')
    .map(function (t) { return ee.Date(t).format('YYYY-MM-dd'); })
    .distinct();
}
var dias = fechas(s2col).filter(ee.Filter.inList('item', fechas(cscol)));
print('2. Días con Sentinel-2 y Cloud Score+:', dias.length());
var porDia = ee.ImageCollection.fromImages(dias.map(imagenDia));

// Superficie de agua por fecha
var zonaHa = ee.Number(zona.gt(0).multiply(ee.Image.pixelArea()).divide(1e4).reduceRegion({
  reducer: ee.Reducer.sum(), geometry: aoi, scale: ESCALA_SERIE, maxPixels: 1e10
}).get('zona'));
print('3. Superficie de la zona de análisis (ha):', zonaHa);

function superficieAgua(img) {
  var ha = ee.Image.pixelArea().divide(1e4);
  var agua = img.normalizedDifference(['B3', 'B11']).gt(UMBRAL_MNDWI).multiply(ha).rename('agua');
  var valido = img.select('B3').mask().gt(0).multiply(ha).rename('valido');
  var suma = agua.addBands(valido).updateMask(zona).reduceRegion({
    reducer: ee.Reducer.sum(), geometry: aoi, scale: ESCALA_SERIE,
    maxPixels: 1e10, tileScale: 4
  });
  return ee.Feature(null, {
    'system:time_start': img.get('system:time_start'),
    fecha: img.get('fecha'),
    ha_agua: suma.get('agua'),
    fraccion_valida: ee.Number(suma.get('valido')).divide(zonaHa)
  });
}
var serieTodas = ee.FeatureCollection(porDia.map(superficieAgua));
var serieValida = serieTodas.filter(ee.Filter.gt('fraccion_valida', MIN_VALIDO));
print('3. Fechas válidas (> 95 % de la zona sin nubes):', serieValida.size());

// Filtro de valores atípicos
var unir = ee.Join.saveAll({matchesKey: 'vecinos'});
var filtroVentana = ee.Filter.maxDifference({
  difference: VENTANA_DIAS * 24 * 3600 * 1000,
  leftField: 'system:time_start', rightField: 'system:time_start'
});
var conVecinos = unir.apply(serieValida, serieValida, filtroVentana);
var serieMarcada = ee.FeatureCollection(conVecinos.map(function (f) {
  var med = ee.FeatureCollection(ee.List(f.get('vecinos'))).aggregate_array('ha_agua')
    .reduce(ee.Reducer.median());
  var desvio = ee.Number(f.get('ha_agua')).subtract(med).abs().divide(med);
  return ee.Feature(null, f.toDictionary(['system:time_start', 'fecha', 'ha_agua', 'fraccion_valida']))
    .set('mediana_vecinos', med).set('desvio', desvio);
}));
var serieAgua = serieMarcada.filter(ee.Filter.lte('desvio', MAX_DESVIO));
var atipicas = serieMarcada.filter(ee.Filter.gt('desvio', MAX_DESVIO));
atipicas.aggregate_array('fecha').evaluate(function (l) {
  print('3. Fechas descartadas por atípicas (' + l.length + '): ' + l.join(', '));
});
print('3. Fechas finales de la serie:', serieAgua.size());

// Gráfico de la serie
print(ui.Chart.feature.byFeature({
  features: serieAgua, xProperty: 'system:time_start', yProperties: ['ha_agua']
}).setChartType('LineChart').setOptions({
  title: '4. Superficie de agua de La Viñuela · Sentinel-2 L2A · ' + INICIO + ' a ' + FIN +
         ' · MNDWI > ' + UMBRAL_MNDWI,
  vAxis: {title: 'Superficie de agua (ha)'}, hAxis: {title: 'Fecha'},
  pointSize: 3, lineWidth: 1, legend: {position: 'none'}, colors: ['0000ff']
}));

// Media anual
var anual = ee.FeatureCollection(ee.List.sequence(2018, 2026).map(function (a) {
  var sel = serieAgua.filter(ee.Filter.calendarRange(a, a, 'year'));
  return ee.Feature(null, {anio: a, ha_media: sel.aggregate_mean('ha_agua'),
    ha_min: sel.aggregate_min('ha_agua'), ha_max: sel.aggregate_max('ha_agua'), n: sel.size()});
}));
anual.sort('anio').reduceColumns(ee.Reducer.toList(5), ['anio', 'ha_media', 'ha_min', 'ha_max', 'n'])
  .get('list').evaluate(function (l) {
    print('4. Resumen anual (año: media / mín / máx en ha, nº fechas):\n' + l.map(function (r) {
      return r[0] + ': ' + r[1].toFixed(0) + ' / ' + r[2].toFixed(0) + ' / ' + r[3].toFixed(0) + ' (' + r[4] + ')';
    }).join('\n'));
  });

// Fechas de máximo y mínimo
function mapaFecha(fecha, nombre, color) {
  var img = imagenDia(fecha);
  Map.addLayer(img, {bands: ['B8', 'B11', 'B4'], min: 0, max: 0.4}, nombre + ' · imagen', false);
  Map.addLayer(img.normalizedDifference(['B3', 'B11']).gt(UMBRAL_MNDWI)
    .updateMask(zona).selfMask(), {palette: [color]}, nombre);
}
var maximo = ee.Feature(serieAgua.sort('ha_agua', false).first());
var minimo = ee.Feature(serieAgua.sort('ha_agua').first());
ee.Dictionary({
  fechaMax: maximo.get('fecha'), haMax: maximo.get('ha_agua'),
  fechaMin: minimo.get('fecha'), haMin: minimo.get('ha_agua')
}).evaluate(function (e, error) {
  if (error) { print('5. Error:', error); return; }
  print('5. Máximo: ' + e.fechaMax + ' · ' + e.haMax.toFixed(1) + ' ha');
  print('5. Mínimo: ' + e.fechaMin + ' · ' + e.haMin.toFixed(1) + ' ha');
  print('5. Mínimo / máximo: ' + (100 * e.haMin / e.haMax).toFixed(1) + ' %');
  mapaFecha(e.fechaMax, '5a. Agua en el MÁXIMO (' + e.fechaMax + ')', '08306b');
  mapaFecha(e.fechaMin, '5b. Agua en el MÍNIMO (' + e.fechaMin + ')', 'ff0000');
});

// Frecuencia de agua
var frecuencia = s2col.linkCollection(CS, ['cs_cdf']).map(function (img) {
  return img.normalizedDifference(['B3', 'B11']).gt(UMBRAL_MNDWI)
    .updateMask(img.select('cs_cdf').gte(UMBRAL_CS));
}).mean().multiply(100).updateMask(zona).clip(aoi);
Map.addLayer(frecuencia, {min: 0, max: 100, palette: ['ffffcc', '41b6c4', '081d58']},
  '6. Frecuencia de agua 2018-2026 (%)');

// Exportar la serie
Export.table.toDrive({
  collection: serieMarcada, description: 'serie_agua_vinuela',
  folder: 'APAIT', fileFormat: 'CSV',
  selectors: ['fecha', 'ha_agua', 'fraccion_valida', 'mediana_vecinos', 'desvio']
});
