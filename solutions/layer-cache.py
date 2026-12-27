# replace
def steps_to_rerun(steps, changed):
    out, dirty = [], False
    for s in steps:
        if any(f in changed for f in s["files"]):
            dirty = True
        if dirty:
            out.append(s["instruction"])
    return out
