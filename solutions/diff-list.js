// replace
function diffList(oldItems, newItems) {
  const oldTexts = new Map(oldItems.map((item) => [item.key, item.text]));
  const newTexts = new Map(newItems.map((item) => [item.key, item.text]));
  const added = newItems.filter((item) => !oldTexts.has(item.key)).map((item) => item.key);
  const removed = oldItems.filter((item) => !newTexts.has(item.key)).map((item) => item.key);
  const changed = newItems
    .filter((item) => oldTexts.has(item.key) && oldTexts.get(item.key) !== item.text)
    .map((item) => item.key);
  const keptOld = oldItems.filter((item) => newTexts.has(item.key)).map((item) => item.key);
  const keptNew = newItems.filter((item) => oldTexts.has(item.key)).map((item) => item.key);
  const reordered = keptOld.some((key, i) => key !== keptNew[i]);
  return { added, removed, changed, reordered };
}
