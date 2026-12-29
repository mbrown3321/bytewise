function parseQuantity(text) {
  let quantity = Number(text);
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new Error(`quantity must be a whole number from 1, not "${text}"`);
  }
  return quantity;
}

function totalQuantity(texts) {
  let total = 0;
  for (const text of texts) {
    try {
      total += parseQuantity(text);
    } catch (error) {
      // Skip it.
    }
  }
  return total;
}

function loadItems(text) {
  let order;
  try {
    order = JSON.parse(text);
  } catch (error) {
    return [];
  }
  if (!Object.hasOwn(order, "items")) {
    throw new Error("the order has no items");
  }
  return order["items"];
}
