# La Viñuela: sequía y recuperación de la lámina de agua

**APAIT 2026–27 · Grupo F · Zehang Mao y Diego García**  
[Presentación](APAIT_GrupoF.pptx) · [Repositorio](https://github.com/kinib0m-dev/apait) · [Earth Engine](https://code.earthengine.google.com/)

¿Cuánta superficie de agua perdió el embalse de La Viñuela (Axarquía, Málaga) entre 2018 y 2023 y qué ocurrió después? La media de las observaciones válidas pasó de **304,7 a 131,9 ha (−56,7 %)**. La serie ampliada hasta noviembre de 2026 sitúa su mínimo el **08/01/2024 (117,2 ha)** y su máximo posterior el **06/06/2026 (529,8 ha)**. Son extremos de las fechas observadas, no récords históricos ni medidas de volumen.

La comparación de las mismas semanas de verano da un resultado coherente: **305,8 ha en 2018 y 125,6 ha en 2023 (−58,9 %)**. La primera cifra de cambio compara medias anuales; la segunda compara dos mapas de verano. Medimos la respuesta del embalse durante la sequía, no el déficit meteorológico ni el efecto aislado de la falta de lluvia.

![Superficie de agua en las 381 fechas válidas](figuras/capturas_gee/serie_381.png)

## Reproducción en Earth Engine

Con acceso a Earth Engine y un proyecto habilitado, abrir el **Code Editor**. Copiar **un archivo completo por pestaña** y pulsar **Run**. No hacen falta imports manuales, assets privados ni leer ficheros locales en Earth Engine. Se recomienda el siguiente orden para comprobar las fechas antes de comparar los extremos:

1. [1_datos.js](scripts/1_datos.js): AOI, huella histórica JRC, escenas y composiciones RGB. Activar las capas 3a y 3b por separado. Para la vista regional, activar las capas 4 y alejar el mapa.
2. [3_serie_agua.js](scripts/3_serie_agua.js): serie diaria, filtros, medias, extremos y mapa de frecuencia. Ver la consola y esperar a que terminen las reducciones. **Tasks → serie_agua_vinuela → Run** es opcional; guarda en Drive/APAIT las **381 filas finales**, por fecha, con columnas `fecha,ha_agua`. No se exportan los ocho descartes.
3. [2_otsu.js](scripts/2_otsu.js): sensibilidad del umbral en las dos fechas extremas de 3. La consola imprime los umbrales, las hectáreas y los 100 recuentos por fecha para el gráfico.
4. [4_mapa_final.js](scripts/4_mapa_final.js): áreas, diferencia neta y cambio sobre píxeles válidos ambas fechas. La capa 1b muestra el mapa; el GeoTIFF es opcional.
5. [5_validacion.js](scripts/5_validacion.js): A calcula correlación y ajuste sobre las 18 parejas de la serie incluida; B clasifica los 60 puntos originales y el control adicional, mostrando los dos resultados por separado. Para recalcular las áreas directamente a partir de píxeles, cambiar `LOTE_PIXELES = 0` por **1, 2, …, 6**, una ejecución por lote de tres fechas. Cada línea compara el área recién medida con la entregada. Por defecto no se lanzan esas 18 reducciones adicionales.
6. [6_retroceso.js](scripts/6_retroceso.js): dos veranos en la misma rejilla de 20 m. Las capas 1a/1b muestran el color natural, 2a/2b el MNDWI, 3 la cobertura común y 5 el cambio sobre el fondo gris de 2023. La última línea de consola da el [balance sin redondear](datos/retroceso_2018_2023.json).

Los scripts son independientes. Las fechas extremas de 3 están escritas en 2 y 4. Si se cambia el periodo o el umbral, hay que revisar esas fechas y regenerar las parejas de validación. Las colecciones públicas pueden actualizarse; los CSV conservan la serie empleada en las diapositivas.

## Datos y geometrías incluidos

El rectángulo de estudio está en la variable `aoi` de los seis scripts. El mapa regional usa además `contexto` en el script 1. El perímetro histórico se obtiene de la banda pública `max_extent` de JRC; no se necesita un polígono privado. Las fechas finales de `filterDate` son **exclusivas**: por ejemplo, el 15 de septiembre como límite incluye hasta el día 14.

Los [61 puntos](datos/puntos_validacion.csv) están también en `PUNTOS` del script 5. La [serie de superficies](datos/serie_agua_vinuela.csv) y los [volúmenes con su fuente](datos/volumen_oficial.csv) permiten reconstruir las parejas de la parte A sin una cuenta del grupo. Para comprobar la selección, buscar en la serie la fecha más próxima a cada registro de volumen y excluir las distancias superiores a diez días. El script 5 usa las parejas seleccionadas; [verificar.py](graficos/verificar.py) comprueba el cruce.

## Correspondencia entre las nueve diapositivas, las figuras y las cifras

Las imágenes y los dos gráficos de la presentación son **capturas del Code Editor de Google Earth Engine**, guardadas en [`figuras/capturas_gee/`](figuras/capturas_gee/). Se conserva la atribución visible de los mapas. Las capas Sentinel-2 muestran las fechas indicadas; lo que queda fuera de su recorte es el mapa base contextual de Google, sin valor para el cálculo. Las otras figuras de `figuras/` son material complementario reproducible, no las imágenes incrustadas en la presentación.

| Pág. | Material presentado | Cómo comprobarlo |
| --- | --- | --- |
| 1 | [Verano de 2018](figuras/capturas_gee/verano_2018.png) y [verano de 2023](figuras/capturas_gee/verano_2023.png) | 1, capas 3a/3b: medianas RGB del 15 de agosto al 14 de septiembre, 12 escenas por ventana. Las dos vistas tienen el mismo encuadre y escala. |
| 2 | [Localización del AOI](figuras/capturas_gee/localizacion.png) y tabla de las medias de 2018 y 2023 | 1, capas 0 y 4, contexto de junio a septiembre de 2023. 3, apartado 4: 304,7 ha en 2018 (32 fechas) y 131,9 ha en 2023 (42 fechas); 100 × (media 2023 / media 2018 − 1) = −56,7 %. Apartado 8: −56,0 % al dar el mismo peso a cada mes común, redondeando directamente a una décima. |
| 3 | Criterios de selección, MNDWI y tabla de sensibilidad a Otsu | 1 y 3, consola de recuentos. 2, líneas ALTO/BAJO. [Frecuencias originales de los histogramas](datos/histogramas_mndwi.json) como dato complementario. |
| 4 | [Retroceso entre veranos](figuras/capturas_gee/retroceso_2018_2023.png) | 6, capa 5 y consola: 180,2 ha menos entre los compuestos de 2018 y 2023. [Balance de áreas](datos/retroceso_2018_2023.json). |
| 5 | [Serie de 381 fechas](figuras/capturas_gee/serie_381.png), mínimo, máximo y recuperación | 1, apartado 2: 1 412 escenas. 3, apartados 2–3: 1 134 escenas, 597 días, 389 válidos antes de retirar 8 atípicos. Gráfico y extremos: 3, apartados 4–5 · [serie CSV](datos/serie_agua_vinuela.csv). El mínimo es el 22,1 % del máximo. En 2026 hay 45 fechas hasta noviembre; media 491,2 ha. |
| 6 | [Mínimo de 2024](figuras/capturas_gee/minimo_2024-01-08.png), [máximo de 2026](figuras/capturas_gee/maximo_2026-06-06.png) y [mapa de cambio](figuras/capturas_gee/cambio_2024_2026.png) | 3, capas RGB 5b y 5a. 4, capa 1b y consola: diferencia neta de +412,6 ha; ganancia espacial 412,60 ha y pérdida 0,03 ha en píxeles comunes. |
| 7 | [Puntos de referencia](figuras/capturas_gee/puntos_2024-01-08.png) y matriz de confusión | 5, parte B · [coordenadas y clases](datos/puntos_validacion.csv). Filas de referencia, columnas del mapa: no agua [30, 1], agua [0, 30]. [Control 61 antes de clasificar](figuras/capturas_gee/referencia_punto_61.png). |
| 8 | [Superficie y volumen](figuras/capturas_gee/volumen_18_pares.png), correlación y conclusión | 5, parte A · [volúmenes, fuentes y parejas](datos/volumen_oficial.csv). 18 de 19 pares dentro de ±10 días; el 05/02/2026 queda a 11 días. Con los 18 admitidos, r = 0,989 y R² lineal = 0,979. |
| 9 | Conclusiones y preguntas | Se repite el [mapa de la página 4](figuras/capturas_gee/retroceso_2018_2023.png) del script 6, capa 5. El −56,7 % procede del resumen anual del script 3, apartado 4 (pág. 2); la pérdida de 180,2 ha, del balance de verano del script 6 (pág. 4). |

Las referencias bibliográficas y las fuentes de los datos se recogen en [Fuentes](#fuentes).

## Veranos comparables y control de la estacionalidad

La imagen RGB localiza la orilla. Para separar el agua de la tierra usamos [MNDWI](https://doi.org/10.1080/01431160600589179): el contraste entre verde e infrarrojo de onda corta favorece la detección del agua abierta y ayuda a reducir la confusión con suelo o vegetación. No equivale a un índice de verdor (NDVI) ni a uno del balance climático regional (SPEI).

**Mapa de verano (script 6).** Para cada año tomamos del 15 de agosto al 14 de septiembre inclusive (12 escenas por ventana). Se enlaza Cloud Score+ por imagen y se exige claridad ≥ 0,60 y datos válidos en B3 y B11. Calculamos primero la mediana de reflectancia de cada banda y luego el MNDWI. No es una media de las superficies diarias. La comparación se hace dentro de la huella JRC donde el índice está disponible en ambos compuestos, sin tratar nubes como suelo. La rejilla UTM 30N (EPSG:32630) de 20 m da 545,93 ha comparables, el 100 % de la huella en esa rejilla. Esto no significa que todas las escenas individuales estén despejadas.

| Clase | Superficie |
| --- | ---: |
| Agua en ambos veranos (azul) | 125,63 ha |
| Solo en 2018 (naranja) | 180,22 ha |
| Solo en 2023 (verde) | 0,00 ha |

El área de 2018 fue 305,84 ha y la de 2023, 125,63 ha. El cambio neto es la ganancia menos la pérdida: **−180,22 ha (−58,92 %)**, calculado antes de redondear. Este contraste es independiente del filtrado temporal del script 3 y no modifica las 381 observaciones.

**Control por meses (script 3, apartado 8).** En marzo de 2018 no hay fechas válidas. Excluimos marzo de ambos años, calculamos la media de cada mes y damos el mismo peso a los once meses comunes. Obtenemos 298,10 ha en 2018 y 131,03 ha en 2023 (−56,05 %). Es una prueba de sensibilidad al reparto de las observaciones, no una sustitución de la media por día válido (−56,7 %).

## De las imágenes a las hectáreas

- **Región:** rectángulo WGS84 `[-4.20, 36.84, -4.12, 36.92]`; dentro de él se usa `max_extent` de [JRC GSW 1.4](https://developers.google.com/earth-engine/datasets/catalog/JRC_GSW1_4_GlobalSurfaceWater). Es la unión histórica del agua detectada en 1984–2021, no el nivel de llenado del embalse. Su área depende de la rejilla: 546,1 ha a 30 m; 545,4 ha a 20 m con la proyección por defecto del script 3. La rejilla UTM explícita del script 6 rasteriza el borde de forma ligeramente distinta. No se contabiliza agua fuera de esa huella.
- **Serie:** [Sentinel-2 L2A armonizado](https://developers.google.com/earth-engine/datasets/catalog/COPERNICUS_S2_SR_HARMONIZED), teselas 30SUF y 30SVF, desde 01/01/2018 hasta 30/11/2026 inclusive. 1 412 escenas → 1 134 con nubosidad inferior al 70 % → 597 días con mosaico y [Cloud Score+](https://developers.google.com/earth-engine/datasets/catalog/GOOGLE_CLOUD_SCORE_PLUS_V1_S2_HARMONIZED) → 389 con cobertura válida superior al 95 % → 381 finales. Umbral de claridad: `cs_cdf ≥ 0,60`.
- **Agua:** MNDWI = (B3 − B11) / (B3 + B11) > 0. Se suma el área de los píxeles de agua a escala de 20 m y se divide entre 10 000. En el mapa de cambio los píxeles sin observación en alguna de las fechas no se interpretan como tierra. La diferencia de áreas y la ganancia espacial coinciden a una décima, pero no son la misma medida.
- **Atípicos:** se excluyen desviaciones absolutas superiores al 15 % de la mediana de días válidos en ±20 días, antes de redondear. Descartes: 22/04/2024; 09/04 y 21/06/2025; 22/04, 22/05, 13/06, 23/07 y 20/11/2026. El filtro puede eliminar cambios reales rápidos. Las medias ponderan cada fecha por igual, no cada mes.
- **Sensibilidad:** los histogramas para el gráfico tienen 100 intervalos fijos entre −1 y 1. Otsu se calcula **por separado** con `ee.Reducer.histogram(255, 0.01)` sobre la región JRC ampliada 300 m. En el mínimo, +0,195 da 112,5 ha (−4,03 % respecto al umbral 0); en el máximo, −0,045 da 534,2 ha (+0,84 %). Los porcentajes usan las áreas sin redondear. Son dos comprobaciones, no una cota de error para toda la serie.
- **Complemento:** [frecuencia de agua](figuras/frecuencia.png), capa 6 de 3. El denominador son las escenas despejadas por píxel, no los 381 días de la serie final.

## Alcance de la validación

**Muestra de clasificación.** La referencia es la fotointerpretación RGB del 08/01/2024. Las filas de la matriz indican la referencia y las columnas el mapa; el orden en ambos ejes es «no agua, agua».

| Conjunto | Referencia: no agua / agua | Aciertos | Exactitud muestral | κ |
| --- | ---: | ---: | ---: | ---: |
| Original, ID 1–60 | 31 / 29 | 59/60 | 98,3 % | 0,967 |
| Ampliado, ID 1–61 | 31 / 30 | 60/61 | 98,4 % | 0,967 |

Los 60 puntos originales se estratificaron por clase del **mapa** (30 por clase, semilla 42; JRC + 300 m). El punto 45 es el único falso positivo. Después se añadió un control **dirigido, no aleatorio**, para disponer de 30 referencias de agua: el [punto 61](figuras/capturas_gee/referencia_punto_61.png), en agua homogénea en el RGB antes de consultar la clasificación, a unos 58 m del punto original más próximo. Sus coordenadas (longitud −4,167000, latitud 36,868774) y su grupo `adicional_rgb` están en el CSV. La clase de referencia y la predicción fueron agua. Este control no cambia la muestra original ni demuestra una mejora del algoritmo.

La prueba del umbral se hizo a 10 m sin las máscaras de nubes y JRC de la serie, con la misma imagen como referencia visual. No prueba la exactitud de todas las fechas ni equivale a una validación independiente de la superficie a 20 m.

**Volumen publicado.** La columna `fuente` identifica la publicación utilizada para cada uno de los 19 registros. Se eligió el día válido más próximo en ±10 días; el 05/02/2026 queda fuera porque el más cercano dista 11 días. Las áreas se cruzan a 0,1 ha, sin redondear a hectáreas enteras. Para S en ha y V en hm³, r² = 0,978541 corresponde al ajuste lineal. Como contraste adicional, la curva potencial V ≈ 0,003645 × S^1,7086 tiene R² = 0,995 **en logaritmos**. La asociación con el volumen respalda la tendencia, pero no convierte las hectáreas en una medición directa de hm³ ni demuestra por sí sola la causa de la sequía.

## Comprobación local y figuras

Desde la raíz, con Python 3.10 o posterior. El primer comando solo usa la biblioteca estándar. Coteja la serie, el control por meses, los emparejamientos, los datos incluidos en el script 5, ambas matrices y las identidades del balance del script 6; no sustituye al cálculo ráster en Earth Engine.

```bash
python -X utf8 graficos/verificar.py
python -m pip install matplotlib Pillow
python graficos/graficos.py
python graficos/mapas_thumbnails.py
```

Los dos últimos programas producen cuatro gráficos y cinco mapas complementarios en `figuras/` a partir de los datos y las [siete miniaturas archivadas](datos/miniaturas/), sin enlaces temporales ni directorios externos. El mapa de validación se copia de la captura original del script 5, sin redibujar los puntos. El encuadre del embalse es más estrecho que el AOI de cálculo. Para cotejar **todas** las fechas y áreas con una nueva exportación de 3 sin sobrescribir el original, conservar los encabezados `fecha,ha_agua` y ejecutar:

```bash
python -X utf8 graficos/verificar.py --exportacion ruta/al/archivo.csv
```

## Fuentes

- Copernicus Sentinel-2 L2A (ESA), vía Google Earth Engine: `COPERNICUS/S2_SR_HARMONIZED`.
- Pasquarella, V. J. et al. (2023). *Comprehensive quality assessment of optical satellite imagery using weakly supervised video learning* (Cloud Score+). CVPR Workshops. `GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED`.
- Pekel, J.-F. et al. (2016). *High-resolution mapping of global surface water and its long-term changes*. Nature 540, 418–422. `JRC/GSW1_4/GlobalSurfaceWater`.
- Xu, H. (2006). *Modification of normalised difference water index (NDWI) to enhance open water features in remotely sensed imagery*. International Journal of Remote Sensing 27(14), 3025–3033.
- Otsu, N. (1979). *A threshold selection method from gray-level histograms*. IEEE Trans. SMC 9(1), 62–66.
- Scripts base del curso: [repositorio APAIT_2026](https://github.com/upm-classes/APAIT_2026) (`sesion_2b.js`, `sesion_2c.js`, `sesion_3_1.js`, `sesion_3_3.js`, `sesion_3_4.js`).

### Volúmenes publicados

El [CSV de volúmenes](datos/volumen_oficial.csv) identifica el medio y la fecha de cada registro. Algunas noticias indican también el nivel de la semana o del año anterior. En esos casos, la fecha de comparación es aproximada y no tiene por qué coincidir con una lectura diaria de la presa. Las fichas semanales cambian con el tiempo; conservamos los valores utilizados en el CSV.

- **Euro Weekly News:** [23/12/2019](https://euroweeklynews.com/2019/12/23/axarquia-news-low-level-in-la-vinuela-reservoir/) y [02/01/2024](https://euroweeklynews.com/2024/01/02/la-vinuela-reservoir-in-axarquia-reaches-record-low/).
- **AxarquíaPlus:** 25/10/2021, [29/01/2022](https://www.axarquiaplus.es/el-embalse-de-la-vinuela-esta-ya-al-15-de-su-capacidad-con-apenas-26-hectometros-cubicos-de-agua-acumulados/), [07/08/2022](https://www.axarquiaplus.es/el-pantano-de-la-vinuela-se-encuentra-ya-al-12-de-capacidad/), 01/02/2025 y [14/03/2026](https://www.axarquiaplus.es/la-axarquia-supera-la-sequia-con-el-sistema-vinuela-en-situacion-de-normalidad/). El último artículo dice «casi 147» hm³; usamos 147 hm³ como aproximación.
- **El Español:** [27/02/2026](https://www.elespanol.com/malaga/20260227/embalse-vinuela-malaga-resucita-supera-capacidad-considerado-muerto/1003744145767_0.amp.html) y [24/04/2026](https://www.elespanol.com/malaga/20260424/embalses-secos-rozar-lleno-junta-entierra-sequia-malaga-pantanos/1003744218764_0.html).
- **Fichas semanales:** [Embalses.net, La Viñuela (883)](https://www.embalses.net/pantano-883-la-vinuela.html) y [Snowy, Viñuela, La](https://snowy.es/embalses/andalucia/vinuela-la).
