import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { AgentService, MetricasDemanda, VentaDiaria } from 'src/agent/agent.service';

const NOMBRE_MODELO = 'modelo_demanda';
/** Dirección con la que seed-agente.ts carga los pedidos de demostración: no son ventas reales. */
const DIRECCION_DEMO = 'Dirección de demostración';
/** Siempre se proyectan 30 días, para que el selector de 7 / 15 / 30 días tenga datos. */
const HORIZONTE_MIN = 30;

const dos = (n: number) => String(n).padStart(2, '0');
/** Fecha local (zona horaria del servidor) en formato YYYY-MM-DD. */
const ymd = (d: Date) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
const redondear = (n: number) => Math.round(n * 100) / 100;

interface InfoModelo extends MetricasDemanda {
  version: number;
  algoritmo: string;
  datos: string;
  filas_entrenamiento: number;
  filas_prueba: number;
}

@Injectable()
export class PredictionsService {
  constructor(
    private prisma: PrismaService,
    private agent: AgentService,
  ) { }

  /** Ventas reales por día y producto: pedidos ganados y ventas entregadas (sin los datos de demostración). */
  private async ventasReales(): Promise<VentaDiaria[]> {
    const detalles = await this.prisma.sale_details.findMany({
      where: {
        sale: {
          address_delivery: { not: DIRECCION_DEMO },
          OR: [{ resultado: 'ganado' }, { resultado: null, status: 'entregado' }],
        },
      },
      select: {
        quantity: true,
        product: { select: { name: true } },
        sale: { select: { sale_date: true } },
      },
    });

    const totales = new Map<string, VentaDiaria>();
    for (const d of detalles) {
      const fecha = ymd(d.sale.sale_date);
      const clave = `${fecha}|${d.product.name}`;
      const fila = totales.get(clave) ?? { fecha, producto: d.product.name, unidades: 0 };
      fila.unidades += d.quantity;
      totales.set(clave, fila);
    }
    return [...totales.values()];
  }

  /** Registra la versión del modelo (y sus métricas) en prediction_models / model_metrics, una sola vez. */
  private async registrarModelo(info: InfoModelo) {
    const version = String(info.version);
    const existente = await this.prisma.prediction_models.findFirst({
      where: { name: NOMBRE_MODELO, version },
    });
    if (existente) return existente;

    return this.prisma.prediction_models.create({
      data: {
        name: NOMBRE_MODELO,
        version,
        algorithm: info.algoritmo,
        description: info.r2 !== undefined ? `${info.datos} · R² = ${info.r2.toFixed(2)}` : info.datos,
        model_metrics: {
          create: {
            mae: info.mae ?? null,
            rmse: info.rmse ?? null,
            mape: info.mape ?? null,
            training_samples: info.filas_entrenamiento,
            testing_samples: info.filas_prueba,
          },
        },
      },
    });
  }

  /** Reentrena el modelo de demanda con las ventas reales del SPP y genera una proyección nueva. */
  async train() {
    const ventas = await this.ventasReales();
    const resumen = await this.agent.entrenarDemanda(ventas);
    await this.registrarModelo(resumen);
    const proyeccion = await this.generate(HORIZONTE_MIN);
    return { ventas_reales_enviadas: ventas.length, entrenamiento: resumen, proyeccion };
  }

  /** Pide al Agente la proyección y la guarda en sales_predictions (reemplaza la anterior del mismo modelo). */
  async generate(daysAhead: number = HORIZONTE_MIN) {
    const dias = Math.min(90, Math.max(HORIZONTE_MIN, Math.round(daysAhead)));
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);

    const productos = await this.prisma.products.findMany({ select: { id: true, name: true } });
    const idPorNombre = new Map<string, number>();
    productos.forEach((p) => !idPorNombre.has(p.name) && idPorNombre.set(p.name, p.id));

    const res = await this.agent.proyectarDemanda({
      desde: ymd(hoy),
      dias,
      productos: [...idPorNombre.keys()],
    });
    const modelo = await this.registrarModelo({ ...res, ...res.metricas });

    const filas = res.predicciones
      .filter((p) => idPorNombre.has(p.producto))
      .map((p) => ({
        model_id: modelo.id,
        product_id: idPorNombre.get(p.producto)!,
        predicted_value: p.unidades,
        prediction_date: new Date(`${p.fecha}T00:00:00`),
      }));

    await this.prisma.$transaction([
      this.prisma.sales_predictions.deleteMany({
        where: { model_id: modelo.id, prediction_date: { gte: hoy } },
      }),
      this.prisma.sales_predictions.createMany({ data: filas }),
    ]);

    return {
      success: true,
      model_id: modelo.id,
      version: res.version,
      days_ahead: dias,
      registros: filas.length,
      total_predicted_overall: redondear(filas.reduce((s, f) => s + f.predicted_value, 0)),
    };
  }

  async getLatest(daysAhead: number = 7) {
    const vacio = { hasPredictions: false, totalPredictedOverall: 0, byDay: [], byProduct: [] };

    // Modelo más reciente que ya tiene proyecciones guardadas
    const latestModel = await this.prisma.prediction_models.findFirst({
      where: { name: NOMBRE_MODELO, sales_predictions: { some: {} } },
      orderBy: { created_at: 'desc' },
      include: { model_metrics: { orderBy: { created_at: 'desc' }, take: 1 } },
    });
    if (!latestModel) return vacio;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const endDate = new Date(today);
    endDate.setDate(endDate.getDate() + daysAhead);

    const predictions = await this.prisma.sales_predictions.findMany({
      where: {
        model_id: latestModel.id,
        prediction_date: { gte: today, lt: endDate },
      },
      select: {
        prediction_date: true,
        predicted_value: true,
        created_at: true,
        product: {
          select: { id: true, name: true, category: { select: { name: true } } },
        },
      },
      orderBy: { prediction_date: 'asc' },
    });
    if (predictions.length === 0) return vacio;

    const byDayMap = new Map<string, number>();
    const byProductMap = new Map<number, { product_id: number; name: string; category: string; total_predicted: number }>();
    let generatedAt = predictions[0].created_at;

    for (const p of predictions) {
      const valor = Number(p.predicted_value);
      const key = ymd(p.prediction_date);
      byDayMap.set(key, (byDayMap.get(key) ?? 0) + valor);

      const existing = byProductMap.get(p.product.id);
      if (existing) existing.total_predicted += valor;
      else
        byProductMap.set(p.product.id, {
          product_id: p.product.id,
          name: p.product.name,
          category: p.product.category?.name ?? 'Sin categoría',
          total_predicted: valor,
        });
      if (p.created_at > generatedAt) generatedAt = p.created_at;
    }

    const byDay = [...byDayMap.entries()]
      .map(([prediction_date, total]) => ({ prediction_date, total_predicted: redondear(total) }))
      .sort((a, b) => a.prediction_date.localeCompare(b.prediction_date));
    const byProduct = [...byProductMap.values()]
      .map((p) => ({ ...p, total_predicted: redondear(p.total_predicted) }))
      .sort((a, b) => b.total_predicted - a.total_predicted);
    const metricas = latestModel.model_metrics[0];

    return {
      hasPredictions: true,
      modelId: latestModel.id,
      generatedAt,
      model: {
        name: latestModel.name,
        version: latestModel.version,
        algorithm: latestModel.algorithm,
        description: latestModel.description,
        mae: metricas?.mae ?? null,
        rmse: metricas?.rmse ?? null,
        mape: metricas?.mape ?? null,
        trainingSamples: metricas?.training_samples ?? null,
        testingSamples: metricas?.testing_samples ?? null,
      },
      totalPredictedOverall: redondear(byDay.reduce((sum, d) => sum + d.total_predicted, 0)),
      byDay,
      byProduct,
    };
  }
}
