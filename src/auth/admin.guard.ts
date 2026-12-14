import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

/** Solo deja pasar a usuarios con el rol "admin". Se usa junto con el guard JWT global. */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const id = req.user?.id;
    if (!id) throw new ForbiddenException('Debes iniciar sesión');

    const usuario = await this.prisma.user.findUnique({
      where: { id },
      select: { role: { select: { name: true } } },
    });
    if (usuario?.role?.name?.toLowerCase() !== 'admin') {
      throw new ForbiddenException('Solo el administrador puede realizar esta acción');
    }
    return true;
  }
}
