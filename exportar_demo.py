"""Exporta los datos de la demo web (docs/index.html).

Repite los pasos del notebook (limpieza, RFM, validación y modelo final de CLV) con el código de rfm/
y guarda lo que enseña la demo: segmentos, mapa R x F, validación y la tabla de los 5.852 clientes.
Uso:  python exportar_demo.py   (descarga el dataset la primera vez, ~45 MB)
"""

import json
from pathlib import Path

import numpy as np
import pandas as pd

from rfm.clv import BGNBD, GammaGamma, clv, resumen_cliente
from rfm.limpieza import cargar_crudo, limpiar, transacciones
from rfm.segmentos import ACCIONES, SEGMENTOS, puntuar, resumen_segmentos, tabla_rfm

RAIZ = Path(__file__).resolve().parent
DESTINO = RAIZ / "docs" / "data.js"
CORTE = pd.Timestamp("2011-12-10")        # día siguiente a la última factura
CORTE_CAL = pd.Timestamp("2011-06-10")    # fin del periodo de entrenamiento de la validación


def r2(x, n=2):
    return None if x is None or (isinstance(x, float) and np.isnan(x)) else round(float(x), n)


def curva(orden_gasto: pd.Series, puntos: int = 50) -> list:
    """% del gasto acumulado al recorrer los clientes en el orden dado (0-50 % de los clientes)."""
    acum = orden_gasto.cumsum().to_numpy() / orden_gasto.sum()
    n = len(acum)
    return [r2(100 * acum[max(0, int(n * p / 100) - 1)], 1) if p else 0.0 for p in range(0, puntos + 1)]


def exportar() -> dict:
    ventas, devoluciones, _ = limpiar(cargar_crudo())
    rfm = puntuar(tabla_rfm(ventas, devoluciones, CORTE))
    seg = resumen_segmentos(rfm)

    # Concentración de las ventas (curva de Pareto)
    por_cliente = ventas.groupby("cliente")["importe"].sum().sort_values(ascending=False)
    acum = (por_cliente.cumsum() / por_cliente.sum()).to_numpy()
    n = len(acum)
    concentracion = [0.0] + [r2(100 * acum[max(0, int(n * p / 100) - 1)], 1) for p in range(1, 101)]

    # Validación: entrenar hasta junio de 2011 y predecir los 6 meses siguientes
    tr = transacciones(ventas)
    semanas_val = (CORTE - CORTE_CAL).days / 7
    cal = resumen_cliente(tr, CORTE_CAL)
    bg_cal = BGNBD().ajustar(cal["x"], cal["t_x"], cal["T"])
    gg_cal = GammaGamma().ajustar(cal["x"], cal["m"])
    real = (tr[(tr["dia"] >= CORTE_CAL) & (tr["dia"] < CORTE)]
            .groupby("cliente").agg(compras=("dia", "size"), gasto=("importe", "sum")))
    val = clv(bg_cal, gg_cal, cal, semanas_val).join(real).fillna({"compras": 0, "gasto": 0})
    ultimos6 = tr[(tr["dia"] >= CORTE_CAL - pd.Timedelta(weeks=26)) & (tr["dia"] < CORTE_CAL)]
    val["ref_ultimos_6_meses"] = ultimos6.groupby("cliente")["importe"].sum().reindex(val.index).fillna(0)
    historico = tr[tr["dia"] < CORTE_CAL].groupby("cliente")["importe"].sum()
    val["ref_media_historica"] = historico.reindex(val.index) / val["T"] * semanas_val
    val["grupo_frecuencia"] = val["x"].clip(upper=10)
    por_f = val.groupby("grupo_frecuencia")[["compras", "compras_esperadas"]].mean()
    metodos = {"clv": "Modelo CLV (BG/NBD + Gamma-Gamma)", "ref_ultimos_6_meses": "Gasto de los últimos 6 meses",
               "ref_media_historica": "Media histórica"}
    validacion = {
        "clientes": len(val),
        "compras_reales": int(val["compras"].sum()), "compras_predichas": r2(val["compras_esperadas"].sum(), 0),
        "gasto_real": r2(val["gasto"].sum(), 0), "gasto_predicho": r2(val["clv"].sum(), 0),
        "por_frecuencia": [{"x": int(k), "reales": r2(f.compras, 3), "predichas": r2(f.compras_esperadas, 3)} for k, f in por_f.iterrows()],
        "curvas": {nombre: curva(val.sort_values(col, ascending=False)["gasto"]) for col, nombre in metodos.items()},
        "metricas": [{
            "metodo": nombre,
            "error_medio": r2((val[col] - val["gasto"]).abs().mean(), 0),
            "correlacion_orden": r2(val[[col, "gasto"]].corr("spearman").iloc[0, 1], 3),
            "top20": r2(100 * val.nlargest(int(len(val) * 0.2), col)["gasto"].sum() / val["gasto"].sum(), 1),
        } for col, nombre in metodos.items()],
    }

    # Modelo final: todos los datos, 52 semanas, descontando la tasa de devolución de cada cliente
    todos = resumen_cliente(tr, CORTE)
    bg = BGNBD().ajustar(todos["x"], todos["t_x"], todos["T"])
    gg = GammaGamma().ajustar(todos["x"], todos["m"])
    futuro = clv(bg, gg, todos, 52)
    clientes = rfm.join(futuro[["prob_activo", "compras_esperadas", "clv"]])
    clientes["tasa_devolucion"] = (clientes["devuelto"] / clientes["importe_bruto"]).clip(0, 1)
    clientes["clv"] = clientes["clv"] * (1 - clientes["tasa_devolucion"])

    nombres = [s for s, _ in SEGMENTOS]
    por_seg = clientes.groupby("segmento").agg(prob_activo_media=("prob_activo", "mean"), clv_medio=("clv", "mean"),
                                                clv_total=("clv", "sum"))
    segmentos = []
    for nombre, patron in SEGMENTOS:
        s, p = seg.loc[nombre], por_seg.loc[nombre]
        segmentos.append({
            "nombre": nombre, "regla": patron, "accion": ACCIONES[nombre], "clientes": int(s["clientes"]),
            "pct_clientes": r2(100 * s["pct_clientes"], 1), "pct_importe": r2(100 * s["pct_importe"], 1),
            "recencia_mediana": r2(s["recencia_mediana"], 0), "frecuencia_media": r2(s["frecuencia_media"], 1),
            "importe_medio": r2(s["importe_medio"], 0), "prob_activo_media": r2(100 * p["prob_activo_media"], 0),
            "clv_medio": r2(p["clv_medio"], 0), "clv_total": r2(p["clv_total"], 0),
            "pct_clv": r2(100 * p["clv_total"] / por_seg["clv_total"].sum(), 1),
        })

    mapa = rfm.pivot_table(index="R", columns="F", values="importe", aggfunc="size").reindex(index=range(1, 6), columns=range(1, 6))
    tabla = clientes.sort_values("clv", ascending=False)
    return {
        "resumen": {"clientes": len(rfm), "facturas": int(ventas["factura"].nunique()), "ventas": r2(ventas["importe"].sum(), 0),
                    "devoluciones": r2(devoluciones["importe"].sum(), 0), "corte": "2011-12-09",
                    "clv_total": r2(clientes["clv"].sum(), 0)},
        "concentracion": concentracion,
        "segmentos": segmentos,
        "mapa_rf": [[None if np.isnan(v) else int(v) for v in fila] for fila in mapa.to_numpy()],
        "validacion": validacion,
        "parametros": {"bgnbd": {k: r2(getattr(bg, k), 3) for k in ["r", "alpha", "a", "b"]},
                       "gamma_gamma": {k: r2(getattr(gg, k), 2) for k in ["p", "q", "v"]}},
        # Para puntuar un cliente nuevo frente a los reales: los valores ordenados de cada variable
        "distribucion": {c: sorted(rfm[c].round(2).tolist()) for c in ["recencia", "frecuencia", "importe"]},
        "columnas_clientes": ["id", "pais", "recencia", "frecuencia", "importe", "R", "F", "M", "segmento", "prob_activo", "clv"],
        "clientes": [[int(i), f.pais, int(f.recencia), int(f.frecuencia), r2(f.importe, 0), int(f.R), int(f.F), int(f.M),
                      nombres.index(f.segmento), r2(f.prob_activo, 2), r2(f.clv, 0)] for i, f in tabla.iterrows()],
    }


def main() -> None:
    datos = exportar()
    DESTINO.parent.mkdir(exist_ok=True)
    DESTINO.write_text("window.DATOS = " + json.dumps(datos, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(f"{DESTINO.relative_to(RAIZ)}: {len(datos['clientes'])} clientes, {DESTINO.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
