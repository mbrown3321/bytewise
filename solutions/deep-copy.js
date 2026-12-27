// replace
function deepCopy(value) {
  if (Array.isArray(value)) return value.map(deepCopy);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, deepCopy(item)]));
  }
  return value;
}

function containers(value, found) {
  if (value !== null && typeof value === "object") {
    found.push(value);
    for (const item of Object.values(value)) containers(item, found);
  }
  return found;
}

function sharesAnything(a, b) {
  const seen = new Set(containers(a, []));
  return containers(b, []).some((obj) => seen.has(obj));
}
