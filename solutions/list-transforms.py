def price_labels(products):
    return [f"{product['name']}: {product['price']}" for product in products]

def names_in_stock(products):
    return [product["name"] for product in products if product["stock"] > 0]

def keep(items, test):
    return [item for item in items if test(item)]
