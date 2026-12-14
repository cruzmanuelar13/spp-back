import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import 'multer';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));

  app.enableCors({
    // En el VPS: CORS_ORIGIN=https://tu-dominio.com (varios separados por coma)
    origin: (process.env.CORS_ORIGIN ?? "http://localhost:5173").split(",").map((o) => o.trim()),
    methods: "GET,HEAD,PUT,PATCH,POST,DELETE",
    credentials: false,
  });
  
  // En el VPS: HOST=127.0.0.1 para que solo Nginx pueda llegar al backend
  await app.listen(process.env.PORT ?? 3001, process.env.HOST ?? '0.0.0.0');
}
bootstrap();
