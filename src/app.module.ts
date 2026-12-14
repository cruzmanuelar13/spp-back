import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './users/users.module';
import { ProductsModule } from './products/products.module';
import { RolesModule } from './roles/roles.module';
import { SalesModule } from './sales/sales.module';
import { CategoriesModule } from './categories/categories.module';
import { PredictionsModule } from './predictions/predictions.module';
import { AuthModule } from './auth/auth.module';
import { ClientsModule } from './clients/clients.module';
import { PermissionsModule } from './permissions/permissions.module';
import { AgentModule } from './agent/agent.module';

@Module({
  imports: [
    PrismaModule,
    UsersModule,
    ProductsModule,
    RolesModule,
    SalesModule,
    CategoriesModule,
    PredictionsModule,
    AuthModule,
    ClientsModule,
    PermissionsModule,
    AgentModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Todas las rutas exigen token, salvo las marcadas con @Public()
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AppModule {}
