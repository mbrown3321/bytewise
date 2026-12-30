function biggest(expenses) {
  if (expenses.length === 0) {
    return null;
  }
  let result = expenses[0];
  for (const expense of expenses) {
    if (expense["amount"] > result["amount"]) {
      result = expense;
    }
  }
  return result;
}

function overBudget(expenses, budgets) {
  const totals = totalsByCategory(expenses);
  const over = [];
  for (const [category, limit] of Object.entries(budgets)) {
    if ((totals[category] ?? 0) > limit) {
      over.push(category);
    }
  }
  return over;
}

function renameCategory(expenses, oldName, newName) {
  let count = 0;
  for (const expense of expenses) {
    if (expense["category"] === oldName) {
      expense["category"] = newName;
      count += 1;
    }
  }
  return count;
}
