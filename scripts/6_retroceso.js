/*******************************************************************************
 * APAIT · Grupo F · La Viñuela
 * 06 · RETROCESO DEL AGUA ENTRE DOS VERANOS (15 de agosto – 14 de septiembre)
 *
 * Comparación independiente de las medias anuales de 3_serie_agua.js.
 * Los dos compuestos usan las mismas ventanas y la máscara de 1_datos.js.
 ******************************************************************************/

var aoi = ee.Geometry.Rectangle([-4.20, 36.84, -4.12, 36.92]);
var PRE  = ['2018-08-15', '2018-09-15'];  // fecha final excluida
var POST = ['2023-08-15', '2023-09-15'];
var S2 = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED').filterBounds(aoi);
var CS = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');
var zona = ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('max_extent')
  .clip(aoi).selfMask();
var CRS = 'EPSG:32630';  // WGS84 / UTM 30N: misma rejilla de 20 m en ambas fechas
var ESCALA = 20;
var UMBRAL_CS = 0.60;
var UMBRAL_MNDWI = 0;

function verano(fechas) {
  var escenas = S2.filterDate(fechas[0], fechas[1]);
  print('Escenas de ' + fechas[0].slice(0, 4) + ':', escenas.size());
  return escenas.linkCollection(CS, ['cs_cdf']).map(function (img) {
    var reflectancia = img.select(['B2', 'B3', 'B4', 'B11']).divide(10000);
    // Un mismo píxel debe tener verde y SWIR válidos en la escena.
    var valido = reflectancia.select(['B3', 'B11']).mask().reduce(ee.Reducer.min());
    return reflectancia.updateMask(img.select('cs_cdf').gte(UMBRAL_CS).and(valido));
  }).median().clip(aoi);
}

var pre = verano(PRE);
var post = verano(POST);
// Índice de las medianas de reflectancia, no mediana de los índices diarios.
var m18 = pre.normalizedDifference(['B3', 'B11']).rename('MNDWI');
var m23 = post.normalizedDifference(['B3', 'B11']).rename('MNDWI');
var comun = m18.mask().and(m23.mask()).updateMask(zona);
var a = m18.gt(UMBRAL_MNDWI).updateMask(comun);
var b = m23.gt(UMBRAL_MNDWI).updateMask(comun);
var ambas = a.and(b);
var perdida = a.and(b.not());
var ganancia = a.not().and(b);
// 0 = sin agua en ambas; 1 = agua en ambas; 2 = solo 2018; 3 = solo 2023.
// Fuera de la máscara común no se asigna ninguna clase.
var clases = ambas.add(perdida.multiply(2)).add(ganancia.multiply(3))
  .rename('clase').toByte();

// Área de cada clase, huella y cobertura sobre una sola rejilla.
var ha = ee.Image.pixelArea().divide(10000);
var areas = ee.Image.cat([
  ha.updateMask(zona).rename('jrc_ha'),
  ha.updateMask(comun).rename('comun_ha'),
  ha.multiply(a).rename('agua_2018_ha'),
  ha.multiply(b).rename('agua_2023_ha'),
  ha.multiply(ambas).rename('ambas_ha'),
  ha.multiply(perdida).rename('solo_2018_ha'),
  ha.multiply(ganancia).rename('solo_2023_ha')
]).reduceRegion({reducer: ee.Reducer.sum(), geometry: aoi, crs: CRS,
  scale: ESCALA, maxPixels: 1e8});

areas.evaluate(function (r, error) {
  if (error || !r || !r.agua_2018_ha || !r.comun_ha) {
    print('Sin resultado válido:', error || r); return;
  }
  r.cobertura_pct = 100 * r.comun_ha / r.jrc_ha;
  r.cambio_neto_ha = r.agua_2023_ha - r.agua_2018_ha;
  r.cambio_pct = 100 * r.cambio_neto_ha / r.agua_2018_ha;
  print('Huella JRC: ' + r.jrc_ha.toFixed(2) + ' ha · Área comparable: ' +
    r.comun_ha.toFixed(2) + ' ha (' + r.cobertura_pct.toFixed(2) + ' %)');
  print('2018: ' + r.agua_2018_ha.toFixed(2) + ' ha · 2023: ' + r.agua_2023_ha.toFixed(2) + ' ha');
  print('Ambas: ' + r.ambas_ha.toFixed(2) + ' ha · Solo 2018: ' +
    r.solo_2018_ha.toFixed(2) + ' ha · Solo 2023: ' + r.solo_2023_ha.toFixed(2) + ' ha');
  print('Cambio neto: ' + r.cambio_neto_ha.toFixed(2) + ' ha (' + r.cambio_pct.toFixed(2) + ' %)');
  print('Valores para reproducir el balance:', JSON.stringify(r));
});

Map.setCenter(-4.165, 36.882, 13);
Map.setOptions('SATELLITE');
var rgb = {bands: ['B4', 'B3', 'B2'], min: 0, max: 0.3};
var indice = {min: -0.6, max: 0.6, palette: ['96480d', 'f7f7f7', '115690']};
var paleta = ['1565c0', 'ef8a17', '00a88d'];
Map.addLayer(pre, rgb, '1a. Color natural 2018', false);
Map.addLayer(post, rgb, '1b. Color natural 2023', false);
Map.addLayer(m18, indice, '2a. MNDWI 2018', false);
Map.addLayer(m23, indice, '2b. MNDWI 2023', false);
Map.addLayer(comun.selfMask(), {palette: ['ffffaa']}, '3. Área observable en ambos veranos', false);
Map.addLayer(post.select('B4'), {min: 0, max: 0.28}, '4. Fondo gris de 2023');
Map.addLayer(clases.selfMask().reproject({crs: CRS, scale: ESCALA}),
  {min: 1, max: 3, palette: paleta}, '5. Agua en ambos veranos, solo en 2018 o solo en 2023');

var leyenda = ui.Panel({style: {position: 'bottom-left', padding: '6px 9px'}});
leyenda.add(ui.Label('15 ago – 14 sep · MNDWI > 0', {fontWeight: 'bold', margin: '0 0 4px 0'}));
['Agua en ambos veranos', 'Solo en 2018', 'Solo en 2023'].forEach(function (nombre, i) {
  leyenda.add(ui.Panel([
    ui.Label('', {backgroundColor: '#' + paleta[i], padding: '7px', margin: '1px 5px 2px 0'}),
    ui.Label(nombre, {margin: '0 0 2px 0'})
  ], ui.Panel.Layout.flow('horizontal')));
});
Map.add(leyenda);
