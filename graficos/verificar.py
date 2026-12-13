"""Reproduce los resultados tabulares sin conexión y comprueba el cruce con GEE."""
import argparse
import ast
import csv
import json
import math
import re
from datetime import date
from pathlib import Path
from statistics import correlation, linear_regression, mean

RAIZ = Path(__file__).resolve().parents[1]
DATOS = RAIZ / "datos"


def leer(nombre):
    with (DATOS / nombre).open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def verificar(condicion, mensaje):
    if not condicion:
        raise ValueError(mensaje)


def lista_js(nombre):
    # Leer sólo las constantes de datos de 5_validacion.js, sin ejecutar el script.
    codigo = (RAIZ / "scripts" / "5_validacion.js").read_text(encoding="utf-8")
    bloque = re.search(r"var " + nombre + r" = (\[.*?\]);", codigo, re.S)
    verificar(bloque, "Falta la tabla " + nombre)
    return ast.literal_eval(bloque.group(1))


def serie_final():
    serie = [(date.fromisoformat(r["fecha"]), float(r["ha_agua"]))
             for r in leer("serie_agua_vinuela.csv")]
    dias = [d for d, _ in serie]
    verificar(dias == sorted(set(dias)), "La serie debe estar ordenada y sin días repetidos.")
    verificar(all(math.isfinite(a) and a >= 0 for _, a in serie), "Superficie no válida.")
    verificar(len(serie) == 381, "Se esperan 381 fechas finales, no la serie previa al filtro.")
    return dict(serie)


def cruce(serie):
    """Emparejar independientemente por proximidad; en un empate se toma el día anterior."""
    pares = []
    fuentes = leer("volumen_oficial.csv")
    verificar(len(fuentes) == 19, "Número inesperado de volúmenes.")
    for r in fuentes:
        f = date.fromisoformat(r["fecha_oficial"])
        dia = min(serie, key=lambda d: abs(d - f))
        salto = abs((dia - f).days)
        if salto > 10:
            verificar(not any(r[c] for c in ("fecha_s2", "dias", "ha_agua_s2")),
                      f"{f}: no existe una imagen dentro de la ventana.")
            continue
        verificar((dia.isoformat(), salto, serie[dia]) ==
                  (r["fecha_s2"], int(r["dias"]), float(r["ha_agua_s2"])),
                  f"{f}: revisar el emparejamiento o la superficie a una décima.")
        pares.append((f.isoformat(), float(r["hm3"]), dia.isoformat(), serie[dia]))
    verificar(len(pares) == 18, "Se esperan 18 pares en la ventana de diez días.")
    verificar(pares == [tuple(p[:4]) for p in lista_js("OFICIAL")],
              "Las fechas, superficies o volúmenes de GEE no coinciden con el CSV.")
    return [p[3] for p in pares], [p[1] for p in pares]


def ajuste(s, v):
    r = correlation(s, v)
    ls, lv = list(map(math.log, s)), list(map(math.log, v))
    b, log_a = linear_regression(ls, lv)
    return r, math.exp(log_a), b, correlation(ls, lv) ** 2


def puntos():
    filas = leer("puntos_validacion.csv")
    original = [[float(p["lon"]), float(p["lat"]), int(p["clase_referencia"])] for p in filas]
    verificar(len(filas) == 61 and original == lista_js("PUNTOS"),
              "Las coordenadas o referencias difieren entre GEE y el CSV.")
    verificar([int(p["id"]) for p in filas] == list(range(1, 62)), "Revisar el orden de los ID.")
    verificar(len({(p[0], p[1]) for p in original}) == len(filas), "Hay puntos duplicados.")
    verificar([p["grupo"] for p in filas] == ["estratificado"] * 60 + ["adicional_rgb"],
              "No mezclar el control adicional con la muestra original.")
    for etiqueta, muestra in [("Estratificada original", filas[:60]), ("Ampliada", filas)]:
        matriz = [[0, 0], [0, 0]]
        errores = []
        for p in muestra:
            ref, mapa = int(p["clase_referencia"]), int(p["clase_mapa_muestreo"])
            verificar(ref in (0, 1) and mapa in (0, 1), "Clase no binaria.")
            matriz[ref][mapa] += 1
            if ref != mapa:
                errores.append(p["id"])
        n = len(muestra)
        aciertos = matriz[0][0] + matriz[1][1]
        obs = aciertos / n
        azar = sum(sum(matriz[i]) * sum(fila[i] for fila in matriz) for i in range(2)) / n**2
        print(f"{etiqueta} · referencia × mapa [no agua, agua]: {matriz}; errores: {errores}.")
        print(f"Aciertos {aciertos}/{n} · exactitud {obs:.1%} · kappa {(obs-azar)/(1-azar):.3f}")


def balance_veranos():
    """Comprueba identidades sobre la salida de GEE, no reclasifica los píxeles."""
    r = json.loads((DATOS / "retroceso_2018_2023.json").read_text(encoding="utf-8"))
    verificar(all(math.isfinite(x) and x >= 0 for k, x in r.items() if not k.startswith("cambio")),
              "Área o cobertura no válida.")
    verificar(0 < r["comun_ha"] <= r["jrc_ha"] + 1e-6, "Cobertura fuera del área de análisis.")
    verificar(r["ambas_ha"] + r["solo_2018_ha"] + r["solo_2023_ha"] <= r["comun_ha"] + 1e-6,
              "Las tres clases exceden el área común.")
    controles = {
        "agua_2018_ha": r["ambas_ha"] + r["solo_2018_ha"],
        "agua_2023_ha": r["ambas_ha"] + r["solo_2023_ha"],
        "cambio_neto_ha": r["solo_2023_ha"] - r["solo_2018_ha"],
        "cambio_pct": 100 * (r["agua_2023_ha"] / r["agua_2018_ha"] - 1),
        "cobertura_pct": 100 * r["comun_ha"] / r["jrc_ha"],
    }
    for k, v in controles.items():
        verificar(math.isclose(v, r[k], abs_tol=1e-6), f"No cuadra el balance de verano: {k}")
    print("Verano, 2018: {agua_2018_ha:.2f} ha · 2023: {agua_2023_ha:.2f} ha · "
          "cambio {cambio_neto_ha:+.2f} ha ({cambio_pct:+.2f} %) · "
          "cobertura común {cobertura_pct:.2f} %".format(**r))


def contrastar_exportacion(serie, archivo):
    """Verificar todas las filas sin sobrescribir los datos del proyecto."""
    with archivo.open(encoding="utf-8-sig", newline="") as f:
        filas = list(csv.DictReader(f))
    nueva = {date.fromisoformat(r["fecha"]): float(r["ha_agua"]) for r in filas}
    verificar(len(filas) == len(nueva), "Fechas duplicadas en la exportación.")
    distintas = [d for d in sorted(set(serie) | set(nueva)) if serie.get(d) != nueva.get(d)]
    for d in distintas:
        print(f"{d} · archivo: {serie.get(d)} ha · exportación: {nueva.get(d)} ha")
    verificar(not distintas, f"Hay {len(distintas)} fechas por revisar en la exportación.")
    print(f"Coinciden las {len(nueva)} fechas y superficies de la exportación.")


def meses_comunes(serie):
    por_mes = {}
    for d, a in serie.items():
        por_mes.setdefault((d.year, d.month), []).append(a)
    meses = [m for m in range(1, 13) if (2018, m) in por_mes and (2023, m) in por_mes]
    verificar(meses, "No hay meses comparables.")
    a, b = [mean(mean(por_mes[y, m]) for m in meses) for y in (2018, 2023)]
    print(f"Meses comunes ({len(meses)}): {meses} · medias {a:.2f} y {b:.2f} ha · cambio {b/a - 1:.2%}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--exportacion", type=Path, help="CSV descargado del script 3.")
    args = parser.parse_args()
    serie = serie_final()
    if args.exportacion:
        contrastar_exportacion(serie, args.exportacion)
    promedio = {}
    print(f"Serie final: {len(serie)} fechas.")
    for ano in sorted({d.year for d in serie}):
        valores = [a for d, a in serie.items() if d.year == ano]
        promedio[ano] = mean(valores)
        print(f"{ano}: {promedio[ano]:.1f} ha (n={len(valores)})")
    print(f"Cambio de las medias 2018–2023: {promedio[2023] / promedio[2018] - 1:.1%}")
    meses_comunes(serie)
    minimo, maximo = min(serie, key=serie.get), max(serie, key=serie.get)
    bajo, alto = serie[minimo], serie[maximo]
    print(f"Mínimo {minimo}: {bajo:.1f} ha · máximo {maximo}: {alto:.1f} ha")
    print(f"Diferencia neta: {alto-bajo:.1f} ha · mínimo/máximo {bajo/alto:.1%}")
    s, v = cruce(serie)
    r, a, b, r2log = ajuste(s, v)
    print(f"{len(s)} pares · r={r:.6f} · R² lineal={r*r:.6f}")
    print(f"V={a:.6f} × S^{b:.6f} · R² en logaritmos={r2log:.6f}")
    puntos()
    balance_veranos()
    hist = json.loads((DATOS / "histogramas_mndwi.json").read_text(encoding="utf-8"))
    for d in (minimo, maximo):
        bandas = hist[d.isoformat()]
        verificar(len(bandas) == 100 and all(isinstance(n, int) and n >= 0 for n in bandas),
                  f"{d}: se esperan 100 frecuencias no negativas.")
    print("Las cifras espaciales y los umbrales de Otsu requieren Earth Engine.")


if __name__ == "__main__":
    main()
