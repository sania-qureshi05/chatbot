import { Prisma } from "@/lib/generated/prisma/client";

const { Decimal } = Prisma;

export type BillLine = {
  unitPrice: Prisma.Decimal | number | string;
  quantity: number;
};

export type BillDiscount = {
  type: "PERCENTAGE" | "FIXED";
  value: Prisma.Decimal | number | string;
} | null;

export type BillingSettings = {
  taxRate: Prisma.Decimal | number | string;
  taxInclusive: boolean;
  serviceChargeRate?: Prisma.Decimal | number | string | null;
};

export type BillTotals = {
  subtotal: Prisma.Decimal;
  discountAmount: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  serviceCharge: Prisma.Decimal;
  roundOff: Prisma.Decimal;
  total: Prisma.Decimal;
};

/** Ported from rms-demo.jsx's calcTotals — the single source of truth for bill math,
 * used by the seed script's historical orders and (from Milestone 7) the POS cart.
 * Money is Prisma.Decimal throughout; never plain JS number arithmetic. */
export function calcTotals(
  lines: BillLine[],
  discount: BillDiscount,
  settings: BillingSettings,
): BillTotals {
  const subtotal = lines.reduce(
    (sum, line) => sum.add(new Decimal(line.unitPrice).mul(line.quantity)),
    new Decimal(0),
  );

  let discountAmount = new Decimal(0);
  if (discount) {
    discountAmount =
      discount.type === "PERCENTAGE"
        ? subtotal.mul(new Decimal(discount.value)).div(100)
        : new Decimal(discount.value);
  }
  discountAmount = Decimal.min(discountAmount, subtotal);

  const taxable = subtotal.sub(discountAmount);
  const taxRate = new Decimal(settings.taxRate);
  const taxAmount = settings.taxInclusive
    ? taxable.sub(taxable.div(new Decimal(1).add(taxRate.div(100))))
    : taxable.mul(taxRate).div(100);

  const serviceChargeRate = new Decimal(settings.serviceChargeRate ?? 0);
  const serviceCharge = taxable.mul(serviceChargeRate).div(100);

  const raw = settings.taxInclusive
    ? taxable.add(serviceCharge)
    : taxable.add(taxAmount).add(serviceCharge);
  const total = raw.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  const roundOff = total.sub(raw);

  return { subtotal, discountAmount, taxAmount, serviceCharge, roundOff, total };
}

export function linePrice(
  basePrice: Prisma.Decimal | number | string,
  variantPriceDelta: Prisma.Decimal | number | string | null | undefined,
  modifierPriceDeltas: (Prisma.Decimal | number | string)[],
): Prisma.Decimal {
  return modifierPriceDeltas.reduce(
    (sum: Prisma.Decimal, delta) => sum.add(new Decimal(delta)),
    new Decimal(basePrice).add(new Decimal(variantPriceDelta ?? 0)),
  );
}
