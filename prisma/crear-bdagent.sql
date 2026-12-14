-- ─────────────────────────────────────────────────────────────────────────────
-- Crea la base de datos de PRODUCCIÓN del SPP y un usuario que solo puede usarla.
-- La base "misky" pertenece a otra aplicación del servidor: este usuario NO tiene acceso a ella.
--
-- Ejecutar una sola vez en el VPS, como root de MySQL:
--   mysql -u root -p < prisma/crear-bdagent.sql
-- Antes, reemplazar <CONTRASEÑA_DE_SPP_APP> por una contraseña segura
-- (la misma que va en DATABASE_URL del .env).
-- ─────────────────────────────────────────────────────────────────────────────

CREATE DATABASE IF NOT EXISTS bdagent
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'spp_app'@'localhost' IDENTIFIED BY '<CONTRASEÑA_DE_SPP_APP>';

-- Permisos solo sobre bdagent (incluye crear/alterar tablas para las migraciones de Prisma)
GRANT ALL PRIVILEGES ON bdagent.* TO 'spp_app'@'localhost';

-- Prisma usa una base temporal ("shadow") solo con "migrate dev", que NO se usa en producción:
-- en el servidor las tablas se crean con  npx prisma migrate deploy
FLUSH PRIVILEGES;
