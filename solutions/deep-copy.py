# replace
def deep_copy(value):
    if isinstance(value, list):
        return [deep_copy(item) for item in value]
    if isinstance(value, dict):
        return {key: deep_copy(item) for key, item in value.items()}
    return value

def containers(value, found):
    if isinstance(value, (list, dict)):
        found.append(value)
        items = value.values() if isinstance(value, dict) else value
        for item in items:
            containers(item, found)
    return found

def shares_anything(a, b):
    seen = {id(obj) for obj in containers(a, [])}
    return any(id(obj) in seen for obj in containers(b, []))
