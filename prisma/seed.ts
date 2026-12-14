import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  // 1. Crear roles
  const adminRole = await prisma.roles.upsert({
    where: { id: 1 },
    update: {},
    create: {
      name: 'admin',
      description: 'Administrador del sistema',
    },
  });

  const userRole = await prisma.roles.upsert({
    where: { id: 2 },
    update: {},
    create: {
      name: 'user',
      description: 'Usuario estándar',
    },
  });

  // 2. Crear usuario admin por defecto
  const hashedPassword = await bcrypt.hash('Admin123!', 10);

  await prisma.user.upsert({
    where: { email: 'admin@gmail.com' },
    update: {},
    create: {
      email: 'admin@gmail.com',
      name: 'admin',
      password: hashedPassword,
      role_id: adminRole.id,
    },
  });

  const categoriesData = [
    { name: 'Tortas', description: 'Tortas y pasteles para toda ocasión' },
    { name: 'Cupcakes', description: 'Cupcakes individuales y por docena' },
    { name: 'Postres', description: 'Postres individuales y bandejas' },
    { name: 'Panadería', description: 'Panes dulces y salados' },
    { name: 'Bebidas', description: 'Bebidas frías y calientes' },
  ];

  const categories: Record<string, { id: number }> = {};

  for (const category of categoriesData) {
    const created = await prisma.categories.upsert({
      where: { id: categoriesData.indexOf(category) + 1 },
      update: {},
      create: category,
    });
    categories[category.name] = created;
  }

  const productsData = [
    {
      name: 'Torta de chocolate',
      description: 'Torta de chocolate con relleno de manjar',
      price: 45.0,
      category: 'Tortas',
    },
    {
      name: 'Torta tres leches',
      description: 'Clásica torta tres leches con canela',
      price: 40.0,
      category: 'Tortas',
    },
    {
      name: 'Cupcake de vainilla',
      description: 'Cupcake individual con frosting de vainilla',
      price: 5.5,
      category: 'Cupcakes',
    },
    {
      name: 'Cupcake red velvet',
      description: 'Cupcake red velvet con frosting de queso crema',
      price: 6.0,
      category: 'Cupcakes',
    },
    {
      name: 'Tiramisú individual',
      description: 'Porción individual de tiramisú clásico',
      price: 12.0,
      category: 'Postres',
    },
    {
      name: 'Alfajor',
      description: 'Alfajor relleno de manjar blanco',
      price: 3.5,
      category: 'Postres',
    },
    {
      name: 'Pan de chocolate',
      description: 'Pan dulce relleno de chocolate',
      price: 4.0,
      category: 'Panadería',
    },
    {
      name: 'Café americano',
      description: 'Café negro preparado al momento',
      price: 6.0,
      category: 'Bebidas',
    },
  ];

  for (const product of productsData) {
    const category = categories[product.category];

    await prisma.products.upsert({
      where: { id: productsData.indexOf(product) + 1 },
      update: {},
      create: {
        name: product.name,
        description: product.description,
        price: product.price,
        category_id: category.id,
      },
    });
  }

  console.log('Seed ejecutado correctamente ✅');
}

main()
  .catch((e) => {
    console.error('Error en el seed ❌', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });