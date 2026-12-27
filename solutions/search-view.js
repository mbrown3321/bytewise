// replace
function element(tag, ...children) {
  return { tag, children };
}

function view(state) {
  const query = state.query.toLowerCase();
  const matches = state.products
    .filter((product) => product.name.toLowerCase().includes(query))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const count = matches.length;
  const summary = element("p", count === 1 ? "1 result" : `${count} results`);
  if (count === 0) {
    return element("section", summary, element("p", `No matches for "${state.query}"`));
  }
  const items = matches.map((product) =>
    element("li", product.inStock ? product.name : `${product.name} (sold out)`),
  );
  return element("section", summary, element("ul", ...items));
}
