# APAIT 2026–27; Grupo F

**Embalse de La Viñuela (Málaga): sequía 2018–2024 y recuperación hasta 2026**

Pregunta: ¿cómo evolucionó la superficie de agua de La Viñuela entre 2018 y su mínimo histórico, y cuánto recuperó después?

| Resultado principal | Valor | Script |
| --- | --- | --- |
| Superficie de agua en el mínimo (08/01/2024) | **117,2 ha** | `3`, `4` |
| Superficie de agua en el máximo de la serie (06/06/2026) | **529,8 ha** | `3`, `4` |
| Mínimo respecto al máximo | **22,1 %** | `3`, `4` |
| Superficie que quedó al descubierto en el mínimo | **412,6 ha** (77,9 % del máximo) | `4` |
| Extensión máxima histórica JRC (embalse lleno) | 545,4 ha (a 20 m) · 546,1 ha (a 30 m) | `3`/`4` · `1` |
| Correlación superficie S2 – volumen oficial (18 fechas) | r = 0,989 · R² = 0,978 · V ∝ S^1,71 | `5` |
| Puntos fotointerpretados (n = 60) | exactitud global 98,3 % · kappa 0,967 | `5` |

## Cómo reproducirlo

1. Abrir [Code Editor de Earth Engine](https://code.earthengine.google.com/).
2. Crear un script nuevo por archivo, pegar el contenido completo y pulsad **Run**, **en este orden**:

| Orden | Script | Qué hace |
| --- | --- | --- | --- |
| 1 | `scripts/1_datos.js` | AOI, extensión máxima JRC, nº de escenas y teselas, composites de agosto 2018 y 2023 |
| 2 | `scripts/2_otsu.js` | Histogramas de MNDWI en una fecha alta y otra baja, umbral de Otsu frente al de la bibliografía (0) | 
| 3 | `scripts/3_serie_agua.js` | Serie 2018–2026 de superficie de agua, filtro de nubes y de valores atípicos, resumen anual, máximo y mínimo, frecuencia de agua, exportación CSV |
| 4 | `scripts/4_mapa_final.js` | Agua en el mínimo y zona al descubierto, superficies, mapa final con leyenda |
| 5 | `scripts/5_validacion.js` | (A) superficie S2 frente a volumen oficial; (B) matriz de confusión con 60 puntos fotointerpretados |

Los parámetros de `2` (fechas) y de `4` (fechas de máximo y mínimo) son las salidas de `3`, escritas en la cabecera de cada script. El umbral usado en `3`–`5` es **MNDWI > 0**: los dos umbrales de Otsu (−0,045 con el embalse alto y +0,195 con el embalse bajo) quedan a ambos lados de 0, y la superficie cambia menos de un 4 % entre ellos (529,8 frente a 534,2 ha en el alto; 117,2 frente a 112,5 ha en el bajo).

### Parámetros comunes

| Parámetro | Valor |
| --- | --- |
| AOI | `ee.Geometry.Rectangle([-4.20, 36.84, -4.12, 36.92])` (WGS84) |
| Zona de análisis | `JRC/GSW1_4/GlobalSurfaceWater`, banda `max_extent` |
| Periodo | 2018-01-01 a 2026-12-01 |
| Sensor | Sentinel-2 L2A, `COPERNICUS/S2_SR_HARMONIZED` (teselas 30SUF y 30SVF) |
| Máscara de nubes | Cloud Score+ `GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED`, `cs_cdf ≥ 0,60`; escenas con < 70 % de nubes |
| Mosaicos diarios | se unen las escenas del mismo día; solo fechas con > 95 % de la zona sin nubes |
| Índice | MNDWI = (B3 − B11) / (B3 + B11), umbral 0 |
| Filtro de atípicos | se descarta una fecha si se aleja > 15 % de la mediana de las fechas válidas en ±20 días |
| Escala | 20 m |

Cifras de la cadena de datos (salen en la consola de `1` y `3`): 1 412 escenas en el periodo, 1 134 con < 70 % de nubes, 597 días con imagen y Cloud Score+, 389 fechas válidas, 8 descartadas por atípicas (2024-04-22, 2025-04-09, 2025-06-21, 2026-04-22, 2026-05-22, 2026-06-13, 2026-07-23, 2026-11-20) y **381 fechas en la serie final**.

## Qué script genera cada figura y cifra de la presentación

| Diapositiva | Figura / cifra | Archivo | Generado por |
| --- | --- | --- | --- |
| 1 · Evento | Mapa de situación | `figuras/situacion.png` | Miniatura GEE (mediana S2 jun–sep 2023) con el AOI de `1` · `graficos/mapas_thumbnails.py` |
| 1 · Evento | Composites 2018 / 2023 | `figuras/pre_post_2018_2023.png` | `scripts/1_datos.js`, capas 3a y 3b |
| 2 · Datos | 1 412 / 1 134 / 597 / 389 / 381 | — | Consola de `1` y `3` |
| 3 · Método | Histogramas y umbrales | `figuras/histogramas_otsu.png` | `scripts/2_otsu.js` (datos en `datos/histogramas_mndwi.json`) · `graficos/graficos.py` |
| 4 · Resultados | Serie temporal | `figuras/serie_agua.png` | `scripts/3_serie_agua.js` → `datos/serie_agua_vinuela.csv` · `graficos/graficos.py` |
| 4 · Resultados | Media anual | `figuras/resumen_anual.png` | `scripts/3_serie_agua.js` (resumen anual) · `graficos/graficos.py` |
| 4 · Resultados | Máximo y mínimo en color verdadero | `figuras/maximo_minimo.png` | `scripts/3_serie_agua.js`, capas 5a y 5b |
| 4 · Resultados | Mapa final: 117,2 / 412,6 ha | `figuras/mapa_final.png` | `scripts/4_mapa_final.js`, capa 1b |
| 4 · Resultados | Frecuencia de agua | `figuras/frecuencia.png` | `scripts/3_serie_agua.js`, capa 6 |
| 5 · Validación | Superficie frente a volumen, r y R² | `figuras/superficie_volumen.png` | `scripts/5_validacion.js` (parte A) → `datos/volumen_oficial.csv` |
| 5 · Validación | Puntos y matriz de confusión | `figuras/validacion_puntos.png` | `scripts/5_validacion.js` (parte B) |

Los mapas de las figuras son miniaturas (`getThumbURL`) de las mismas capas, con la misma fecha, umbral y paleta que los scripts. Están guardadas en `datos/miniaturas/`, y `graficos/mapas_thumbnails.py` les añade título, leyenda, escala y norte. Los gráficos se dibujan con `graficos/graficos.py` (Python 3 + matplotlib) a partir de los CSV de `datos/`.

## Datos propios (exportados al repositorio)

No se usan assets de GEE: todo lo propio está dentro de los scripts y en `datos/`.

- **Puntos de validación**: 60 puntos (30 por clase del mapa, muestreo estratificado con semilla 42 en la zona JRC + 300 m). La clase de referencia se asignó por fotointerpretación de la imagen Sentinel-2 en color verdadero del 08/01/2024, en orden aleatorio y sin ver el mapa. Están escritos en `scripts/5_validacion.js` (`PUNTOS`) y en `datos/puntos_validacion.csv`.
- **Volumen oficial**: 19 fechas con el volumen embalsado (hm³) publicado por la Junta de Andalucía / MITECO, tomadas de prensa y de embalses.net (`datos/volumen_oficial.csv`, con la fuente de cada fila). 18 tienen una fecha de la serie Sentinel-2 a ±10 días; esa fecha está escrita en `scripts/5_validacion.js`. Capacidad: 165 hm³.

## Fuentes

- Copernicus Sentinel-2 L2A (ESA), vía Google Earth Engine: `COPERNICUS/S2_SR_HARMONIZED`.
- Pasquarella, V. J. et al. (2023). *Comprehensive quality assessment of optical satellite imagery using weakly supervised video learning* (Cloud Score+). CVPR Workshops. `GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED`.
- Pekel, J.-F. et al. (2016). *High-resolution mapping of global surface water and its long-term changes*. Nature 540, 418–422. `JRC/GSW1_4/GlobalSurfaceWater`.
- Xu, H. (2006). *Modification of normalised difference water index (NDWI) to enhance open water features in remotely sensed imagery*. International Journal of Remote Sensing 27(14), 3025–3033.
- Otsu, N. (1979). *A threshold selection method from gray-level histograms*. IEEE Trans. SMC 9(1), 62–66.
- Volumen embalsado: embalses.net (La Viñuela, ficha 883; datos del MITECO), AxarquíaPlus (25/10/2021, 29/01/2022, 07/08/2022, 01/02/2025, 14/03/2026), Euro Weekly News (23/12/2019, 02/01/2024), El Español (27/02/2026, 24/04/2026), snowy.es. Ficha del embalse: capacidad 165 hm³, superficie 565 ha (embalses.net, iagua.es).
- Scripts base del curso: repositorio APAIT_2026 (`sesion_2b.js`, `sesion_2c.js`, `sesion_3_1.js`, `sesion_3_3.js`, `sesion_3_4.js`).
