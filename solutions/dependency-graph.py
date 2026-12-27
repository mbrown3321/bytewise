# replace
def build_graph(nodes, edges, directed):
    graph = {node: [] for node in nodes}
    for source, target in edges:
        graph[source].append(target)
        if not directed:
            graph[target].append(source)
    return graph

def starting_points(graph):
    pointed_at = set()
    for neighbors in graph.values():
        pointed_at.update(neighbors)
    return [node for node in graph if node not in pointed_at]
