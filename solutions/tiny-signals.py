# replace
current = None  # the effect that's running now

def signal(value):
    effects = []

    def read():
        if current is not None and current not in effects:
            effects.append(current)
        return value

    def write(new_value):
        nonlocal value
        if new_value == value:
            return
        value = new_value
        for run in list(effects):
            run()

    return read, write

def effect(function):
    stopped = False

    def run():
        global current
        if stopped:
            return
        previous = current
        current = run
        try:
            function()
        finally:
            current = previous

    def stop():
        nonlocal stopped
        stopped = True

    run()
    return stop
