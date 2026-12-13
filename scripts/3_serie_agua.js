/*******************************************************************************
 * APAIT · Proyecto GEE · Grupo F
 * 03 · SERIE TEMPORAL DE SUPERFICIE DE AGUA (2018–2026)
 *
 * Embalse de La Viñuela (Málaga). Basado en la demo S2_2 (sesion_2b.js).
 * Genera: serie de superficie (ha), fechas y mapas de máximo y mínimo,
 *         frecuencia de agua y CSV exportado.
 ******************************************************************************/

// ===== 0. ZONA DE ESTUDIO Y PARÁMETROS ======================================
var aoi = ee.Geometry.Rectangle([-4.20, 36.84, -4.12, 36.92]);
var INICIO = '2018-01-01';
var FIN    = '2026-12-01';
var ESCALA_SERIE = 20;      // m (B11 es de 20 m); el embalse es pequeño
var UMBRAL_MNDWI = 0;       // elegido en 2_otsu.js (los dos Otsu, -0,045 y 0,195, lo rodean)
var UMBRAL_CS = 0.60;       // Cloud Score+
var MIN_VALIDO = 0.95;      // fracción mínima de la zona sin nubes
var VENTANA_DIAS = 20;      // vecinos para el filtro de valores atípicos
var MAX_DESVIO = 0.15;      // se descarta la fecha si se aleja > 15 % de la mediana de sus vecinos

Map.centerObject(aoi, 13);
Map.addLayer(ee.Image().paint(aoi, 0, 2), {palette: ['yellow']}, '0. AOI');

// ===== 1. ZONA DEL EMBALSE (JRC max_extent) ==================================
var extMax = ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('max_extent').clip(aoi);
var zona = extMax.selfMask().rename('zona');
Map.addLayer(zona, {palette: ['00ffff'], opacity: 0.4}, '1. Zona de análisis (JRC max_extent)', false);

// ===== 2. MOSAICOS DIARIOS ENMASCARADOS =====================================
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

// ===== 3. SUPERFICIE DE AGUA POR FECHA ======================================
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

// Filtro de valores atípicos: calima, humo o nubes finas que Cloud Score+
// no detecta bajan el MNDWI del agua de golpe. Se compara cada fecha con la
// mediana de las fechas válidas en ±20 días (el embalse no cambia tan rápido).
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
// Filtrar antes del redondeo. La tabla, el resumen y 5_validacion usan la misma precisión.
var serieAgua = serieMarcada.filter(ee.Filter.lte('desvio', MAX_DESVIO)).map(function (f) {
  return f.set('ha_agua', ee.Number(f.get('ha_agua')).multiply(10).round().divide(10));
}).sort('system:time_start');
var atipicas = serieMarcada.filter(ee.Filter.gt('desvio', MAX_DESVIO));
atipicas.aggregate_array('fecha').evaluate(function (l) {
  print('3. Fechas descartadas por atípicas (' + l.length + '): ' + l.join(', '));
});
print('3. Fechas finales de la serie:', serieAgua.size());

// ===== 4. GRÁFICO DE LA SERIE ===============================================
print(ui.Chart.feature.byFeature({
  features: serieAgua, xProperty: 'system:time_start', yProperties: ['ha_agua']
}).setChartType('LineChart').setOptions({
  title: '4. Superficie de agua de La Viñuela · Sentinel-2 L2A · ' + INICIO + ' a ' + FIN +
         ' · MNDWI > ' + UMBRAL_MNDWI,
  vAxis: {title: 'Superficie de agua (ha)'}, hAxis: {title: 'Fecha'},
  pointSize: 3, lineWidth: 1, legend: {position: 'none'}, colors: ['0000ff']
}));

// Media anual (ayuda a leer la tendencia)
var anual = ee.FeatureCollection(ee.List.sequence(2018, 2026).map(function (a) {
  var sel = serieAgua.filter(ee.Filter.calendarRange(a, a, 'year'));
  return ee.Feature(null, {anio: a, ha_media: sel.aggregate_mean('ha_agua'),
    ha_min: sel.aggregate_min('ha_agua'), ha_max: sel.aggregate_max('ha_agua'), n: sel.size()});
}));
anual.sort('anio').reduceColumns(ee.Reducer.toList(5), ['anio', 'ha_media', 'ha_min', 'ha_max', 'n'])
  .get('list').evaluate(function (l) {
    print('4. Resumen anual (año: media / mín / máx en ha, nº fechas):\n' + l.map(function (r) {
      return r[0] + ': ' + r[1].toFixed(1) + ' / ' + r[2].toFixed(1) + ' / ' + r[3].toFixed(1) + ' (' + r[4] + ')';
    }).join('\n'));
    var cambio = 100 * (l[5][1] / l[0][1] - 1);
    print('4. Cambio de las medias de 2018 a 2023: ' + cambio.toFixed(1) + ' %');
  });

// ===== 5. FECHAS DE MÁXIMO Y MÍNIMO =========================================
function mapaFecha(fecha, nombre, color) {
  var img = imagenDia(fecha);
  Map.addLayer(img, {bands: ['B4', 'B3', 'B2'], min: 0, max: 0.3}, nombre + ' · RGB', false);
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
  print('5. Aumento neto entre el mínimo y el máximo: ' + (e.haMax - e.haMin).toFixed(1) + ' ha');
  mapaFecha(e.fechaMax, '5a. Agua en el MÁXIMO (' + e.fechaMax + ')', '08306b');
  mapaFecha(e.fechaMin, '5b. Agua en el MÍNIMO (' + e.fechaMin + ')', 'ff0000');
});

// ===== 6. FRECUENCIA DE AGUA ================================================
// Por escena despejada en cada píxel, no por día de la serie filtrada.
var frecuencia = s2col.linkCollection(CS, ['cs_cdf']).map(function (img) {
  return img.normalizedDifference(['B3', 'B11']).gt(UMBRAL_MNDWI)
    .updateMask(img.select('cs_cdf').gte(UMBRAL_CS));
}).mean().multiply(100).updateMask(zona).clip(aoi);
Map.addLayer(frecuencia, {min: 0, max: 100, palette: ['ffffcc', '41b6c4', '081d58']},
  '6. Frecuencia de agua 2018–2026 (%)');

// ===== 7. EXPORTAR LA SERIE =================================================
Export.table.toDrive({
  collection: serieAgua, description: 'serie_agua_vinuela',
  folder: 'APAIT', fileFormat: 'CSV',
  selectors: ['fecha', 'ha_agua']
});

// ===== 8. CONTROL ESTACIONAL DE LAS MEDIAS ANUALES ============================
// Si un mes carece de datos en algún año, excluirlo en ambos. Dentro de cada
// mes se promedian las fechas válidas y después cada mes común pesa lo mismo.
function compararMeses(filas, error) {
  if (error) { print('8. Error:', error); return; }
  var porMes = {};
  filas.forEach(function (fila) {
    var clave = fila[0].slice(0, 7);
    if (!porMes[clave]) { porMes[clave] = []; }
    porMes[clave].push(fila[1]);
  });
  function media(lista) {
    return lista.reduce(function (a, b) { return a + b; }, 0) / lista.length;
  }
  var comunes = [], primerAno = [], segundoAno = [];
  for (var i = 1; i <= 12; i++) {
    var mes = ('0' + i).slice(-2);
    var a = porMes['2018-' + mes], b = porMes['2023-' + mes];
    if (a && b) {
      comunes.push(mes);
      primerAno.push(media(a));
      segundoAno.push(media(b));
    }
  }
  if (!comunes.length) { print('8. Sin meses comparables.'); return; }
  var antes = media(primerAno), despues = media(segundoAno);
  print('8. Meses comunes (' + comunes.length + '): ' + comunes.join(', '));
  print('8. Mismo peso por mes · 2018: ' + antes.toFixed(2) + ' ha · 2023: ' +
    despues.toFixed(2) + ' ha · Cambio: ' + (100 * (despues / antes - 1)).toFixed(2) + ' %');
}
serieAgua.reduceColumns(ee.Reducer.toList(2), ['fecha', 'ha_agua'])
  .get('list').evaluate(compararMeses);
