# replace
import re

def resolve(refs, commits, name):
    m = re.fullmatch(r"(.+?)(?:~(\d+)|(\^))?", name)
    base, steps = m.group(1), int(m.group(2)) if m.group(2) else (1 if m.group(3) else 0)
    target = None
    for prefix in ["", "refs/tags/", "refs/heads/", "refs/remotes/"]:
        if prefix + base in refs:
            target = refs[prefix + base]
            break
    if target is None:
        target = base if base in commits else None
    while target is not None and target.startswith("ref: "):
        target = refs.get(target[5:])
    if target not in commits:
        return None
    for _ in range(steps):
        parents = commits[target]
        if not parents:
            return None
        target = parents[0]
    return target

def unreachable(refs, commits):
    seen = set()
    stack = [v for v in refs.values() if not v.startswith("ref: ")]
    while stack:
        c = stack.pop()
        if c in seen or c not in commits:
            continue
        seen.add(c)
        stack.extend(commits[c])
    return sorted(c for c in commits if c not in seen)
