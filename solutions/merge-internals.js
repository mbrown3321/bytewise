// replace
function ancestors(commits, start) {
  const seen = new Set();
  const stack = [start];
  while (stack.length) {
    const c = stack.pop();
    if (!seen.has(c)) {
      seen.add(c);
      stack.push(...commits[c]);
    }
  }
  return seen;
}

function mergeBase(commits, a, b) {
  const fromB = ancestors(commits, b);
  const common = [...ancestors(commits, a)].filter((c) => fromB.has(c));
  return common.find((c) => !common.some((d) => d !== c && ancestors(commits, d).has(c))) ?? null;
}

function mergeFiles(base, ours, theirs) {
  const files = {};
  const conflicts = [];
  for (const path of new Set([...Object.keys(base), ...Object.keys(ours), ...Object.keys(theirs)])) {
    const [b, o, t] = [base[path], ours[path], theirs[path]];
    let result;
    if (o === t) result = o;
    else if (o === b) result = t;
    else if (t === b) result = o;
    else {
      conflicts.push(path);
      continue;
    }
    if (result !== undefined) files[path] = result;
  }
  return { files, conflicts: conflicts.sort() };
}
