# replace
def ancestors(commits, start):
    seen, stack = set(), [start]
    while stack:
        c = stack.pop()
        if c not in seen:
            seen.add(c)
            stack.extend(commits[c])
    return seen

def merge_base(commits, a, b):
    common = ancestors(commits, a) & ancestors(commits, b)
    for c in common:
        if not any(c != d and c in ancestors(commits, d) for d in common):
            return c
    return None

def merge_files(base, ours, theirs):
    files, conflicts = {}, []
    for path in set(base) | set(ours) | set(theirs):
        b, o, t = base.get(path), ours.get(path), theirs.get(path)
        if o == t:
            result = o
        elif o == b:
            result = t
        elif t == b:
            result = o
        else:
            conflicts.append(path)
            continue
        if result is not None:
            files[path] = result
    return {"files": files, "conflicts": sorted(conflicts)}
