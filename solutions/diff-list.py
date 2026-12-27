# replace
def diff_list(old, new):
    old_texts = {item["key"]: item["text"] for item in old}
    new_texts = {item["key"]: item["text"] for item in new}
    added = [item["key"] for item in new if item["key"] not in old_texts]
    removed = [item["key"] for item in old if item["key"] not in new_texts]
    changed = [
        item["key"]
        for item in new
        if item["key"] in old_texts and old_texts[item["key"]] != item["text"]
    ]
    kept_old = [item["key"] for item in old if item["key"] in new_texts]
    kept_new = [item["key"] for item in new if item["key"] in old_texts]
    return {
        "added": added,
        "removed": removed,
        "changed": changed,
        "reordered": kept_old != kept_new,
    }
