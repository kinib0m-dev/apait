"""Gráficos reproducibles de la serie, medias, contraste de volumen e histogramas."""
import json
from datetime import date
from statistics import mean, linear_regression

import matplotlib
matplotlib.use("Agg")
import matplotlib.dates as mdates
import matplotlib.pyplot as plt
from matplotlib.ticker import FuncFormatter

from verificar import DATOS, RAIZ, ajuste, cruce, serie_final

FIG = RAIZ / "figuras"
FIG.mkdir(exist_ok=True)
AZUL, NARANJA, TEXTO, GRIS = "#087e92", "#c85826", "#153449", "#4b6471"
plt.rcParams.update({
    "font.family": "DejaVu Sans", "font.size": 10, "text.color": TEXTO,
    "axes.labelcolor": TEXTO, "axes.edgecolor": "#cbd8db", "axes.axisbelow": True,
    "xtick.color": GRIS, "ytick.color": GRIS, "grid.color": "#e4ecee",
    "axes.spines.top": False, "axes.spines.right": False, "axes.spines.left": False,
    "axes.titleweight": "bold", "axes.titlepad": 12,
})


def decimal(valor, n=1):
    return f"{valor:.{n}f}".replace(".", ",")


def guardar(fig, nombre, nota):
    fig.text(0.02, 0.02, nota, fontsize=8, color=GRIS)
    fig.tight_layout(rect=(0.005, 0.045, 0.995, 1))
    fig.savefig(FIG / nombre, dpi=200)
    plt.close(fig)


serie = serie_final()
x, y = list(serie), list(serie.values())
pico, valle = max(x, key=serie.get), min(x, key=serie.get)
fig, ax = plt.subplots(figsize=(11, 4.7))
ax.fill_between(x, y, color=AZUL, alpha=0.075)
ax.plot(x, y, color=AZUL, lw=1.5, marker=".", ms=3)
for dia, titulo, dx, dy, color in [(pico, "Máximo", -88, -3, AZUL),
                                    (valle, "Mínimo", -20, 67, NARANJA)]:
    ax.scatter(dia, serie[dia], s=64, color=color, ec="white", lw=1.5, zorder=4)
    ax.annotate(f"{titulo}  {decimal(serie[dia])} ha\n{dia:%d/%m/%Y}", (dia, serie[dia]),
                xytext=(dx, dy), textcoords="offset points", ha="center",
                color=TEXTO, arrowprops=dict(arrowstyle="-", color=color, lw=1))
ax.set(xlim=(date(2018, 1, 1), date(2026, 12, 31)), ylim=(0, 605),
       ylabel="Superficie de agua (ha)")
ax.xaxis.set_major_locator(mdates.YearLocator())
ax.xaxis.set_major_formatter(mdates.DateFormatter("%Y"))
ax.grid(axis="y")
ax.set_title(f"La Viñuela   /   Superficie detectada en {len(x)} fechas", loc="left")
guardar(fig, "serie_agua.png",
        "Sentinel-2 L2A · MNDWI > 0 · Enero de 2018 a noviembre de 2026 · scripts/3_serie_agua.js")

anios = sorted({d.year for d in x})
medias = [mean(v for d, v in serie.items() if d.year == a) for a in anios]
fig, ax = plt.subplots(figsize=(8, 4.4))
barras = ax.bar([str(a) for a in anios], medias, width=0.65,
                color=[NARANJA if a == 2023 else AZUL for a in anios])
ax.bar_label(barras, labels=list(map(decimal, medias)), padding=5, fontsize=9)
ax.set(ylabel="Superficie media (ha)", ylim=(0, 550))
ax.grid(axis="y")
ax.set_title("Media de las observaciones válidas de cada año", loc="left")
guardar(fig, "resumen_anual.png",
        "Cada fecha pesa lo mismo. En 2026 se incluye hasta el 30/11. · scripts/3_serie_agua.js")

s, v = cruce(serie)
r, a, b, r2log = ajuste(s, v)
fig, ax = plt.subplots(figsize=(8.0, 4.7))
ax.scatter(s, v, s=56, color=AZUL, edgecolor="white", lw=1.1, zorder=3)
pendiente, ordenada = linear_regression(s, v)
ss = [min(s), max(s)]
ax.plot(ss, [pendiente * z + ordenada for z in ss], color=NARANJA, lw=1.8)
nota = (f"{len(s)} pares   ·   ±10 días\nPearson r = {decimal(r, 3)}   ·   R² lineal = {decimal(r*r, 3)}"
        f"\nRecta: V = {decimal(pendiente, 3)} × S − {decimal(abs(ordenada), 2)}")
ax.text(0.035, 0.94, nota, transform=ax.transAxes, va="top", fontsize=9.5, linespacing=1.5)
ax.set(xlabel="Superficie de agua Sentinel-2 (ha)", ylabel="Volumen publicado (hm³)",
       xlim=(90, 560), ylim=(0, 170))
ax.grid(axis="y")
ax.set_title("Superficie detectada y volumen embalsado", loc="left")
guardar(fig, "superficie_volumen.png",
        "Fuentes y fechas: datos/volumen_oficial.csv · Ajuste lineal · scripts/5_validacion.js")

hist = json.loads((DATOS / "histogramas_mndwi.json").read_text(encoding="utf-8"))
centros = [-0.99 + 0.02 * i for i in range(100)]
fig, axs = plt.subplots(1, 2, figsize=(11, 4), sharey=True)
for ax, dia in zip(axs, (valle, pico)):
    clave = dia.isoformat()
    otsu = hist["otsu"][clave]
    ax.bar(centros, hist[clave], width=0.018, color=AZUL)
    ax.axvline(0, color=TEXTO, lw=1.7, ls="--", label="Umbral fijo: 0")
    ax.axvline(otsu, color=NARANJA, lw=2, label=f"Otsu: {decimal(otsu, 3)}")
    ax.set_title(f"MNDWI   /   {dia:%d/%m/%Y}", loc="left")
    ax.set(xlabel="MNDWI", xlim=(-1, 1))
    ax.set_xticks([-1, -0.5, 0, 0.5, 1])
    ax.xaxis.set_major_formatter(FuncFormatter(lambda x, _: f"{x:g}".replace(".", ",")))
    ax.legend(loc="upper right", fontsize=8.5, frameon=False)
    ax.grid(axis="y")
axs[0].set_ylabel("Número de píxeles a 20 m")
guardar(fig, "histogramas_otsu.png",
        "JRC + 300 m · 100 intervalos para el dibujo; Otsu se calcula sobre un histograma adaptativo · scripts/2_otsu.js")
print("Cuatro gráficos listos.")
