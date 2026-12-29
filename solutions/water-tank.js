// replace
class Tank {
  constructor(capacity) {
    this.capacity = capacity;
    this.level = 0;
  }

  fill(amount) {
    if (this.level + amount > this.capacity) {
      throw new Error(`only ${this.capacity - this.level} litres will fit`);
    }
    this.level += amount;
  }

  drain(amount) {
    if (amount > this.level) {
      amount = this.level;
    }
    this.level -= amount;
    return amount;
  }

  percentFull() {
    return (this.level / this.capacity) * 100;
  }
}
