import { testDb } from "@/tests/helpers/db";
import { hashPassword } from "@/lib/auth/password";
import type { RoleName, TableStatus } from "@/lib/generated/prisma/enums";

export async function createRestaurant(overrides: Partial<{ name: string }> = {}) {
  return testDb.restaurant.create({
    data: {
      name: overrides.name ?? "Test Restaurant",
      taxRate: 5,
    },
  });
}

export async function createUser(params: {
  restaurantId: string;
  email: string;
  password: string;
  role: RoleName;
  name?: string;
  isActive?: boolean;
}) {
  const passwordHash = await hashPassword(params.password);
  return testDb.user.create({
    data: {
      restaurantId: params.restaurantId,
      name: params.name ?? "Test User",
      email: params.email.toLowerCase(),
      passwordHash,
      role: params.role,
      isActive: params.isActive ?? true,
    },
  });
}

export async function createTableSection(restaurantId: string, name = "Main") {
  return testDb.tableSection.create({ data: { restaurantId, name } });
}

export async function createTable(params: {
  restaurantId: string;
  sectionId: string;
  name?: string;
  capacity?: number;
  status?: TableStatus;
}) {
  return testDb.restaurantTable.create({
    data: {
      restaurantId: params.restaurantId,
      sectionId: params.sectionId,
      name: params.name ?? "T1",
      capacity: params.capacity ?? 4,
      status: params.status ?? "AVAILABLE",
    },
  });
}

export async function createMenuCategory(restaurantId: string, name = "Mains") {
  return testDb.menuCategory.create({ data: { restaurantId, name } });
}

export async function createMenuItem(params: {
  restaurantId: string;
  categoryId: string;
  name?: string;
  basePrice?: number;
  isAvailable?: boolean;
}) {
  return testDb.menuItem.create({
    data: {
      restaurantId: params.restaurantId,
      categoryId: params.categoryId,
      name: params.name ?? "Test Item",
      basePrice: params.basePrice ?? 100,
      isAvailable: params.isAvailable ?? true,
    },
  });
}

export async function createIngredient(params: {
  restaurantId: string;
  name?: string;
  unit?: string;
  currentStock?: number;
  reorderThreshold?: number;
  costPerUnit?: number;
}) {
  return testDb.ingredient.create({
    data: {
      restaurantId: params.restaurantId,
      name: params.name ?? "Test Ingredient",
      unit: params.unit ?? "g",
      currentStock: params.currentStock ?? 1000,
      reorderThreshold: params.reorderThreshold ?? 100,
      costPerUnit: params.costPerUnit ?? 0.1,
    },
  });
}
