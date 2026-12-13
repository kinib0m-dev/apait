"""Mapas de la presentación: añade título, leyenda, escala y norte a las miniaturas de GEE.

Uso: python mapas_thumbnails.py
"""
import csv
import math
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.colors import LinearSegmentedColormap
from matplotlib.lines import Line2D
from matplotlib.patches import Patch, Rectangle
from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
MINIATURAS = RAIZ / "datos" / "miniaturas"
FIGURAS = RAIZ / "figuras"

TEXTO = "#191919"
GRIS = "#666666"
AGUA = "#2166ac"
DESCUBIERTO = "#e08214"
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
    ax.imshow(Image.open(MINIATURAS / miniatura).convert("RGB"))
    km = 1000 / METROS_POR_PIXEL
    ax.add_patch(Rectangle((30, ALTO - 40), km, 10, color="white", ec="black", lw=0.8))
    ax.text(30 + km / 2, ALTO - 50, "1 km", ha="center", color="white", fontsize=9, fontweight="bold")
    norte(ax, ANCHO - 40, 60)
    ax.set_xticks([])
    ax.set_yticks([])
    ax.set_title(titulo, loc="left", fontsize=10.5, color=TEXTO)


def guardar(fig, nombre, pie):
    fig.text(0.01, 0.01, pie, fontsize=8, color=GRIS)
    fig.tight_layout(rect=(0, 0.03, 1, 1))
    fig.savefig(FIGURAS / nombre)
    plt.close(fig)


def pareja(izquierda, derecha, nombre, pie):
    fig, axs = plt.subplots(1, 2, figsize=(12, 5.9), dpi=200)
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
pareja(("pre_2018.png", "Agosto 2018 · Sentinel-2 L2A"),
       ("post_2023.png", "Agosto 2023 · Sentinel-2 L2A"),
       "pre_post_2018_2023.png",
       f"{FUENTE} · Mediana del 15/08 al 15/09, color verdadero · scripts/1_datos.js")

# Max y min (3_serie_agua.js)
pareja(("maximo.png", "Máximo · 06/06/2026 · 529,8 ha"),
       ("minimo.png", "Mínimo · 08/01/2024 · 117,2 ha"),
       "maximo_minimo.png",
       f"{FUENTE} · Color verdadero · scripts/3_serie_agua.js")

# Mapa final (4_mapa_final.js)
fig, ax = plt.subplots(figsize=(8.6, 7.6), dpi=200)
mapa(ax, "clases.png", "Zona al descubierto · Sentinel-2 L2A · 2024 frente a 2026")
ax.legend(handles=[Patch(color=AGUA, label="Agua el 08/01/2024 (mínimo): 117,2 ha"),
                   Patch(color=DESCUBIERTO, label="Al descubierto (agua solo el 06/06/2026): 412,6 ha")],
          loc="upper right", fontsize=9, framealpha=0.92)
guardar(fig, "mapa_final.png", f"{FUENTE} y JRC GSW 1.4 · MNDWI > 0 · scripts/4_mapa_final.js")

# Frecuencia de agua (3_serie_agua.js)
fig, ax = plt.subplots(figsize=(8.6, 7.6), dpi=200)
mapa(ax, "frecuencia.png", "Frecuencia de agua · Sentinel-2 L2A · 2018-2026")
paleta = LinearSegmentedColormap.from_list("frecuencia", ["#ffffcc", "#41b6c4", "#081d58"])
escala = plt.cm.ScalarMappable(cmap=paleta, norm=plt.Normalize(0, 100))
barra = fig.colorbar(escala, ax=ax, fraction=0.035, pad=0.01)
barra.set_label("% de observaciones con agua")
guardar(fig, "frecuencia.png", f"{FUENTE} · Escenas con menos del 70 % de nubes · scripts/3_serie_agua.js")

# Puntos de validación (5_validacion.js)
with open(RAIZ / "datos" / "puntos_validacion.csv", encoding="utf-8") as f:
    puntos = list(csv.DictReader(f))

fig, ax = plt.subplots(figsize=(8.6, 7.6), dpi=200)
mapa(ax, "minimo.png", "Puntos de validación · Sentinel-2 L2A · 08/01/2024")
for p in puntos:
    x, y = a_pixel(float(p["lon"]), float(p["lat"]))
    color = "#00e5ff" if p["clase_referencia"] == "1" else "#f47230"
    ax.scatter(x, y, s=34, color=color, edgecolor="black", lw=0.7, zorder=3)
    if p["clase_referencia"] != p["clase_mapa_muestreo"]:
        ax.scatter(x, y, s=220, facecolor="none", edgecolor="red", lw=2, zorder=4)
n_agua = sum(p["clase_referencia"] == "1" for p in puntos)
ax.legend(handles=[Line2D([], [], marker="o", ls="", color="#00e5ff", mec="black", label=f"Agua ({n_agua})"),
                   Line2D([], [], marker="o", ls="", color="#f47230", mec="black",
                          label=f"No agua ({len(puntos) - n_agua})"),
                   Line2D([], [], marker="o", ls="", mfc="none", mec="red", ms=12, label="Error del mapa")],
          loc="upper right", fontsize=9, framealpha=0.92)
guardar(fig, "validacion_puntos.png", f"{FUENTE} · Color verdadero · scripts/5_validacion.js")

print(f"Mapas listos ({METROS_POR_PIXEL:.2f} m por píxel)")
