// replace
function buildOrder(graph) {
  const waiting = new Map([...graph.keys()].map((node) => [node, 0]));
  for (const dependents of graph.values()) {
    for (const dependent of dependents) {
      waiting.set(dependent, waiting.get(dependent) + 1);
    }
  }
  const queue = [...graph.keys()].filter((node) => waiting.get(node) === 0);
  const order = [];
  let head = 0;
  while (head < queue.length) {
    const node = queue[head++];
    order.push(node);
    for (const dependent of graph.get(node)) {
      waiting.set(dependent, waiting.get(dependent) - 1);
      if (waiting.get(dependent) === 0) queue.push(dependent);
    }
  }
  return order.length === graph.size ? order : null;
}
