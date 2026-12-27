function priceOf(menu, item) {
  return menu[item] ?? 0;
}

function countWords(words) {
  const counts = {};
  for (const word of words) {
    counts[word] = (counts[word] ?? 0) + 1;
  }
  return counts;
}

function cheapItems(menu, limit) {
  const names = [];
  for (const [name, price] of Object.entries(menu)) {
    if (price <= limit) {
      names.push(name);
    }
  }
  return names;
}
