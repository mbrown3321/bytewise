// replace
function countWays(n, steps) {
  const memo = new Map();
  function ways(stairs) {
    if (stairs === 0) return 1;
    if (!memo.has(stairs)) {
      let total = 0;
      for (const step of steps) {
        if (step <= stairs) total += ways(stairs - step);
      }
      memo.set(stairs, total);
    }
    return memo.get(stairs);
  }
  return ways(n);
}

function totalSize(folder) {
  let total = 0;
  const stack = [folder];
  while (stack.length > 0) {
    for (const entry of Object.values(stack.pop())) {
      if (typeof entry === "object") stack.push(entry);
      else total += entry;
    }
  }
  return total;
}
