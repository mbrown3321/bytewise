// replace
function filesUnder(store, id, prefix) {
  const obj = store[id];
  if (obj.type === "blob") return [prefix];
  return Object.entries(obj.entries).flatMap(([name, child]) => filesUnder(store, child, `${prefix}/${name}`));
}

function changedFiles(store, oldTree, newTree, prefix = "") {
  const oldEntries = store[oldTree].entries;
  const newEntries = store[newTree].entries;
  const changed = [];
  for (const name of new Set([...Object.keys(oldEntries), ...Object.keys(newEntries)])) {
    const oldId = oldEntries[name];
    const newId = newEntries[name];
    if (oldId === newId) continue;
    const path = prefix + name;
    const oldIsTree = oldId !== undefined && store[oldId].type === "tree";
    const newIsTree = newId !== undefined && store[newId].type === "tree";
    if (oldIsTree && newIsTree) {
      changed.push(...changedFiles(store, oldId, newId, path + "/"));
      continue;
    }
    for (const id of [oldId, newId]) {
      if (id !== undefined) changed.push(...filesUnder(store, id, path));
    }
  }
  return [...new Set(changed)].sort();
}

function countObjects(store, commit) {
  const seen = new Set();
  const stack = [commit];
  while (stack.length > 0) {
    const id = stack.pop();
    if (seen.has(id)) continue;
    seen.add(id);
    const obj = store[id];
    if (obj.type === "commit") stack.push(obj.tree, ...obj.parents);
    else if (obj.type === "tree") stack.push(...Object.values(obj.entries));
  }
  return seen.size;
}
