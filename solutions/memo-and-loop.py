# replace
def count_ways(n, steps):
    ways = [1] + [0] * n
    for stairs in range(1, n + 1):
        ways[stairs] = sum(ways[stairs - step] for step in steps if step <= stairs)
    return ways[n]

def total_size(folder):
    total = 0
    stack = [folder]
    while stack:
        for entry in stack.pop().values():
            if isinstance(entry, dict):
                stack.append(entry)
            else:
                total += entry
    return total
