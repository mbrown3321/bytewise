# replace
VOID_TAGS = {"br", "hr"}

def to_html(node):
    if isinstance(node, str):
        return node.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    tag = node["tag"]
    if tag in VOID_TAGS:
        return f"<{tag}>"
    return f"<{tag}>" + "".join(to_html(child) for child in node["children"]) + f"</{tag}>"
