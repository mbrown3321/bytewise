import json

def parse_quantity(text):
    quantity = int(text)
    if quantity < 1:
        raise ValueError(f"quantity must be at least 1, not {text}")
    return quantity

def total_quantity(texts):
    total = 0
    for text in texts:
        try:
            total += parse_quantity(text)
        except ValueError:
            pass
    return total

def load_items(text):
    try:
        order = json.loads(text)
    except json.JSONDecodeError:
        return []
    return order["items"]
