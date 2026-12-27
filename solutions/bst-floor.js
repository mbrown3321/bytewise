// replace
class Node {
  constructor(value) {
    this.value = value;
    this.left = null;
    this.right = null;
  }
}

class BST {
  constructor() {
    this.root = null;
  }

  insert(value) {
    if (this.root === null) {
      this.root = new Node(value);
      return;
    }
    let node = this.root;
    while (node.value !== value) {
      const side = value < node.value ? "left" : "right";
      if (node[side] === null) {
        node[side] = new Node(value);
        return;
      }
      node = node[side];
    }
  }

  contains(value) {
    let node = this.root;
    while (node !== null) {
      if (value === node.value) return true;
      node = value < node.value ? node.left : node.right;
    }
    return false;
  }

  floor(value) {
    let best = null;
    let node = this.root;
    while (node !== null) {
      if (node.value <= value) {
        best = node.value;
        node = node.right;
      } else {
        node = node.left;
      }
    }
    return best;
  }
}
