def insert_at(items, index, value):
    items.append(None)
    moves = 0
    for i in range(len(items) - 1, index, -1):
        items[i] = items[i - 1]
        moves += 1
    items[index] = value
    return moves

def remove_at(items, index):
    moves = 0
    for i in range(index, len(items) - 1):
        items[i] = items[i + 1]
        moves += 1
    items.pop()
    return moves
