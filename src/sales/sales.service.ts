import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import * as XLSX from 'xlsx';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateSaleDto } from './dto/create-sale.dto';
import { ImportSalesResult, ImportRowError } from './dto/import-result.dto';
import { UpdateSaleStatusDto } from './dto/update-sale-status.dto';
import { PaymentMethod, SaleStatus } from '@prisma/client';
import { AgentService } from 'src/agent/agent.service';
import { CANALES, productoPrincipal, temporadaDe } from 'src/agent/agent.utils';
import { CloseSaleDto } from './dto/close-sale.dto';
import { SurveyDto } from './dto/survey.dto';

// Campos que agrega el Agente Inteligente a cada pedido
const AGENT_FIELDS = {
  canal: true,
  temporada: true,
  resultado: true,
  motivo_perdido: true,
  motivo_estimado: true,
  closed_at: true,
  prob_conversion: true,
  riesgo: true,
  survey: { select: { score: true, comment: true } },
} as const;

interface ExcelRow {
  numero_pedido: string | number;
  client_name: string;
  client_phone: string;
  address_delivery: string;
  payment_method: string;
  sale_date: string | number;
  status?: string;
  product_name: string;
  category_name?: string;
  quantity: number;
  unit_price?: number;
  canal?: string;
}

@Injectable()
export class SalesService {
  constructor(
    private prisma: PrismaService,
    private agent: AgentService,
  ) { }

  private parseExcelDate(value: string | number): Date {
    if (typeof value === 'number') {
      // Excel guarda fechas como número serial
      const parsed = XLSX.SSF.parse_date_code(value);
      return new Date(parsed.y, parsed.m - 1, parsed.d);
    }
    const date = new Date(value);
    if (isNaN(date.getTime())) {
      throw new BadRequestException(`Fecha inválida: ${value}`);
    }
    return date;
  }

  private async resolveClientForImport(name: string, phone: string) {
    const existing = await this.prisma.client.findFirst({ where: { phone } });
    if (existing) {
      if (existing.phone !== phone) {
        return this.prisma.client.update({
          where: { id: existing.id },
          data: { phone },
        });
      }
      return existing;
    }
    return this.prisma.client.create({ data: { name, phone } });
  }

  private async resolveProductForImport(
    name: string,
    categoryName: string | undefined,
    unitPrice: number | undefined,
  ) {
    const existing = await this.prisma.products.findFirst({ where: { name } });
    if (existing) {
      return existing;
    }

    let category = categoryName
      ? await this.prisma.categories.findFirst({ where: { name: categoryName } })
      : null;

    if (!category) {
      category = await this.prisma.categories.upsert({
        where: { name: 'Sin categoría' },
        update: {},
        create: { name: 'Sin categoría', description: 'Categoría por defecto' },
      });
    }

    return this.prisma.products.create({
      data: {
        name,
        category_id: category.id,
        price: unitPrice ?? 0,
      },
    });
  }

  async importFromExcel(
    fileBuffer: Buffer,
    userId: number,
    fileName: string,
    fileType: string,
    fileSize: number,
  ): Promise<ImportSalesResult> {
    const workbook = XLSX.read(fileBuffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<ExcelRow>(sheet);

    if (rows.length === 0) {
      throw new BadRequestException('El archivo no contiene filas para procesar');
    }

    const groups = new Map<string | number, { rows: ExcelRow[]; rowIndexes: number[] }>();
    rows.forEach((row, index) => {
      const key = row.numero_pedido;
      if (!groups.has(key)) {
        groups.set(key, { rows: [], rowIndexes: [] });
      }
      groups.get(key)!.rows.push(row);
      groups.get(key)!.rowIndexes.push(index + 2);
    });

    const errors: ImportRowError[] = [];
    let salesCreated = 0;
    let totalAmount = 0; // <-- acumulador del monto total

    for (const [numeroPedido, group] of groups) {
      try {
        const firstRow = group.rows[0];

        if (!firstRow.client_name || !firstRow.client_phone || !firstRow.address_delivery || !firstRow.payment_method || !firstRow.sale_date) {
          throw new Error('Faltan campos obligatorios del pedido (cliente, dirección, pago o fecha)');
        }

        const paymentMethod = firstRow.payment_method.toLowerCase() as PaymentMethod;
        if (!['efectivo', 'tarjeta', 'transferencia'].includes(paymentMethod)) {
          throw new Error(`Método de pago inválido: ${firstRow.payment_method}`);
        }

        const status = (firstRow.status?.toLowerCase() as SaleStatus) || 'pendiente';
        const client = await this.resolveClientForImport(firstRow.client_name, String(firstRow.client_phone));

        const itemsWithPricing: any[] = [];
        for (const row of group.rows) {
          if (!row.product_name || !row.quantity) {
            throw new Error(`Fila con producto o cantidad faltante`);
          }
          const product = await this.resolveProductForImport(row.product_name, row.category_name, row.unit_price);
          const unitPrice = row.unit_price ?? Number(product.price);
          const subtotal = unitPrice * row.quantity;
          itemsWithPricing.push({ product_id: product.id, quantity: row.quantity, unit_price: unitPrice, subtotal });
        }

        const saleTotal = itemsWithPricing.reduce((sum, item) => sum + item.subtotal, 0);
        const saleDate = this.parseExcelDate(firstRow.sale_date);

        const canal =
          CANALES.find((c) => c.toLowerCase() === String(firstRow.canal ?? '').trim().toLowerCase()) ?? 'WhatsApp';

        const creada = await this.prisma.sales.create({
          data: {
            user_id: userId,
            client_id: client.id,
            sale_date: saleDate,
            address_delivery: firstRow.address_delivery,
            payment_method: paymentMethod,
            status,
            total: saleTotal,
            canal,
            temporada: temporadaDe(saleDate),
            sale_details: { create: itemsWithPricing },
          },
          select: { id: true },
        });
        // El Agente evalúa el pedido importado sin frenar la importación
        void this.evaluar(creada.id).catch(() => null);

        salesCreated++;
        totalAmount += saleTotal; // <-- se suma solo si la venta se creó con éxito
      } catch (error: any) {
        errors.push({
          numero_pedido: numeroPedido,
          row: group.rowIndexes[0],
          message: error.message ?? 'Error desconocido al procesar la fila',
        });
      }
    }

    const importStatus: 'procesado' | 'con_errores' | 'error' =
      salesCreated === 0 ? 'error' : errors.length > 0 ? 'con_errores' : 'procesado';

    await this.prisma.sale_imports.create({
      data: {
        file_name: fileName,
        file_type: fileType,
        file_size: fileSize,
        total_rows: rows.length,
        sales_created: salesCreated,
        total_amount: totalAmount,
        errors_count: errors.length,
        status: importStatus,
        uploaded_by: userId,
      },
    });

    return { totalRows: rows.length, salesCreated, errors };
  }

  async getImportHistory(page: number = 1, limit: number = 10) {
    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      this.prisma.sale_imports.findMany({
        skip,
        take: limit,
        orderBy: { created_at: 'desc' },
        select: {
          id: true,
          file_name: true,
          file_type: true,
          file_size: true,
          total_rows: true,
          sales_created: true,
          total_amount: true,
          errors_count: true,
          status: true,
          created_at: true,
          user: { select: { id: true, name: true } },
        },
      }),
      this.prisma.sale_imports.count(),
    ]);

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async all(page: number = 1, limit: number = 10, riesgo?: string, resultado?: string) {
    const skip = (page - 1) * limit;
    const where: any = {};
    if (riesgo && ['Alto', 'Medio', 'Bajo'].includes(riesgo)) where.riesgo = riesgo;
    if (resultado === 'abierto') where.resultado = null;
    if (resultado === 'ganado' || resultado === 'perdido') where.resultado = resultado;

    const [data, total] = await Promise.all([
      this.prisma.sales.findMany({
        where,
        skip,
        take: limit,
        orderBy: { created_at: 'desc' },
        select: {
          id: true,
          total: true,
          sale_date: true,
          status: true,
          address_delivery: true,
          payment_method: true,
          ...AGENT_FIELDS,
          created_at: true,
          client: {
            select: { id: true, name: true, phone: true },
          },
          _count: {
            select: { sale_details: true },
          },
        },
      }),
      this.prisma.sales.count({ where }),
    ]);

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(id: number) {
    const sale = await this.prisma.sales.findUnique({
      where: { id },
      select: {
        id: true,
        total: true,
        sale_date: true,
        status: true,
        address_delivery: true,
        payment_method: true,
          ...AGENT_FIELDS,
        created_at: true,
        client: {
          select: { id: true, name: true, phone: true },
        },
        user: {
          select: { id: true, name: true },
        },
        sale_details: {
          select: {
            id: true,
            quantity: true,
            unit_price: true,
            subtotal: true,
            product: { select: { id: true, name: true } },
          },
        },
      },
    });

    if (!sale) {
      throw new NotFoundException(`Venta con id ${id} no encontrada`);
    }

    return sale;
  }

  private async resolveClient(dto: CreateSaleDto) {
    if (dto.client_id) {
      const client = await this.prisma.client.findUnique({
        where: { id: dto.client_id },
      });
      if (!client) {
        throw new NotFoundException(`Cliente con id ${dto.client_id} no encontrado`);
      }
      return client;
    }

    if (!dto.client_name || !dto.client_phone) {
      throw new BadRequestException(
        'Debes indicar un client_id existente o client_name y client_phone para crear uno nuevo',
      );
    }

    // Evita duplicados si ya existe un cliente con ese teléfono
    const existingByPhone = await this.prisma.client.findFirst({
      where: { phone: dto.client_phone },
    });
    if (existingByPhone) {
      return existingByPhone;
    }

    return this.prisma.client.create({
      data: {
        name: dto.client_name,
        phone: dto.client_phone,
      },
    });
  }

  async create(dto: CreateSaleDto) {
    const client = await this.resolveClient(dto);

    const productIds = dto.items.map((item) => item.product_id);
    const products = await this.prisma.products.findMany({
      where: { id: { in: productIds } },
    });

    if (products.length !== productIds.length) {
      throw new BadRequestException('Uno o más productos no existen');
    }

    const itemsWithPricing = dto.items.map((item) => {
      const product = products.find((p) => p.id === item.product_id)!;
      const unitPrice = Number(product.price);
      const subtotal = unitPrice * item.quantity;
      return {
        product_id: item.product_id,
        quantity: item.quantity,
        unit_price: unitPrice,
        subtotal,
      };
    });

    const total = itemsWithPricing.reduce((sum, item) => sum + item.subtotal, 0);

    const saleDate = new Date(dto.sale_date);

    const creada = await this.prisma.sales.create({
      data: {
        user_id: dto.user_id,
        client_id: client.id,
        sale_date: saleDate,
        address_delivery: dto.address_delivery,
        payment_method: dto.payment_method,
        status: dto.status ?? 'pendiente',
        total,
        canal: dto.canal ?? 'WhatsApp',
        temporada: dto.temporada ?? temporadaDe(saleDate),
        sale_details: {
          create: itemsWithPricing,
        },
      },
      select: {
        id: true,
        total: true,
        sale_date: true,
        status: true,
        address_delivery: true,
        payment_method: true,
          ...AGENT_FIELDS,
        created_at: true,
        client: { select: { id: true, name: true, phone: true } },
        sale_details: {
          select: {
            id: true,
            quantity: true,
            unit_price: true,
            subtotal: true,
            product: { select: { id: true, name: true } },
          },
        },
      },
    });

    // El Agente Inteligente estima la probabilidad de conversión; si no responde, el pedido se registra igual
    const evaluacion = await this.evaluar(creada.id);
    return evaluacion ? { ...creada, ...evaluacion } : creada;
  }

  async updateStatus(id: number, dto: UpdateSaleStatusDto) {
    const sale = await this.prisma.sales.findUnique({ where: { id } });
    if (!sale) {
      throw new NotFoundException(`Venta con id ${id} no encontrada`);
    }

    return this.prisma.sales.update({
      where: { id },
      data: { status: dto.status },
      select: { id: true, status: true },
    });
  }

  // ---------------------------------------------------------------------
  // Agente Inteligente
  // ---------------------------------------------------------------------

  private async datosParaAgente(id: number) {
    const sale = await this.prisma.sales.findUnique({
      where: { id },
      select: {
        id: true,
        canal: true,
        temporada: true,
        created_at: true,
        resultado: true,
        client: { select: { name: true } },
        sale_details: {
          select: { unit_price: true, subtotal: true, product: { select: { name: true } } },
        },
      },
    });
    if (!sale) {
      throw new NotFoundException(`Venta con id ${id} no encontrada`);
    }
    if (sale.sale_details.length === 0) {
      throw new BadRequestException('El pedido no tiene productos');
    }
    return {
      sale,
      pedido: {
        ...productoPrincipal(sale.sale_details),
        canal: sale.canal,
        cliente: sale.client.name,
        temporada: sale.temporada,
        fecha_pedido: sale.created_at.toISOString(),
      },
    };
  }

  /** Estima la probabilidad de conversión y el riesgo (HU07). Devuelve null si el Agente no responde. */
  async evaluar(id: number) {
    try {
      const { pedido } = await this.datosParaAgente(id);
      const pred = await this.agent.predecirConversion(pedido);
      return await this.prisma.sales.update({
        where: { id },
        data: { prob_conversion: pred.probabilidad_conversion, riesgo: pred.riesgo },
        select: { prob_conversion: true, riesgo: true },
      });
    } catch {
      return null;
    }
  }

  /** Motivos probables de no conversión según el Agente (HU08). */
  async motivoSugerido(id: number) {
    const { sale, pedido } = await this.datosParaAgente(id);
    const minutos = (Date.now() - sale.created_at.getTime()) / 60000;
    return this.agent.predecirMotivo({
      ...pedido,
      tiempo_resolucion_min: Math.min(60, Math.max(1, minutos)),
    });
  }

  /** Cierra el pedido como ganado o perdido (HU05) y guarda el motivo real (HU06). */
  async cerrar(id: number, dto: CloseSaleDto) {
    const { sale, pedido } = await this.datosParaAgente(id);
    if (sale.resultado) {
      throw new BadRequestException('El pedido ya fue cerrado');
    }
    if (dto.resultado === 'perdido' && !dto.motivo_perdido) {
      throw new BadRequestException('Indica el motivo por el que el pedido no se convirtió en venta');
    }

    const ahora = new Date();
    let motivoEstimado: string | null = null;
    if (dto.resultado === 'perdido') {
      try {
        const minutos = (ahora.getTime() - sale.created_at.getTime()) / 60000;
        const pred = await this.agent.predecirMotivo({
          ...pedido,
          tiempo_resolucion_min: Math.min(60, Math.max(1, minutos)),
        });
        motivoEstimado = pred.motivo_probable;
      } catch {
        motivoEstimado = null;
      }
    }

    return this.prisma.sales.update({
      where: { id },
      data: {
        resultado: dto.resultado,
        motivo_perdido: dto.resultado === 'perdido' ? dto.motivo_perdido : null,
        motivo_estimado: motivoEstimado,
        closed_at: ahora,
        status: dto.resultado === 'ganado' ? 'confirmado' : 'cancelado',
      },
      select: { id: true, status: true, resultado: true, motivo_perdido: true, motivo_estimado: true, closed_at: true },
    });
  }

  /** Encuesta de satisfacción (escala Likert 1-5) de un pedido ganado (HU17). */
  async registrarEncuesta(id: number, dto: SurveyDto) {
    const sale = await this.prisma.sales.findUnique({ where: { id }, select: { id: true, resultado: true } });
    if (!sale) {
      throw new NotFoundException(`Venta con id ${id} no encontrada`);
    }
    if (sale.resultado !== 'ganado') {
      throw new BadRequestException('La encuesta solo aplica a pedidos convertidos en venta');
    }
    return this.prisma.satisfaction_surveys.upsert({
      where: { sale_id: id },
      update: { score: dto.score, comment: dto.comment ?? null },
      create: { sale_id: id, score: dto.score, comment: dto.comment ?? null },
      select: { sale_id: true, score: true, comment: true },
    });
  }
}
