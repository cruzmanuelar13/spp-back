import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from 'src/prisma/prisma.service';
import { CreateProductDto } from './dto/create-product.dto';

@Injectable()
export class ProductsService {
  constructor(
    private prisma: PrismaService
  ) { }

  async all(page: number = 1, limit: number = 10) {
    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      this.prisma.products.findMany({
        skip,
        take: limit,
        orderBy: { id: 'asc' },
        select: {
          id: true,
          name: true,
          description: true,
          price: true,
          created_at: true,
          category: {
            select: { id: true, name: true },
          },
        },
      }),
      this.prisma.products.count(),
    ]);

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: number) {
    const product = await this.prisma.products.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        description: true,
        price: true,
        created_at: true,
        category: {
          select: { id: true, name: true },
        },
      },
    });

    if (!product) {
      throw new NotFoundException(`Producto con id ${id} no encontrado`);
    }

    return product;
  }

  async create(dto: CreateProductDto) {
    const category = await this.prisma.categories.findUnique({
      where: { id: dto.category_id },
    });

    if (!category) {
      throw new NotFoundException(
        `Categoría con id ${dto.category_id} no encontrada`,
      );
    }

    return this.prisma.products.create({
      data: {
        name: dto.name,
        description: dto.description,
        price: dto.price,
        category_id: dto.category_id,
      },
      select: {
        id: true,
        name: true,
        description: true,
        price: true,
        created_at: true,
        category: {
          select: { id: true, name: true },
        },
      },
    });
  }
}