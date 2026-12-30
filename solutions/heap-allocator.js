// replace
class Heap {
  constructor(size) {
    this.size = size;
    this.blocks = []; // { address, size } of each block in use, in address order
  }

  malloc(size) {
    let address = 0;
    for (const [index, block] of this.blocks.entries()) {
      if (block.address - address >= size) {
        this.blocks.splice(index, 0, { address, size });
        return address;
      }
      address = block.address + block.size;
    }
    if (this.size - address >= size) {
      this.blocks.push({ address, size });
      return address;
    }
    return null;
  }

  free(address) {
    const index = this.blocks.findIndex((block) => block.address === address);
    if (index === -1) {
      throw new Error(`no block starts at ${address}`);
    }
    this.blocks.splice(index, 1);
  }
}
