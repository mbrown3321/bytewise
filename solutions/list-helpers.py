def last_item(items):
    return items[-1]

def add_if_missing(items, item):
    if item not in items:
        items.append(item)
    return items

def replace_first(items, item):
    items[0] = item
    return items
