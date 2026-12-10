/** Formats console arguments the way a reader expects to see them in a console. */
export function formatArgs(args: readonly unknown[]): string {
  return args
    .map((a) => (typeof a === "string" ? a : formatValue(a)))
    .join(" ");
}

const MAX_DEPTH = 4;

export function formatValue(
  value: unknown,
  depth = 0,
  seen = new Set<object>(),
): string {
  switch (typeof value) {
    case "string":
      return JSON.stringify(value);
    case "bigint":
      return `${value}n`;
    case "symbol":
      return value.toString();
    case "function":
      return value.name
        ? `[Function: ${value.name}]`
        : "[Function (anonymous)]";
    case "undefined":
      return "undefined";
    case "number":
      return Object.is(value, -0) ? "-0" : String(value);
    case "boolean":
      return String(value);
  }
  if (value === null) return "null";
  const obj = value as object;
  if (obj instanceof Error) return `${obj.name}: ${obj.message}`;
  if (obj instanceof Date)
    return Number.isNaN(obj.getTime()) ? "Invalid Date" : obj.toISOString();
  if (obj instanceof RegExp) return String(obj);
  if (seen.has(obj)) return "[Circular]";
  if (depth >= MAX_DEPTH) return Array.isArray(obj) ? "[Array]" : "[Object]";

  seen.add(obj);
  const inner = (v: unknown) => formatValue(v, depth + 1, seen);
  let out: string;
  if (Array.isArray(obj)) {
    out = `[${Array.from(obj, inner).join(", ")}]`;
  } else if (obj instanceof Map) {
    out = `Map(${obj.size}) ${braces([...obj].map(([k, v]) => `${inner(k)} => ${inner(v)}`))}`;
  } else if (obj instanceof Set) {
    out = `Set(${obj.size}) ${braces([...obj].map(inner))}`;
  } else {
    const entries = Object.entries(obj).map(
      ([k, v]) => `${formatKey(k)}: ${inner(v)}`,
    );
    const ctor = Object.getPrototypeOf(obj)?.constructor;
    const name = ctor && ctor !== Object ? `${ctor.name} ` : "";
    out = name + braces(entries);
  }
  seen.delete(obj);
  return out;
}

function braces(items: string[]): string {
  return items.length ? `{ ${items.join(", ")} }` : "{}";
}

function formatKey(key: string): string {
  return /^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key);
}
