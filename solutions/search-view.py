# replace
def element(tag, *children):
    return {"tag": tag, "children": list(children)}

def view(state):
    query = state["query"].lower()
    matches = sorted(
        (product for product in state["products"] if query in product["name"].lower()),
        key=lambda product: product["name"],
    )
    count = len(matches)
    summary = element("p", f"{count} result" if count == 1 else f"{count} results")
    if not matches:
        return element("section", summary, element("p", f'No matches for "{state["query"]}"'))
    items = [
        element("li", product["name"] if product["in_stock"] else product["name"] + " (sold out)")
        for product in matches
    ]
    return element("section", summary, element("ul", *items))
