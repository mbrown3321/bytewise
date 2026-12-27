def price_of(menu, item):
    return menu.get(item, 0)

def count_words(words):
    counts = {}
    for word in words:
        counts[word] = counts.get(word, 0) + 1
    return counts

def cheap_items(menu, limit):
    names = []
    for name, price in menu.items():
        if price <= limit:
            names.append(name)
    return names
