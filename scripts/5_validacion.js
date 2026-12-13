/*******************************************************************************
 * APAIT · Proyecto GEE · Grupo F
 * 05 · VALIDACIÓN
 *
 * Embalse de La Viñuela (Málaga). Basado en S3_3 (sesion_3_3.js).
 * Parte A: superficie Sentinel-2 frente a volumen publicado (hm³) en 18 fechas
 *          publicadas (Junta de Andalucía / MITECO recogidos por prensa y
 *          embalses.net). Relación superficie–volumen y correlación.
 * Parte B: 60 puntos originales y 1 punto adicional sobre la imagen
 *          en color verdadero del mínimo (2024-01-08): matriz de confusión,
 *          exactitud global, kappa, exactitud del productor y del usuario.
 ******************************************************************************/

// ===== 0. ZONA DE ESTUDIO Y PARÁMETROS (iguales que en 03) ==================
var aoi = ee.Geometry.Rectangle([-4.20, 36.84, -4.12, 36.92]);
var ESCALA_SERIE = 20;
var UMBRAL_MNDWI = 0;
var UMBRAL_CS = 0.60;
var FECHA_PUNTOS = '2024-01-08';
// 0: validación con la serie entregada; 1–6: comprobar además tres superficies desde los píxeles.
var LOTE_PIXELES = 0;

Map.centerObject(aoi, 13);
Map.setOptions('SATELLITE');

var INICIO = '2018-01-01';
var FIN = '2026-12-01';
var extMax = ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('max_extent').clip(aoi);
var zona = extMax.selfMask().rename('zona');
var S2 = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED');
var CS = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');
var BANDAS = ['B2', 'B3', 'B4', 'B8', 'B11', 'B12'];

// Mismo mosaico diario y misma superficie de agua que en 3_serie_agua.js
var s2col = S2.filterBounds(aoi).filterDate(INICIO, FIN)
  .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 70));
var cscol = CS.filterBounds(aoi).filterDate(INICIO, FIN);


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
    ha_agua: suma.get('agua')
  });
}

// ===== A. COMPARACIÓN CON EL VOLUMEN OFICIAL ================================
// [fecha publicada, hm³, fecha Sentinel-2, ha medidas en 3_serie_agua.js, fuente].
// Las hectáreas proceden de datos/serie_agua_vinuela.csv y no son estimaciones
// del volumen. graficos/verificar.py coteja todos los campos numéricos y fechas.
// La fecha Sentinel-2 es la más
// cercana (±10 días) de la serie final de 3_serie_agua.js. 2026-02-05 (104 hm³,
// El Español) no tiene fecha válida a ±10 días y queda fuera.
var OFICIAL = [
  ["2018-12-23", 75.0, "2018-12-30", 340.6, "Euro Weekly News 23/12/2019 (misma fecha de 2018)"],
  ["2019-12-23", 48.0, "2019-12-15", 258.4, "Euro Weekly News 23/12/2019"],
  ["2020-10-25", 45.56, "2020-10-25", 244.9, "AxarquíaPlus 25/10/2021 (hace un año)"],
  ["2021-01-29", 51.7, "2021-01-28", 265.2, "AxarquíaPlus 29/01/2022 (hace un año)"],
  ["2021-08-07", 43.85, "2021-08-06", 240.9, "AxarquíaPlus 07/08/2022 (hace un año)"],
  ["2021-10-25", 32.89, "2021-10-25", 203.3, "AxarquíaPlus 25/10/2021"],
  ["2022-01-29", 25.82, "2022-01-28", 177.4, "AxarquíaPlus 29/01/2022"],
  ["2022-08-07", 20.44, "2022-08-06", 161.1, "AxarquíaPlus 07/08/2022"],
  ["2023-12-26", 12.35, "2023-12-24", 117.4, "Euro Weekly News 02/01/2024 (semana anterior)"],
  ["2024-01-02", 12.0, "2024-01-03", 117.3, "Euro Weekly News 02/01/2024 (7.48 %)"],
  ["2024-02-01", 12.27, "2024-02-02", 118.1, "AxarquíaPlus 01/02/2025 (hace un año)"],
  ["2025-02-01", 35.67, "2025-02-01", 210.8, "AxarquíaPlus 01/02/2025"],
  ["2025-12-07", 70.0, "2025-12-08", 307.6, "embalses.net (misma semana de 2025)"],
  ["2026-02-27", 140.5, "2026-02-26", 502.3, "El Español 27/02/2026"],
  ["2026-03-14", 147.0, "2026-03-13", 448.8, "AxarquíaPlus 14/03/2026"],
  ["2026-04-24", 152.11, "2026-04-14", 528.2, "El Español 24/04/2026"],
  ["2026-09-22", 140.0, "2026-09-24", 502.0, "snowy.es (serie semanal)"],
  ["2026-12-07", 136.0, "2026-11-30", 484.8, "embalses.net"]
];
var pares = ee.FeatureCollection(OFICIAL.map(function (r) {
  return ee.Feature(null, {fecha_oficial: r[0], hm3: r[1], fecha_s2: r[2], ha_agua: r[3], fuente: r[4]});
}));
pares.reduceColumns(ee.Reducer.toList(4), ['fecha_oficial', 'hm3', 'fecha_s2', 'ha_agua']).get('list').evaluate(function (l, error) {
  if (error) { print('A. Error al leer pares:', error); return; }
  print('A. Fecha oficial · hm³ · fecha S2 · ha S2 (' + l.length + ' pares):\n' +
    l.map(function (r) { return r[0] + ' · ' + r[1] + ' · ' + r[2] + ' · ' + r[3].toFixed(1) + ' ha'; }).join('\n'));
});

// Pearson (ha–hm³) y ajuste potencial V = a·S^b (recta en logaritmos): la cubeta se ensancha con la cota
var corr = pares.reduceColumns(ee.Reducer.pearsonsCorrelation(), ['ha_agua', 'hm3']);
var paresLog = pares.map(function (f) {
  return f.set('logS', ee.Number(f.get('ha_agua')).log(), 'logV', ee.Number(f.get('hm3')).log());
});
var ajusteLog = paresLog.reduceColumns(ee.Reducer.linearFit(), ['logS', 'logV']);
var corrLog = paresLog.reduceColumns(ee.Reducer.pearsonsCorrelation(), ['logS', 'logV']);
ee.Dictionary({r: corr.get('correlation'), b: ajusteLog.get('scale'), loga: ajusteLog.get('offset'),
  rlog: corrLog.get('correlation')}).evaluate(function (d, error) {
  if (error) { print('A. Error en la regresión:', error); return; }
  print('A. Pearson r (ha–hm³) = ' + d.r.toFixed(3) + ' · R² lineal = ' + (d.r * d.r).toFixed(3));
  print('A. Ajuste potencial: hm³ = ' + Math.exp(d.loga).toExponential(3) + ' · ha^' + d.b.toFixed(2) +
    ' · R² (log) = ' + (d.rlog * d.rlog).toFixed(3));
});

print(ui.Chart.feature.byFeature({features: pares, xProperty: 'ha_agua', yProperties: ['hm3']})
  .setChartType('ScatterChart').setOptions({
    title: 'A. Superficie Sentinel-2 L2A (MNDWI > 0) frente a volumen publicado · 2018–2026',
    hAxis: {title: 'Superficie de agua S2 (ha)'}, vAxis: {title: 'Volumen publicado (hm³)'},
    pointSize: 5, legend: {position: 'none'}
  }));

// Comprobación opcional: volver a medir sin usar los valores del CSV como entrada.
if (LOTE_PIXELES > 0 && LOTE_PIXELES <= 6) {
  var inicio = (LOTE_PIXELES - 1) * 3;
  var lote = OFICIAL.slice(inicio, inicio + 3);
  var dias = ee.List(lote.map(function (r) { return r[2]; }));
  var porDia = ee.ImageCollection.fromImages(dias.map(imagenDia));
  var superficies = ee.FeatureCollection(porDia.map(superficieAgua));
  superficies.reduceColumns(ee.Reducer.toList(2), ['fecha', 'ha_agua'])
    .get('list').evaluate(function (filas, error) {
      if (error) { print('A. Error al medir el lote:', error); return; }
      lote.forEach(function (r) {
        var match = filas.filter(function (fila) { return fila[0] === r[2]; });
        if (!match.length) { print('A. Sin resultado para ' + r[2]); return; }
        var redondeo = Math.round(match[0][1] * 10) / 10;
        print('A. ' + r[2] + ' · GEE: ' + redondeo.toFixed(1) + ' ha · CSV: ' +
          r[3].toFixed(1) + ' ha · ' + (redondeo === r[3] ? 'coincide' : 'revisar'));
      });
    });
}

// ===== B. PUNTOS FOTOINTERPRETADOS ==========================================
// ID 1–60: muestreo estratificado (30 por clase del mapa, semilla 42)
// dentro de la zona JRC + 300 m. La clase de referencia (1 = agua, 0 = no agua)
// se asignó a mano mirando cada punto sobre la imagen Sentinel-2 en color
// verdadero (B4/B3/B2) del 2024-01-08, en orden aleatorio y sin ver el mapa.
// ID 61: control adicional dirigido, no aleatorio. Se eligió dentro de agua
// homogénea en el RGB antes de consultar el MNDWI. Se informan ambas matrices.
// [lon, lat, clase_referencia]
var PUNTOS = [
  [-4.16149, 36.876965, 0],
  [-4.165263, 36.87966, 0],
  [-4.172899, 36.900052, 0],
  [-4.16724, 36.862143, 0],
  [-4.187811, 36.903286, 0],
  [-4.175864, 36.873462, 0],
  [-4.188979, 36.892596, 0],
  [-4.188889, 36.893584, 0],
  [-4.160143, 36.860167, 0],
  [-4.164006, 36.875977, 0],
  [-4.165263, 36.888015, 0],
  [-4.191674, 36.87445, 0],
  [-4.167689, 36.878762, 0],
  [-4.157448, 36.862323, 0],
  [-4.166701, 36.88523, 0],
  [-4.191225, 36.877055, 0],
  [-4.183499, 36.881187, 0],
  [-4.17236, 36.886398, 0],
  [-4.185206, 36.890889, 0],
  [-4.187631, 36.902657, 0],
  [-4.180445, 36.903106, 0],
  [-4.17766, 36.887565, 0],
  [-4.166611, 36.876336, 0],
  [-4.173977, 36.884062, 0],
  [-4.180086, 36.866904, 0],
  [-4.185475, 36.907688, 0],
  [-4.143704, 36.860257, 0],
  [-4.184936, 36.899962, 0],
  [-4.174336, 36.877055, 0],
  [-4.16724, 36.860077, 0],
  [-4.163107, 36.869869, 1],
  [-4.165353, 36.864658, 1],
  [-4.16149, 36.868521, 1],
  [-4.168138, 36.873821, 1],
  [-4.168497, 36.873013, 1],
  [-4.16733, 36.871665, 1],
  [-4.162928, 36.861874, 1],
  [-4.168677, 36.868521, 1],
  [-4.165802, 36.865108, 1],
  [-4.172001, 36.874989, 1],
  [-4.171911, 36.878852, 1],
  [-4.17263, 36.873462, 1],
  [-4.173258, 36.881367, 1],
  [-4.170474, 36.870587, 1],
  [-4.171282, 36.861694, 0],
  [-4.165443, 36.867623, 1],
  [-4.173079, 36.87975, 1],
  [-4.164185, 36.863401, 1],
  [-4.166701, 36.86924, 1],
  [-4.164545, 36.866186, 1],
  [-4.163467, 36.869689, 1],
  [-4.17245, 36.876516, 1],
  [-4.168407, 36.869509, 1],
  [-4.172091, 36.874091, 1],
  [-4.174067, 36.872833, 1],
  [-4.172809, 36.878223, 1],
  [-4.171102, 36.87472, 1],
  [-4.163467, 36.866635, 1],
  [-4.162568, 36.869419, 1],
  [-4.16194, 36.864209, 1],
  [-4.167000, 36.868774, 1]
];
var puntos = ee.FeatureCollection(PUNTOS.map(function (r, i) {
  return ee.Feature(ee.Geometry.Point([r[0], r[1]]), {id: i + 1, clase: r[2],
    grupo: i < 60 ? 'estratificado' : 'adicional_rgb'});
}));
// Contraste puntual original a 10 m del umbral sin máscara JRC ni de nubes.
// No es una validación independiente de toda la serie a 20 m.
var fp = ee.Date.parse('YYYY-MM-dd', FECHA_PUNTOS);
var imgP = S2.filterBounds(aoi).filterDate(fp, fp.advance(1, 'day')).select(BANDAS).mosaic().divide(10000);
var mapaP = imgP.normalizedDifference(['B3', 'B11']).gt(UMBRAL_MNDWI).rename('pred').toByte();
Map.addLayer(imgP.clip(aoi), {bands: ['B4', 'B3', 'B2'], min: 0, max: 0.25}, 'B1. Sentinel-2 color verdadero ' + FECHA_PUNTOS);
Map.addLayer(mapaP.selfMask().clip(aoi), {palette: ['2166ac']}, 'B2. Agua (MNDWI > 0) ' + FECHA_PUNTOS, false);
Map.addLayer(puntos.filter(ee.Filter.eq('clase', 1)), {color: '00ffff'}, 'B3. Puntos de referencia: agua');
Map.addLayer(puntos.filter(ee.Filter.eq('clase', 0)), {color: 'ff8800'}, 'B4. Puntos de referencia: no agua');

var muestras = mapaP.sampleRegions({collection: puntos, properties: ['id', 'clase', 'grupo'], scale: 10, geometries: true});
var base = muestras.filter(ee.Filter.eq('grupo', 'estratificado'));
var matrizBase = base.errorMatrix('clase', 'pred', [0, 1]);
print('B. Muestra estratificada original (referencia × mapa):', matrizBase);
print('B. Original: n, exactitud y kappa', base.size(), matrizBase.accuracy(), matrizBase.kappa());
print('B. Punto dirigido 61: referencia y predicción',
  muestras.filter(ee.Filter.eq('id', 61)).select(['id', 'clase', 'pred']));
var matriz = muestras.errorMatrix('clase', 'pred', [0, 1]);
print('B. Muestra ampliada: matriz de confusión (filas = referencia, columnas = mapa; 0 = no agua, 1 = agua):', matriz);
ee.Dictionary({oa: matriz.accuracy(), k: matriz.kappa(), tabla: matriz.array(),
  n: muestras.size()}).evaluate(function (d, error) {
  if (error) { print('B. Error:', error); return; }
  if (d.n !== PUNTOS.length) { print('B. Atención: faltan muestras con datos válidos.'); }
  var m = d.tabla;
  print('B. Puntos: ' + d.n + ' · Aciertos: ' + (m[0][0] + m[1][1]) +
    ' · Exactitud en la muestra = ' + (100 * d.oa).toFixed(1) + ' % · Kappa = ' + d.k.toFixed(3));
  [0, 1].forEach(function (i) {
    var productor = m[i][i] / (m[i][0] + m[i][1]);
    var usuario = m[i][i] / (m[0][i] + m[1][i]);
    print('B. ' + (i ? 'Agua' : 'No agua') + ' · Productor = ' + (100 * productor).toFixed(1) +
      ' % · Usuario = ' + (100 * usuario).toFixed(1) + ' %');
  });
});
var errores = muestras.map(function (f) {
  return f.set('error', ee.Number(f.get('clase')).neq(ee.Number(f.get('pred'))));
}).filter(ee.Filter.eq('error', 1));
print('B. Puntos mal clasificados (ver en el mapa con el Inspector):', errores);

// Círculo de localización, sin modificar la predicción ni la referencia.
var borde = errores.map(function (f) { return f.buffer(130); });
Map.addLayer(ee.Image().byte().paint(borde, 1, 2).selfMask(),
  {palette: ['ffffff']}, 'B5. Círculo: discrepancia de clasificación');
