# replace
from collections import deque

def build_order(graph):
    waiting = {node: 0 for node in graph}
    for dependents in graph.values():
        for dependent in dependents:
            waiting[dependent] += 1
    queue = deque(node for node in graph if waiting[node] == 0)
    order = []
    while queue:
        node = queue.popleft()
        order.append(node)
        for dependent in graph[node]:
            waiting[dependent] -= 1
            if waiting[dependent] == 0:
                queue.append(dependent)
    return order if len(order) == len(graph) else None
