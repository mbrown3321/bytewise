# replace
def files_under(store, object_id, prefix):
    obj = store[object_id]
    if obj["type"] == "blob":
        return [prefix]
    paths = []
    for name, child in obj["entries"].items():
        paths += files_under(store, child, f"{prefix}/{name}")
    return paths

def changed_files(store, old_tree, new_tree, prefix=""):
    old_entries = store[old_tree]["entries"] if old_tree else {}
    new_entries = store[new_tree]["entries"] if new_tree else {}
    changed = []
    for name in old_entries.keys() | new_entries.keys():
        old_id, new_id = old_entries.get(name), new_entries.get(name)
        if old_id == new_id:
            continue
        path = f"{prefix}{name}"
        old_is_tree = old_id is not None and store[old_id]["type"] == "tree"
        new_is_tree = new_id is not None and store[new_id]["type"] == "tree"
        if old_is_tree and new_is_tree:
            changed += changed_files(store, old_id, new_id, path + "/")
            continue
        for object_id in (old_id, new_id):
            if object_id is not None:
                changed += files_under(store, object_id, path)
    return sorted(set(changed))

def count_objects(store, commit):
    seen = set()
    stack = [commit]
    while stack:
        object_id = stack.pop()
        if object_id in seen:
            continue
        seen.add(object_id)
        obj = store[object_id]
        if obj["type"] == "commit":
            stack += [obj["tree"], *obj["parents"]]
        elif obj["type"] == "tree":
            stack += obj["entries"].values()
    return len(seen)
