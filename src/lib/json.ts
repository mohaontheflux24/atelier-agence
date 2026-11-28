import type { Prisma } from "@prisma/client";
/** Conversion explicite vers le type JSON de Prisma (les objets typés n'ont pas de signature d'index). */
export const toJson = (v: unknown) => v as Prisma.InputJsonValue;
