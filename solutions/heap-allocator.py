# replace
class Heap:
    def __init__(self, size):
        self.size = size
        self.blocks = []  # (address, size) of each block in use, in address order

    def malloc(self, size):
        address = 0
        for index, (start, length) in enumerate(self.blocks):
            if start - address >= size:
                self.blocks.insert(index, (address, size))
                return address
            address = start + length
        if self.size - address >= size:
            self.blocks.append((address, size))
            return address
        return None

    def free(self, address):
        for index, (start, _) in enumerate(self.blocks):
            if start == address:
                self.blocks.pop(index)
                return
        raise ValueError(f"no block starts at {address}")
