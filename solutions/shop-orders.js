function cityOf(order) {
  return order["address"]?.["city"] ?? "unknown";
}

function addToOrder(order, name, price) {
  for (const item of order["items"]) {
    if (item["name"] === name) {
      item["quantity"] += 1;
      return;
    }
  }
  order["items"].push({ name: name, price: price, quantity: 1 });
}

function totalFromJson(text) {
  let total = 0;
  for (const order of JSON.parse(text)) {
    for (const item of order["items"]) {
      total += item["price"] * item["quantity"];
    }
  }
  return total;
}
