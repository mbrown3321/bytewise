// replace
function resolve(refs, commits, name) {
  const m = name.match(/^(.+?)(?:~(\d+)|(\^))?$/);
  const base = m[1];
  const steps = m[2] ? Number(m[2]) : m[3] ? 1 : 0;
  let target = null;
  for (const prefix of ["", "refs/tags/", "refs/heads/", "refs/remotes/"]) {
    if (prefix + base in refs) {
      target = refs[prefix + base];
      break;
    }
  }
  if (target === null) target = base in commits ? base : null;
  while (target !== null && target.startsWith("ref: ")) target = refs[target.slice(5)] ?? null;
  if (!(target in commits)) return null;
  for (let i = 0; i < steps; i++) {
    const parents = commits[target];
    if (parents.length === 0) return null;
    target = parents[0];
  }
  return target;
}

function unreachable(refs, commits) {
  const seen = new Set();
  const stack = Object.values(refs).filter((v) => !v.startsWith("ref: "));
  while (stack.length) {
    const c = stack.pop();
    if (seen.has(c) || !(c in commits)) continue;
    seen.add(c);
    stack.push(...commits[c]);
  }
  return Object.keys(commits).filter((c) => !seen.has(c)).sort();
}
