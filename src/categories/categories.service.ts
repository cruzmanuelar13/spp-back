import { Injectable } from '@nestjs/common';

import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class CategoriesService {
  constructor(
    private prisma: PrismaService
  ) { }

  async all(page: number = 1, limit: number = 10) {
    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      this.prisma.categories.findMany({
        skip,
        take: limit,
        orderBy: { id: 'asc' },
        select: { id: true, name: true, description: true, created_at: true },
      }),
      this.prisma.categories.count(),
    ]);

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }
}