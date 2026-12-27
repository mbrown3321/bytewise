def count_unique(items):
    return len(set(items))

def first_repeat(items):
    seen = set()
    for item in items:
        if item in seen:
            return item
        seen.add(item)
    return None

def first_and_last(items):
    return items[0], items[-1]
