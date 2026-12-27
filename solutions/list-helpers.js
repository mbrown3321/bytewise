function lastItem(items) {
  return items.at(-1);
}

function addIfMissing(items, item) {
  if (!items.includes(item)) {
    items.push(item);
  }
  return items;
}

function replaceFirst(items, item) {
  items[0] = item;
  return items;
}
