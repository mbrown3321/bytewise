// replace
function hashString(text) {
  let h = 0;
  for (const character of text) {
    h = (h * 31 + character.charCodeAt(0)) % 1_000_000_007;
  }
  return h;
}

class HashMap {
  constructor(bucketCount = 4) {
    this.buckets = Array.from({ length: bucketCount }, () => []);
  }

  bucketFor(key) {
    return this.buckets[hashString(key) % this.buckets.length];
  }

  put(key, value) {
    const bucket = this.bucketFor(key);
    for (const pair of bucket) {
      if (pair[0] === key) {
        pair[1] = value;
        return;
      }
    }
    bucket.push([key, value]);
  }

  get(key) {
    for (const pair of this.bucketFor(key)) {
      if (pair[0] === key) {
        return pair[1];
      }
    }
    return undefined;
  }

  remove(key) {
    const bucket = this.bucketFor(key);
    const index = bucket.findIndex((pair) => pair[0] === key);
    if (index !== -1) {
      bucket.splice(index, 1);
    }
  }

  size() {
    return this.buckets.reduce((total, bucket) => total + bucket.length, 0);
  }
}
