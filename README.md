# Segmentación de clientes (RFM) y valor de vida (CLV)

**Quiénes son los mejores clientes de una tienda online, quiénes se están yendo y cuánto valdrá cada uno el próximo año. Datos reales: 776.000 líneas de venta y 5.852 clientes.**

**[Ver la demo interactiva](https://alvarodc093-pixel.github.io/Customer-Segmentation-RFM/)**: segmentos y sus acciones, calculadora RFM, validación del modelo y explorador de los 5.852 clientes con su valor esperado.

[![CI](https://github.com/alvarodc093-pixel/Customer-Segmentation-RFM/actions/workflows/ci.yml/badge.svg)](https://github.com/alvarodc093-pixel/Customer-Segmentation-RFM/actions/workflows/ci.yml) ![Python](https://img.shields.io/badge/Python-3.13-3776AB?style=flat-square&logo=python&logoColor=white) ![SciPy](https://img.shields.io/badge/SciPy-modelos_CLV-8CAAE6?style=flat-square&logo=scipy&logoColor=white) ![Pandas](https://img.shields.io/badge/Pandas-150458?style=flat-square&logo=pandas&logoColor=white) ![Tests](https://img.shields.io/badge/tests-15-2ea44f?style=flat-square)

![Segmentos](docs/img/segmentos.png)

## Resumen

- **Problema:** una tienda online de regalos (Reino Unido, con mucha venta a comercios) quiere repartir mejor su presupuesto de marketing: a quién cuidar, a quién recuperar y en quién no gastar.
- **Datos:** [Online Retail II](https://archive.ics.uci.edu/dataset/502/online+retail+ii) (UCI, CC BY 4.0), con todas las facturas de diciembre de 2009 a diciembre de 2011.
- **Métodos:** limpieza documentada, **segmentación RFM** en 10 segmentos con una acción para cada uno, y **CLV con BG/NBD + Gamma-Gamma**. Los dos modelos están programados con scipy y validados con 6 meses que el modelo no vio.
- **Resultado:** el **20 % de los clientes genera el 77 % de las ventas**. Campeones y Leales (un tercio de los clientes) concentran el 79 % de las ventas y el 76 % del valor futuro. Hay una lista de **713 clientes en riesgo** con 308.000 £ de ventas esperadas, y los 100 primeros suman 119.000 £.

## Hallazgos principales

| # | Pregunta | Respuesta |
|---|---|---|
| 1 | ¿Cuánto dependen las ventas de pocos clientes? | Mucho: el 20 % genera el **77 %** de las ventas, y el 1 % genera el 32 %. |
| 2 | ¿Quiénes son los mejores? | **Campeones** (14 % de clientes, 52 % de las ventas: compraron hace 9 días de mediana y 20 veces de media) y **Leales** (18 % de clientes, 27 % de las ventas). |
| 3 | ¿Quién se está yendo? | **En riesgo** (647 clientes, sin comprar desde hace un año de mediana) y **No se pueden perder** (66 clientes que compraban 17 veces y llevan 10 meses sin volver). |
| 4 | ¿Cuánto valdrán el próximo año? | 8,55 M£ de ventas netas esperadas. Un Campeón vale de media **5.400 £**, un Leal 2.000 £ y un cliente Hibernando 200 £. |
| 5 | ¿Funciona el modelo de valor? | Predice las compras de los 6 meses siguientes con un **2 % de error**. Infravalora el gasto total (-19 %) porque en ese semestre subió el ticket medio. Para **ordenar** clientes es el mejor: su top 20 % concentra el **73 % del gasto real**. |

![Validación](docs/img/validacion.png)

## Recomendaciones

| Segmento | Clientes | Qué hacer |
|---|---|---|
| Campeones | 796 | Cuidarlos por encima de todo: atención personal, condiciones preferentes, acceso anticipado. |
| Leales | 1.056 | Venta cruzada y de más valor. |
| En riesgo / No se pueden perder | 713 | Campaña de recuperación **por orden de valor esperado**, empezando por los 100 primeros. |
| Nuevos / Prometedores | 235 | Incentivo para la segunda compra, que es el gran salto. |
| Hibernando | 1.632 | Solo reactivación barata por email; no invertir más si no responden. |

![CLV por segmento](docs/img/clv_segmentos.png)

## Cómo funciona

### 1. Limpieza

| Paso | Filas | Quitadas |
|---|---:|---:|
| Filas originales | 1.067.371 | |
| Sin duplicados (las dos hojas del Excel se solapan en diciembre de 2010) | 1.033.036 | 34.335 |
| Con cliente identificado | 797.885 | 235.151 |
| Solo productos (sin portes, comisiones de Amazon, ajustes ni vales) | 794.223 | 3.662 |
| Ventas válidas (sin devoluciones ni cantidades o precios ≤ 0) | 776.577 | 17.646 |

Las devoluciones (4,2 % de lo vendido) se guardan aparte y se restan del importe de cada cliente.

### 2. RFM

Cada cliente recibe una puntuación de 1 a 5 en **R**ecencia, **F**recuencia e i**M**porte según su quintil. El 28 % de los clientes tiene una sola compra: en lugar de romper los empates por orden (que mandaría a clientes idénticos a segmentos distintos según su id), cada valor recibe la puntuación del quintil en el que empieza en el ranking. Así todos los clientes de una compra tienen F = 1 y dos clientes con el mismo historial caen siempre en el mismo segmento. La combinación de R y F da 10 segmentos clásicos (Campeones, Leales, En riesgo, Hibernando…).

![Mapa R x F](docs/img/mapa_rf.png)

### 3. CLV con BG/NBD + Gamma-Gamma

- **BG/NBD** (Fader, Hardie y Lee, 2005): cada cliente compra a su propio ritmo hasta que, sin avisar, deja de ser cliente. Con tres datos de cada uno (cuántas veces repitió, cuándo fue la última vez y desde cuándo es cliente) estima sus **compras futuras** y la **probabilidad de que siga activo**.
- **Gamma-Gamma:** estima el **importe medio por compra**. Combina la media del cliente con la de todos, y fía más de la del cliente cuantas más compras tiene. Asume que el importe no depende de la frecuencia; aquí se cumple (correlación 0,08).
- **CLV a 12 meses** = compras esperadas × importe esperado × (1 − tasa de devolución del cliente).

Programé las verosimilitudes y las fórmulas de predicción con scipy (`gammaln`, `hyp2f1`), sin depender de `lifetimes`, que está abandonada. Los tests **simulan clientes con parámetros conocidos** y comprueban que los modelos los recuperan y predicen bien las compras futuras.

**Validación honesta.** Entrené con los datos hasta el 9 de junio de 2011 y predije los 6 meses siguientes:

| Predicción del gasto de jun-dic 2011 | Error medio por cliente | Correlación de orden | Gasto real capturado por su top 20 % |
|---|---:|---:|---:|
| **Modelo CLV** | **608 £** | **0,63** | **73 %** |
| Lo que gastó en los últimos 6 meses | 613 £ | 0,57 | 72 % |
| Su media histórica | 901 £ | 0,58 | 72 % |

### Dos trampas que el análisis evita

- **Devoluciones:** el cliente 12346 compró 74.215 unidades de un artículo por 77.000 £ y lo devolvió todo. Sin descontar devoluciones, el modelo lo valoraba en 28.600 £; con el ajuste, en 63 £.
- **Clientes de una sola compra:** el BG/NBD los considera activos por definición, así que «Hibernando» sale con un 92 % de activos. Para ellos hay que mirar el valor esperado (~200 £), no la probabilidad.

## Cómo está montado

```text
.
├── analisis.ipynb      # el análisis completo, ejecutado
├── rfm/
│   ├── limpieza.py     # descarga, limpieza documentada y transacciones por día
│   ├── segmentos.py    # tabla RFM, quintiles, segmentos y acciones
│   └── clv.py          # BG/NBD, Gamma-Gamma, CLV y simulador para tests
├── tests/              # 15 tests: limpieza y RFM con datos a mano, modelos con datos simulados
└── docs/img/
```

```bash
pip install -r requirements.txt
pytest -q
jupyter notebook analisis.ipynb    # descarga los datos de la UCI la primera vez (45 MB)
```

El CI ejecuta los tests y el notebook completo con los datos reales en cada push.

## Limitaciones

- El CLV está en **ventas, no en margen**, porque no hay costes.
- Muchos clientes son **mayoristas**, con valores por cliente de miles de libras.
- Solo hay dos años de datos y **una sola Navidad** para validar.
- El modelo supone que cada cliente mantiene su gasto por compra; si el ticket medio sube, infravalora el total.
- Los segmentos RFM son **relativos** (quintiles): cambian si cambia la base de clientes.

## Demo web

`docs/index.html` es una página estática (HTML, CSS y JavaScript sin dependencias) publicada con GitHub Pages. `python exportar_demo.py` genera sus datos (`docs/data.js`) con el mismo código del análisis.

## English summary

Customer segmentation and lifetime value on Online Retail II (UCI, 776k sales lines, 5,852 customers). Tie-aware RFM quintile scoring (identical customers always share a segment) produces 10 named segments, each with an action. BG/NBD and Gamma-Gamma are implemented from scratch with scipy and checked in tests against simulated customers with known parameters. In a 6-month holdout the model predicts purchases within 2 %, underestimates revenue by 19 % because the average basket grew, and ranks customers best: its predicted top 20 % captures 73 % of real spend. CLV is adjusted for each customer's return rate. Key findings: 20 % of customers generate 77 % of sales, and a prioritised list of 713 at-risk customers is worth £308k in expected sales.

## Autor

Álvaro Domingo Cordón · [LinkedIn](https://www.linkedin.com/in/alvaro-domingo/) · [GitHub](https://github.com/alvarodc093-pixel)
