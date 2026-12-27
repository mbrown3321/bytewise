# replace
def walk(events, frame_sizes):
    stack = []
    total = 0
    for event in events:
        if event == "return":
            total -= stack.pop()
        else:
            stack.append(frame_sizes[event])
            total += frame_sizes[event]
        yield total

def peak_usage(events, frame_sizes):
    return max(walk(events, frame_sizes), default=0)

def overflow_at(events, frame_sizes, limit):
    for index, total in enumerate(walk(events, frame_sizes)):
        if total > limit:
            return index
    return None
