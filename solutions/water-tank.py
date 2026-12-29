# replace
class Tank:
    def __init__(self, capacity):
        self.capacity = capacity
        self.level = 0

    def fill(self, amount):
        if self.level + amount > self.capacity:
            raise ValueError(f"only {self.capacity - self.level} litres will fit")
        self.level += amount

    def drain(self, amount):
        if amount > self.level:
            amount = self.level
        self.level -= amount
        return amount

    def percent_full(self):
        return self.level / self.capacity * 100
