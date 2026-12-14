/**
 * Carga de DATOS DE DEMOSTRACIÓN para el Agente Inteligente.
 *
 *  - Agrega al catálogo los 6 productos con los que se entrenó el Agente.
 *  - Importa como pedidos cerrados el 20 % más reciente de agente-inteligente/pedidos_sinteticos.csv
 *    (el tramo que NO se usó para entrenar, por la partición temporal 80/20), con la probabilidad
 *    y el motivo estimados por el Agente.
 *  - Genera encuestas de satisfacción de demostración para ~50 % de los pedidos ganados.
 *
 * Son datos SINTÉTICOS: sirven para mostrar el sistema, no son resultados de la investigación.
 *
 * Uso (con el Agente levantado en AGENT_API_URL):  npm run seed:agente   [-- --force]
 */
import { PrismaClient } from '@prisma/client';
import { readFileSync } from 'fs';
import { join } from 'path';

const prisma = new PrismaClient();
const AGENT = process.env.AGENT_API_URL || 'http://localhost:8000';
const CSV = join(__dirname, '..', '..', 'agente-inteligente', 'pedidos_sinteticos.csv');

const CATALOGO: Record<string, { precio: number; categoria: string }> = {
  'Torta chocolate 20p': { precio: 120, categoria: 'Tortas' },
  'Torta 3 leches 15p': { precio: 95, categoria: 'Tortas' },
  'Cupcakes x24': { precio: 72, categoria: 'Cupcakes' },
  'Kekes personalizados': { precio: 60, categoria: 'Postres' },
  'Torta de bodas 50p': { precio: 350, categoria: 'Tortas' },
  'Alfajores x12': { precio: 36, categoria: 'Postres' },
};

const PAGOS = ['efectivo', 'tarjeta', 'transferencia'] as const;

// Generador pseudoaleatorio fijo para que la demo sea reproducible
let semilla = 20261028;
const azar = () => {
  semilla = (semilla * 1664525 + 1013904223) % 4294967296;
  return semilla / 4294967296;
};

const fecha = (s: string) => new Date(s.replace(' ', 'T').replace(/(\.\d{3})\d*/, '$1'));

async function post(path: string, body: unknown) {
  const r = await fetch(`${AGENT}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${path} -> ${r.status}`);
  return r.json() as Promise<any>;
}

async function main() {
  const force = process.argv.includes('--force');
  const yaCargados = await prisma.sales.count({ where: { en_entrenamiento: true } });
  if (yaCargados > 0 && !force) {
    console.log(`Ya hay ${yaCargados} pedidos de demostración cargados. Usa --force para cargar de nuevo.`);
    return;
  }

  const usuario = (await prisma.user.findFirst({ where: { email: 'admin@gmail.com' } })) ?? (await prisma.user.findFirst());
  if (!usuario) throw new Error('No hay usuarios. Ejecuta primero: npx prisma db seed');

  // 1. Catálogo
  const productos: Record<string, { id: number }> = {};
  for (const [nombre, d] of Object.entries(CATALOGO)) {
    let categoria = await prisma.categories.findFirst({ where: { name: d.categoria } });
    if (!categoria) categoria = await prisma.categories.create({ data: { name: d.categoria, description: d.categoria } });
    const existente = await prisma.products.findFirst({ where: { name: nombre } });
    productos[nombre] =
      existente ??
      (await prisma.products.create({ data: { name: nombre, price: d.precio, category_id: categoria.id } }));
  }

  // 2. Pedidos históricos (tramo de prueba del CSV)
  const lineas = readFileSync(CSV, 'utf-8').trim().split(/\r?\n/);
  const cab = lineas[0].split(',');
  const filas = lineas.slice(1).map((l) => {
    const v = l.split(',');
    return Object.fromEntries(cab.map((c, i) => [c, v[i]])) as Record<string, string>;
  });
  const demo = filas.slice(Math.floor(filas.length * 0.8));
  console.log(`Importando ${demo.length} pedidos de demostración...`);

  let agenteOk = true;
  let n = 0;
  for (const f of demo) {
    const num = parseInt(f.cliente.replace(/\D/g, ''), 10) || 0;
    const telefono = `9${String(num).padStart(8, '0')}`;
    const cliente =
      (await prisma.client.findFirst({ where: { phone: telefono } })) ??
      (await prisma.client.create({ data: { name: f.cliente, phone: telefono } }));

    const precio = Number(f.precio);
    const ganado = f.estado === 'Ganado';
    const creado = fecha(f.fecha_pedido);
    const cerrado = fecha(f.fecha_estado);
    const minutos = Math.max(1, (cerrado.getTime() - creado.getTime()) / 60000);

    const pedidoAgente = {
      producto: f.producto,
      precio,
      canal: f.canal,
      cliente: f.cliente,
      temporada: f.temporada,
      fecha_pedido: creado.toISOString(),
      tiempo_resolucion_min: minutos,
    };
    let prob: number | null = null;
    let riesgo: string | null = null;
    let motivoEstimado: string | null = null;
    if (agenteOk) {
      try {
        const c = await post('/predecir-conversion', pedidoAgente);
        prob = c.probabilidad_conversion;
        riesgo = c.riesgo;
        if (!ganado) motivoEstimado = (await post('/predecir-motivo', pedidoAgente)).motivo_probable;
      } catch (e: any) {
        agenteOk = false;
        console.warn(`⚠ El Agente no respondió (${e.message}). Los pedidos se cargan sin probabilidad.`);
      }
    }

    const venta = await prisma.sales.create({
      data: {
        user_id: usuario.id,
        client_id: cliente.id,
        total: precio,
        sale_date: creado,
        status: ganado ? 'entregado' : 'cancelado',
        address_delivery: 'Dirección de demostración',
        payment_method: PAGOS[n % 3],
        created_at: creado,
        canal: f.canal,
        temporada: f.temporada,
        resultado: ganado ? 'ganado' : 'perdido',
        motivo_perdido: ganado ? null : f.motivo_perdido || null,
        motivo_estimado: motivoEstimado,
        closed_at: cerrado,
        prob_conversion: prob,
        riesgo,
        en_entrenamiento: true, // ya forman parte del CSV de entrenamiento
        sale_details: {
          create: [{ product_id: productos[f.producto].id, quantity: 1, unit_price: precio, subtotal: precio }],
        },
      },
      select: { id: true },
    });

    if (ganado && azar() < 0.5) {
      const r = azar();
      const score = r < 0.05 ? 1 : r < 0.2 ? 2 : r < 0.4 ? 3 : r < 0.75 ? 4 : 5;
      await prisma.satisfaction_surveys.create({
        data: { sale_id: venta.id, score, comment: 'Encuesta de demostración' },
      });
    }
    n++;
    if (n % 100 === 0) console.log(`  ${n}/${demo.length}`);
  }
  console.log(`Listo: ${n} pedidos de demostración cargados.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
