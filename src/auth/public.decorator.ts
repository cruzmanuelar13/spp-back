import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/** Marca una ruta como pública (no exige token). Todo lo demás exige iniciar sesión. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
