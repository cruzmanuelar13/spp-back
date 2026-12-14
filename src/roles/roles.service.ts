import { Injectable } from '@nestjs/common';

import { PrismaService } from 'src/prisma/prisma.service';
import { CreateRoleDto } from './dto/create-role.dto';

@Injectable()
export class RolesService {
  constructor(
    private prisma: PrismaService
  ) { }

  async all(page: number = 1, limit: number = 10) {
    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      this.prisma.roles.findMany({
        skip,
        take: limit,
        orderBy: { id: 'asc' },
        select: {
          id: true,
          name: true,
          description: true,
          created_at: true,
        },
      }),
      this.prisma.roles.count(),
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

  async create(dto: CreateRoleDto) {

    try {
      await this.prisma.roles.create({
        data: {
          name: dto.name,
          description: dto.description,
          role_permissions: {
            create: dto.permissions.map((permissionId) => ({
              permission: {
                connect: { id: permissionId },
              },
            })),
          },
        }
      })
    } catch (error) {

    }
  }
}