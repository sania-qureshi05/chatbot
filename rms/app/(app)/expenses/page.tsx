import { requireCurrentUser } from "@/lib/auth/currentUser";
import { listExpenses } from "@/lib/services/expenses";
import { PageHeader } from "@/components/layout/page-header";
import { ExpensesManager, type SerializedExpense } from "@/components/expenses/expenses-manager";

export default async function ExpensesPage() {
  const user = await requireCurrentUser();
  const expenses = await listExpenses(user.restaurantId);

  return (
    <div>
      <PageHeader title="Expenses" sub="Non-inventory costs — rent, utilities, salaries, and more" />
      <ExpensesManager initialExpenses={serialize(expenses)} />
    </div>
  );
}

function serialize(value: unknown): SerializedExpense[] {
  return JSON.parse(JSON.stringify(value));
}
