import { prisma } from "@/lib/prisma";
import { ServiceError } from "@/lib/serviceError";

export function listSuppliers(restaurantId: string) {
  return prisma.supplier.findMany({
    where: { restaurantId, deletedAt: null },
    orderBy: { name: "asc" },
  });
}

export async function createSupplier(
  restaurantId: string,
  data: { name: string; contactName?: string; phone?: string },
) {
  const existing = await prisma.supplier.findUnique({
    where: { restaurantId_name: { restaurantId, name: data.name } },
  });
  if (existing && !existing.deletedAt) {
    throw new ServiceError("CONFLICT", "A supplier with this name already exists.", {
      name: "already in use",
    });
  }
  return prisma.supplier.create({
    data: { restaurantId, name: data.name, contactName: data.contactName, phone: data.phone },
  });
}

export async function updateSupplier(
  restaurantId: string,
  id: string,
  data: { name?: string; contactName?: string; phone?: string },
) {
  const supplier = await prisma.supplier.findFirst({
    where: { id, restaurantId, deletedAt: null },
  });
  if (!supplier) throw new ServiceError("NOT_FOUND", "Supplier not found.");
  return prisma.supplier.update({ where: { id }, data });
}

export async function deleteSupplier(restaurantId: string, id: string) {
  const supplier = await prisma.supplier.findFirst({
    where: { id, restaurantId, deletedAt: null },
  });
  if (!supplier) throw new ServiceError("NOT_FOUND", "Supplier not found.");
  return prisma.supplier.update({ where: { id }, data: { deletedAt: new Date() } });
}
