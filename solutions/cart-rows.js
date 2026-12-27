// replace
function row({ name, quantity, onChange }) {
  return {
    text: `${quantity} x ${name}`,
    plus: () => onChange(name, quantity + 1),
    minus: () => onChange(name, quantity - 1),
  };
}

class Cart {
  constructor(items) {
    this.items = items;
  }

  changeQuantity(name, quantity) {
    if (quantity === 0) {
      this.items = this.items.filter((item) => item.name !== name);
    } else {
      this.items = this.items.map((item) =>
        item.name === name ? { ...item, quantity } : item,
      );
    }
  }

  view() {
    const rows = this.items.map((item) =>
      row({
        name: item.name,
        quantity: item.quantity,
        onChange: (name, quantity) => this.changeQuantity(name, quantity),
      }),
    );
    const total = this.items.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0,
    );
    return { rows, total: "$" + total };
  }
}
