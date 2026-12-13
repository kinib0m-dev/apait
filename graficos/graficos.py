"""Gráficos de la presentación a partir de los datos exportados por los scripts de GEE.

Uso: python graficos.py
"""
import csv
import json
import math
from datetime import date
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.dates as mdates
import matplotlib.pyplot as plt

RAIZ = Path(__file__).resolve().parent.parent
DATOS = RAIZ / "datos"
FIGURAS = RAIZ / "figuras"

AZUL = "#257de0"
NARANJA = "#f47230"
TEXTO = "#191919"
GRIS = "#666666"

plt.rcParams.update({
    "font.family": "DejaVu Sans",
    "font.size": 11,
    "axes.edgecolor": "#bbbbbb",
    "axes.labelcolor": TEXTO,
    "axes.spines.top": False,
    "axes.spines.right": False,
    "xtick.color": GRIS,
    "ytick.color": GRIS,
})


def leer_csv(nombre):
    with open(DATOS / nombre, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def preparar(ax, titulo):
    ax.set_title(titulo, loc="left", fontsize=11.5, color=TEXTO)
    ax.grid(axis="y", color="#eeeeee")
    ax.set_axisbelow(True)


def guardar(fig, nombre, pie):
    fig.text(0.01, 0.01, pie, fontsize=8, color=GRIS)
    fig.tight_layout(rect=(0, 0.04, 1, 1))
    fig.savefig(FIGURAS / nombre)
    plt.close(fig)


def pearson(x, y):
    mx, my = sum(x) / len(x), sum(y) / len(y)
    cov = sum((a - mx) * (b - my) for a, b in zip(x, y))
    return cov / math.sqrt(sum((a - mx) ** 2 for a in x) * sum((b - my) ** 2 for b in y))


def recta(x, y):
    """Pendiente y ordenada de la recta de mínimos cuadrados."""
    mx, my = sum(x) / len(x), sum(y) / len(y)
    pendiente = sum((a - mx) * (b - my) for a, b in zip(x, y)) / sum((a - mx) ** 2 for a in x)
    return pendiente, my - pendiente * mx


# Serie temporal (3_serie_agua.js)
serie = leer_csv("serie_agua_vinuela.csv")
fechas = [date.fromisoformat(r["fecha"]) for r in serie]
ha = [float(r["ha_agua"]) for r in serie]
i_max = ha.index(max(ha))
i_min = ha.index(min(ha))

fig, ax = plt.subplots(figsize=(11, 4.6), dpi=200)
ax.plot(fechas, ha, color=AZUL, lw=1.6)
ax.scatter(fechas, ha, s=8, color=AZUL, zorder=3)
ax.axhline(545.4, color=GRIS, lw=1, ls="--")
ax.text(fechas[0], 552, "Embalse lleno (extensión máxima JRC): 545 ha", color=GRIS, fontsize=9)
for i, etiqueta, desplazamiento in [(i_max, "Máximo", -70), (i_min, "Mínimo", 60)]:
    texto = f"{etiqueta} {fechas[i]:%d/%m/%Y}\n{ha[i]:.0f} ha"
    ax.scatter([fechas[i]], [ha[i]], s=60, color=AZUL, edgecolor="white", lw=2, zorder=4)
    ax.annotate(texto, (fechas[i], ha[i]), xytext=(0, desplazamiento), textcoords="offset points",
                ha="center", fontsize=9.5, color=TEXTO,
                arrowprops=dict(arrowstyle="-", color=GRIS, lw=0.8))
ax.set_ylim(0, 600)
ax.set_ylabel("Superficie de agua (ha)")
ax.xaxis.set_major_locator(mdates.YearLocator())
ax.xaxis.set_major_formatter(mdates.DateFormatter("%Y"))
preparar(ax, f"Superficie de agua · Sentinel-2 L2A · 2018-2026 ({len(ha)} fechas)")
guardar(fig, "serie_agua.png", "Fuente: Copernicus Sentinel-2 L2A, Cloud Score+ y JRC GSW vía GEE · scripts/3_serie_agua.js")

# Media anual (3_serie_agua.js)
anios = sorted({f.year for f in fechas})
medias = []
for anio in anios:
    valores = [v for f, v in zip(fechas, ha) if f.year == anio]
    medias.append(sum(valores) / len(valores))

fig, ax = plt.subplots(figsize=(7.5, 4.2), dpi=200)
barras = ax.bar([str(a) for a in anios], medias, color=AZUL, width=0.62)
for barra, media in zip(barras, medias):
    ax.text(barra.get_x() + barra.get_width() / 2, media + 8, f"{media:.0f}", ha="center", fontsize=9)
ax.set_ylim(0, 560)
ax.set_ylabel("Superficie media (ha)")
preparar(ax, "Superficie media anual · Sentinel-2 L2A · 2018-2026")
guardar(fig, "resumen_anual.png", "2026 hasta el 30/11 · scripts/3_serie_agua.js")

# Superficie frente a volumen oficial (5_validacion.js)
pares = [r for r in leer_csv("volumen_oficial.csv") if r["ha_agua_s2"]]
superficie = [float(r["ha_agua_s2"]) for r in pares]
volumen = [float(r["hm3"]) for r in pares]
r = pearson(superficie, volumen)
# Ajuste potencial V = a·S^b, que es una recta en logaritmos
b, log_a = recta([math.log(s) for s in superficie], [math.log(v) for v in volumen])
curva_s = [100 + 4.5 * i for i in range(100)]

fig, ax = plt.subplots(figsize=(7.5, 4.6), dpi=200)
ax.scatter(superficie, volumen, s=55, color=AZUL, edgecolor="white", lw=1.5, zorder=3)
ax.plot(curva_s, [math.exp(log_a) * s ** b for s in curva_s], color=NARANJA, lw=2)
ax.text(330, 25, f"Ajuste potencial: V ∝ S$^{{{b:.2f}}}$\nr = {r:.3f} (R² = {r * r:.3f})\nn = {len(pares)} pares",
        fontsize=9.5, color=TEXTO)
ax.set_xlim(90, 560)
ax.set_ylim(0, 170)
ax.set_xlabel("Superficie de agua Sentinel-2 (ha)")
ax.set_ylabel("Volumen oficial (hm³)")
preparar(ax, "Superficie Sentinel-2 frente a volumen oficial · 2018-2026")
ax.grid(color="#eeeeee")
guardar(fig, "superficie_volumen.png", "Volumen: Junta de Andalucía y MITECO vía prensa y embalses.net · scripts/5_validacion.js")

# Histogramas de MNDWI y umbrales (2_otsu.js)
with open(DATOS / "histogramas_mndwi.json", encoding="utf-8") as f:
    histogramas = json.load(f)
centros = [-0.99 + 0.02 * i for i in range(100)]
casos = [("2026-06-06", -0.045, "Embalse alto", 0.03),
         ("2024-01-08", 0.195, "Embalse en el mínimo", 0.62)]

fig, axs = plt.subplots(1, 2, figsize=(11, 3.9), dpi=200)
for ax, (fecha, otsu, nombre, x_texto) in zip(axs, casos):
    ax.bar(centros, histogramas[fecha], width=0.018, color=AZUL)
    ax.axvline(0, color=TEXTO, lw=1.5, ls="--")
    ax.axvline(otsu, color=NARANJA, lw=2)
    ax.text(x_texto, 0.95, f"{nombre}\nBibliografía: 0 (negro)\nOtsu: {otsu:+.3f} (naranja)",
            transform=ax.transAxes, va="top", fontsize=9,
            bbox=dict(fc="white", ec="none", alpha=0.9))
    ax.set_xlim(-1.05, 1.05)
    ax.set_xlabel("MNDWI = (B3 − B11) / (B3 + B11)")
    ax.set_ylabel("Píxeles de 20 m")
    preparar(ax, f"MNDWI · Sentinel-2 L2A · {date.fromisoformat(fecha):%d/%m/%Y}")
guardar(fig, "histogramas_otsu.png", "Región: extensión máxima JRC + 300 m · scripts/2_otsu.js")

print(f"{len(ha)} fechas · máximo {fechas[i_max]} {ha[i_max]:.1f} ha · mínimo {fechas[i_min]} {ha[i_min]:.1f} ha"
      f" · r {r:.3f} · b {b:.2f}")
