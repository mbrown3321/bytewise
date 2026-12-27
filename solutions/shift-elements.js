function insertAt(items, index, value) {
  items.push(undefined);
  let moves = 0;
  for (let i = items.length - 1; i > index; i--) {
    items[i] = items[i - 1];
    moves += 1;
  }
  items[index] = value;
  return moves;
}

function removeAt(items, index) {
  let moves = 0;
  for (let i = index; i < items.length - 1; i++) {
    items[i] = items[i + 1];
    moves += 1;
  }
  items.pop();
  return moves;
}
