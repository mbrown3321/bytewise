// replace
function buildGraph(nodes, edges, directed) {
  const graph = new Map(nodes.map((node) => [node, []]));
  for (const [source, target] of edges) {
    graph.get(source).push(target);
    if (!directed) graph.get(target).push(source);
  }
  return graph;
}

function startingPoints(graph) {
  const pointedAt = new Set([...graph.values()].flat());
  return [...graph.keys()].filter((node) => !pointedAt.has(node));
}
