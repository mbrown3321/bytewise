function countUnique(items) {
  return new Set(items).size;
}

function firstRepeat(items) {
  const seen = new Set();
  for (const item of items) {
    if (seen.has(item)) {
      return item;
    }
    seen.add(item);
  }
  return null;
}

function firstAndLast(items) {
  return [items[0], items.at(-1)];
}
