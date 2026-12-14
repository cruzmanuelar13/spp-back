import { Injectable } from '@nestjs/common';

import { PrismaService } from 'src/prisma/prisma.service';
import { CreateClientDto } from './dto/create-client.dto';

@Injectable()
export class ClientsService {
  constructor(
    private prisma: PrismaService
  ) {}

  async all(page: number = 1, limit: number = 10) {
    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      this.prisma.client.findMany({
        skip,
        take: limit,
        orderBy: { id: 'asc' },
        select: { id: true, name: true, phone: true, created_at: true },
      }),
      this.prisma.client.count(),
    ]);

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async create(dto: CreateClientDto) {
    return this.prisma.client.create({
      data: { name: dto.name, phone: dto.phone },
      select: { id: true, name: true, phone: true, created_at: true },
    });
  }
}