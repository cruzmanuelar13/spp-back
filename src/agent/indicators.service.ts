import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { AgentService } from './agent.service';
import { productoPrincipal } from './agent.utils';

// Línea base AS-IS de la tesis (Tabla 1: proceso tradicional, sin Agente Inteligente)
const LINEA_BASE = { i1: 8.8, i2: 38, i3: 51, i4: 2 };
const ETIQUETAS_LIKERT: Record<number, string> = {
  1: 'Totalmente en desacuerdo',
  2: 'En desacuerdo',
  3: 'Ni de acuerdo ni en desacuerdo',
  4: 'De acuerdo',
  5: 'Totalmente de acuerdo',
};

const redondear = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

@Injectable()
export class IndicatorsService {
  constructor(
    private prisma: PrismaService,
    private agent: AgentService,
  ) { }

  async indicadores(desde?: string, hasta?: string) {
    const where: Prisma.salesWhereInput = { resultado: { not: null } };
    if (desde || hasta) {
      where.closed_at = {};
      if (desde) where.closed_at.gte = new Date(`${desde}T00:00:00`);
      if (hasta) where.closed_at.lte = new Date(`${hasta}T23:59:59.999`);
    }

    const [cerrados, abiertos] = await Promise.all([
      this.prisma.sales.findMany({
        where,
        select: {
          created_at: true,
          closed_at: true,
          resultado: true,
          motivo_perdido: true,
          motivo_estimado: true,
          prob_conversion: true,
          survey: { select: { score: true } },
        },
        orderBy: { closed_at: 'asc' },
      }),
      this.prisma.sales.findMany({
        where: { resultado: null },
        select: { riesgo: true },
      }),
    ]);

    const ganados = cerrados.filter((s) => s.resultado === 'ganado');
    const perdidos = cerrados.filter((s) => s.resultado === 'perdido');

    // I1 - tiempo promedio de atención (min): registro del pedido -> cierre
    const minutos = (s: { created_at: Date; closed_at: Date | null }) =>
      Math.max(0, ((s.closed_at ?? s.created_at).getTime() - s.created_at.getTime()) / 60000);
    const i1 = cerrados.length
      ? cerrados.reduce((acc, s) => acc + minutos(s), 0) / cerrados.length
      : null;

    // I2 - tasa de acierto en motivos de no conversión: motivo estimado == motivo real
    const evaluables = perdidos.filter((s) => s.motivo_estimado && s.motivo_perdido);
    const aciertos = evaluables.filter((s) => s.motivo_estimado === s.motivo_perdido).length;
    const i2 = evaluables.length ? (aciertos / evaluables.length) * 100 : null;

    // I3 - tasa de conversión de pedidos en ventas
    const i3 = cerrados.length ? (ganados.length / cerrados.length) * 100 : null;

    // I4 - satisfacción (Likert 1-5): moda
    const puntajes = cerrados.map((s) => s.survey?.score).filter((x): x is number => typeof x === 'number');
    const distribucion = [1, 2, 3, 4, 5].map((p) => ({
      puntaje: p,
      etiqueta: ETIQUETAS_LIKERT[p],
      cantidad: puntajes.filter((x) => x === p).length,
    }));
    // Mediana: es el estadístico que reporta la tesis para I4 (escala ordinal)
    let mediana: number | null = null;
    if (puntajes.length) {
      const ord = [...puntajes].sort((a, b) => a - b);
      const mitad = Math.floor(ord.length / 2);
      mediana = ord.length % 2 ? ord[mitad] : (ord[mitad - 1] + ord[mitad]) / 2;
    }
    let moda: number | null = null;
    if (puntajes.length) {
      moda = distribucion.reduce((best, d) => (d.cantidad >= best.cantidad ? d : best)).puntaje;
    }

    // Exactitud del Agente al predecir la conversión (umbral 0.5)
    const conProb = cerrados.filter((s) => s.prob_conversion !== null);
    const exactitud = conProb.length
      ? (conProb.filter((s) => (s.prob_conversion! >= 0.5) === (s.resultado === 'ganado')).length / conProb.length) * 100
      : null;

    // Serie mensual
    const meses = new Map<string, { total: number; ganados: number; minutos: number }>();
    for (const s of cerrados) {
      const f = s.closed_at ?? s.created_at;
      const clave = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}`;
      const m = meses.get(clave) ?? { total: 0, ganados: 0, minutos: 0 };
      m.total++;
      if (s.resultado === 'ganado') m.ganados++;
      m.minutos += minutos(s);
      meses.set(clave, m);
    }
    const por_mes = [...meses.entries()].map(([mes, m]) => ({
      mes,
      pedidos: m.total,
      conversion: redondear((m.ganados / m.total) * 100),
      tiempo_min: redondear(m.minutos / m.total),
    }));

    // Motivos reales de no conversión
    const conteoMotivos = new Map<string, number>();
    perdidos.forEach((s) => {
      const k = s.motivo_perdido ?? 'Sin motivo';
      conteoMotivos.set(k, (conteoMotivos.get(k) ?? 0) + 1);
    });
    const motivos = [...conteoMotivos.entries()]
      .map(([motivo, cantidad]) => ({ motivo, cantidad }))
      .sort((a, b) => b.cantidad - a.cantidad);

    const riesgo_abiertos = { Alto: 0, Medio: 0, Bajo: 0, 'Sin evaluar': 0 };
    abiertos.forEach((s) => {
      const k = (s.riesgo as keyof typeof riesgo_abiertos) ?? 'Sin evaluar';
      riesgo_abiertos[k in riesgo_abiertos ? k : 'Sin evaluar']++;
    });

    return {
      cerrados: cerrados.length,
      ganados: ganados.length,
      perdidos: perdidos.length,
      abiertos: abiertos.length,
      i1: { valor: i1 === null ? null : redondear(i1), unidad: 'min', base: LINEA_BASE.i1 },
      i2: { valor: i2 === null ? null : redondear(i2), unidad: '%', base: LINEA_BASE.i2, evaluados: evaluables.length },
      i3: { valor: i3 === null ? null : redondear(i3), unidad: '%', base: LINEA_BASE.i3 },
      i4: {
        mediana,
        etiqueta: mediana !== null && Number.isInteger(mediana) ? ETIQUETAS_LIKERT[mediana] : null,
        moda,
        promedio: puntajes.length ? redondear(puntajes.reduce((a, b) => a + b, 0) / puntajes.length, 2) : null,
        encuestas: puntajes.length,
        base: LINEA_BASE.i4,
        base_etiqueta: ETIQUETAS_LIKERT[LINEA_BASE.i4],
        distribucion,
      },
      agente: { exactitud_conversion: exactitud === null ? null : redondear(exactitud), evaluados: conProb.length },
      por_mes,
      motivos,
      riesgo_abiertos,
    };
  }

  async alertas() {
    const data = await this.prisma.sales.findMany({
      where: { resultado: null, riesgo: { in: ['Alto', 'Medio'] } },
      orderBy: [{ prob_conversion: 'asc' }, { created_at: 'desc' }],
      take: 20,
      select: {
        id: true,
        total: true,
        canal: true,
        created_at: true,
        prob_conversion: true,
        riesgo: true,
        client: { select: { name: true, phone: true } },
      },
    });
    return { data };
  }

  async reentrenar() {
    const pendientes = await this.prisma.sales.findMany({
      where: { resultado: { not: null }, en_entrenamiento: false, closed_at: { not: null } },
      select: {
        id: true,
        canal: true,
        temporada: true,
        created_at: true,
        closed_at: true,
        resultado: true,
        motivo_perdido: true,
        client: { select: { name: true } },
        sale_details: {
          select: { unit_price: true, subtotal: true, product: { select: { name: true } } },
        },
      },
    });

    const validos = pendientes.filter(
      (s) => s.sale_details.length > 0 && (s.resultado === 'ganado' || s.motivo_perdido),
    );
    if (validos.length === 0) {
      throw new BadRequestException(
        'No hay pedidos cerrados nuevos para reentrenar. Cierra pedidos (ganado/perdido) y vuelve a intentar.',
      );
    }

    const pedidos = validos.map((s) => ({
      id_pedido: `spp-${s.id}`,
      ...productoPrincipal(s.sale_details),
      canal: s.canal,
      cliente: s.client.name,
      temporada: s.temporada,
      fecha_pedido: s.created_at.toISOString(),
      fecha_estado: s.closed_at!.toISOString(),
      estado: s.resultado === 'ganado' ? 'Ganado' : 'Perdido',
      motivo_perdido: s.resultado === 'perdido' ? s.motivo_perdido : null,
    }));

    const resultado = await this.agent.reentrenar(pedidos);

    await this.prisma.sales.updateMany({
      where: { id: { in: validos.map((s) => s.id) } },
      data: { en_entrenamiento: true },
    });

    return { pedidos_incorporados: validos.length, ...resultado };
  }
}
