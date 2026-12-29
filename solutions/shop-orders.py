import json

def city_of(order):
    return order.get("address", {}).get("city", "unknown")

def add_to_order(order, name, price):
    for item in order["items"]:
        if item["name"] == name:
            item["quantity"] += 1
            return
    order["items"].append({"name": name, "price": price, "quantity": 1})

def total_from_json(text):
    total = 0
    for order in json.loads(text):
        for item in order["items"]:
            total += item["price"] * item["quantity"]
    return total
