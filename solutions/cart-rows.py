# replace
def row(props):
    name = props["name"]
    quantity = props["quantity"]
    on_change = props["on_change"]
    return {
        "text": f"{quantity} x {name}",
        "plus": lambda: on_change(name, quantity + 1),
        "minus": lambda: on_change(name, quantity - 1),
    }

class Cart:
    def __init__(self, items):
        self.items = items

    def change_quantity(self, name, quantity):
        if quantity == 0:
            self.items = [item for item in self.items if item["name"] != name]
        else:
            self.items = [
                {**item, "quantity": quantity} if item["name"] == name else item
                for item in self.items
            ]

    def view(self):
        rows = [
            row({"name": item["name"], "quantity": item["quantity"], "on_change": self.change_quantity})
            for item in self.items
        ]
        total = sum(item["price"] * item["quantity"] for item in self.items)
        return {"rows": rows, "total": f"${total}"}
