# replace
def deepest(comment):
    return 1 + max((deepest(reply) for reply in comment["replies"]), default=0)

def path_to(comment, target_id):
    if comment["id"] == target_id:
        return [comment["id"]]
    for reply in comment["replies"]:
        path = path_to(reply, target_id)
        if path is not None:
            return [comment["id"]] + path
    return None
