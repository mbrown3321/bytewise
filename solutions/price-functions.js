function ticketPrice(age) {
  if (age < 5) {
    return 0;
  }
  if (age < 18) {
    return 6;
  }
  if (age >= 65) {
    return 7;
  }
  return 10;
}

function totalCost(price, quantity = 1) {
  return price * quantity;
}
