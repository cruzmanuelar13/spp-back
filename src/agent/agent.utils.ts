/** Temporada comercial de la pastelería según la fecha (misma regla con la que se entrenó el Agente). */
export function temporadaDe(fecha: Date): string {
  const mes = fecha.getMonth() + 1;
  if (mes === 12) return 'Navidad';
  if (mes === 5) return 'Día de la Madre';
  if (mes === 7) return 'Fiestas Patrias';
  return 'Regular';
}

export const CANALES = ['WhatsApp', 'Web', 'Call Center', 'Tienda'] as const;
export const TEMPORADAS = ['Regular', 'Navidad', 'Día de la Madre', 'Fiestas Patrias'] as const;
export const MOTIVOS = [
  'Precio alto',
  'Sin stock',
  'Demora en respuesta',
  'Eligió competencia',
  'Cambio de decisión',
] as const;

/** Producto principal del pedido = el de mayor subtotal. El Agente evalúa un producto por pedido. */
export function productoPrincipal(
  detalles: { unit_price: any; subtotal: any; product: { name: string } }[],
): { producto: string; precio: number } {
  const principal = [...detalles].sort((a, b) => Number(b.subtotal) - Number(a.subtotal))[0];
  return { producto: principal.product.name, precio: Number(principal.unit_price) };
}
