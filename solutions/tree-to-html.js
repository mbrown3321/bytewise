// replace
const VOID_TAGS = new Set(["br", "hr"]);
function toHtml(node) {
  if (typeof node === "string") {
    return node.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  }
  if (VOID_TAGS.has(node.tag)) return `<${node.tag}>`;
  return `<${node.tag}>${node.children.map(toHtml).join("")}</${node.tag}>`;
}
