import { testDb } from "@/tests/helpers/db";
import { hashPassword } from "@/lib/auth/password";
import type { RoleName } from "@/lib/generated/prisma/enums";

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
