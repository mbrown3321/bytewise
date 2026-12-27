
def dispatch(target, event):
    event["target"] = target
    node = target
    while node is not None:
        event["current_target"] = node
        for handler in node.handlers.get(event["type"], []):
            handler(event)
        if event.get("stopped"):
            return
        node = node.parent
