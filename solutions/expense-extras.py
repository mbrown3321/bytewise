def biggest(expenses):
    if len(expenses) == 0:
        return None
    result = expenses[0]
    for expense in expenses:
        if expense["amount"] > result["amount"]:
            result = expense
    return result

def over_budget(expenses, budgets):
    totals = totals_by_category(expenses)
    over = []
    for category, limit in budgets.items():
        if totals.get(category, 0) > limit:
            over.append(category)
    return over

def rename_category(expenses, old, new):
    count = 0
    for expense in expenses:
        if expense["category"] == old:
            expense["category"] = new
            count += 1
    return count
