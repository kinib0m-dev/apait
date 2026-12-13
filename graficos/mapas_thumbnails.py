"""Mapas complementarios a partir de las miniaturas y la captura de validación de GEE.

Uso: python mapas_thumbnails.py
"""
from shutil import copyfile
import math
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.colors import LinearSegmentedColormap
from matplotlib.patches import Patch, Rectangle
from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
MINIATURAS = RAIZ / "datos" / "miniaturas"
FIGURAS = RAIZ / "figuras"

FIGURAS.mkdir(exist_ok=True)
TEXTO = "#123545"
GRIS = "#666666"
AGUA = "#2166ac"
GANANCIA = "#e08214"
FUENTE = "Fuente: Copernicus Sentinel-2 L2A vía Google Earth Engine"

# Encuadre de las miniaturas del embalse (900 × 819 px)
ANCHO, ALTO = 900, 819
LON_O, LON_E, LAT_S, LAT_N = -4.198, -4.132, 36.852, 36.912
METROS_POR_PIXEL = (LON_E - LON_O) * 111320 * math.cos(math.radians(36.882)) / ANCHO

plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 10})


def a_pixel(lon, lat):
    x = (lon - LON_O) / (LON_E - LON_O) * ANCHO
    y = (LAT_N - lat) / (LAT_N - LAT_S) * ALTO
    return x, y


def norte(ax, x, y):
    ax.annotate("N", xy=(x, y), xytext=(x, y + 60), ha="center", color="white", fontsize=12,
                fontweight="bold", arrowprops=dict(arrowstyle="-|>", color="white", lw=2))


def mapa(ax, miniatura, titulo):
    """Dibuja una miniatura del embalse con escala de 1 km y norte."""
    with Image.open(MINIATURAS / miniatura) as imagen:
        if imagen.size != (ANCHO, ALTO):
            raise ValueError(f"{miniatura}: encuadre inesperado; revisar escala y puntos.")
        # PNG en lon/lat: corregir la escala vertical para que 1 km mida lo mismo en ambos ejes.
        alto_pixel = (LAT_N - LAT_S) * 111320 / ALTO
        ax.imshow(imagen.convert("RGB"), aspect=alto_pixel / METROS_POR_PIXEL)
    km = 1000 / METROS_POR_PIXEL
    ax.add_patch(Rectangle((30, ALTO - 40), km, 10, fc="white", ec="black", lw=0.8))
    ax.text(30 + km / 2, ALTO - 50, "1 km", ha="center", color="white", fontsize=9, fontweight="bold")
    norte(ax, ANCHO - 40, 60)
    ax.set_xticks([])
    ax.set_yticks([])
    ax.set_title(titulo, loc="left", fontsize=10.5, color=TEXTO)


def guardar(fig, nombre, pie):
    fig.text(0.01, 0.01, pie, fontsize=7.1, color=GRIS)
    fig.tight_layout(rect=(0, 0.03, 1, 1))
    fig.savefig(FIGURAS / nombre)
    plt.close(fig)


def pareja(izquierda, derecha, nombre, pie):
    fig, axs = plt.subplots(1, 2, figsize=(10, 5.9), dpi=200)
    mapa(axs[0], *izquierda)
    mapa(axs[1], *derecha)
    guardar(fig, nombre, pie)


# Situacion
fig, ax = plt.subplots(figsize=(9, 6), dpi=200)
ax.imshow(Image.open(MINIATURAS / "situacion.png").convert("RGB"))
ax.set_xticks([])
ax.set_yticks([])
ax.set_title("Situación · Sentinel-2 L2A · jun-sep 2023", loc="left", fontsize=11)
ax.text(330, 95, "Zona de estudio", color="yellow", fontsize=10, fontweight="bold")
ax.text(700, 640, "Mar Mediterráneo", color="white", fontsize=11, style="italic")
ax.text(905, 515, "Vélez-Málaga", color="white", fontsize=9)
ax.text(10, 600, "Málaga", color="white", fontsize=9)
norte(ax, 1060, 40)
guardar(fig, "situacion.png", f"{FUENTE} · Recuadro amarillo: zona de estudio de los scripts")

# Composites de 2018 y 2023 (1_datos.js)
pareja(("pre_2018.png", "2018 · 15 ago – 14 sep · Sentinel-2 L2A"),
       ("post_2023.png", "2023 · 15 ago – 14 sep · Sentinel-2 L2A"),
       "pre_post_2018_2023.png",
       f"{FUENTE} · Mediana del 15/08 al 14/09, color verdadero · scripts/1_datos.js")

# Max y min (3_serie_agua.js)
pareja(("minimo.png", "Mínimo · 08/01/2024 · 117,2 ha"),
       ("maximo.png", "Máximo · 06/06/2026 · 529,8 ha"),
       "maximo_minimo.png",
       f"{FUENTE} · Color verdadero · scripts/3_serie_agua.js")

# Mapa final (4_mapa_final.js)
fig, ax = plt.subplots(figsize=(6.3, 7.6), dpi=200)
mapa(ax, "clases.png", "Ganancia de agua · Enero de 2024 a junio de 2026")
ax.legend(handles=[Patch(color=AGUA, label="Agua el 08/01/2024 (mínimo): 117,2 ha"),
                   Patch(color=GANANCIA, label="Ganancia el 06/06/2026: 412,6 ha")],
          loc="lower left", bbox_to_anchor=(0, 1.055), fontsize=8.5, framealpha=0.92)
guardar(fig, "mapa_final.png", "Sentinel-2 L2A · JRC GSW 1.4 · MNDWI > 0 · scripts/4_mapa_final.js")

# Frecuencia de agua (3_serie_agua.js)
fig, ax = plt.subplots(figsize=(6.3, 7.6), dpi=200)
mapa(ax, "frecuencia.png", "Frecuencia de agua por escena · 2018–2026")
paleta = LinearSegmentedColormap.from_list("frecuencia", ["#ffffcc", "#41b6c4", "#081d58"])
escala = plt.cm.ScalarMappable(cmap=paleta, norm=plt.Normalize(0, 100))
barra = fig.colorbar(escala, ax=ax, fraction=0.035, pad=0.01)
barra.set_label("% de observaciones con agua")
guardar(fig, "frecuencia.png", f"{FUENTE} · Nubes < 70 % · scripts/3_serie_agua.js")

# La captura de validación contiene la atribución, los 61 puntos y el círculo
# calculado por GEE. No se repintan las clases sobre una miniatura aproximada.
captura = FIGURAS / "capturas_gee" / "puntos_2024-01-08.png"
copyfile(captura, FIGURAS / "validacion_puntos.png")

print(f"Cinco mapas y una captura de validación. Escala de las miniaturas: {METROS_POR_PIXEL:.2f} m/px.")
