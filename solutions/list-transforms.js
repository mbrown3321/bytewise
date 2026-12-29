function priceLabels(products) {
  return products.map((product) => `${product["name"]}: ${product["price"]}`);
}

function namesInStock(products) {
  return products
    .filter((product) => product["stock"] > 0)
    .map((product) => product["name"]);
}

function keep(items, test) {
  return items.filter(test);
}
