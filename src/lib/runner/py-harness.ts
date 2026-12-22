import { USER_FILE } from "./py-traceback";

/**
 * Python that runs once after Pyodide loads, with `read_input` bound to the
 * worker's readInput. Kept out of the worker so it can be tested with Pyodide
 * in Node.
 *
 * Each run gets fresh globals, pristine builtins and asyncio, the original
 * standard streams and recursion limit, and none of the previous run's imports
 * or leftover objects. Changes a reader makes inside other modules that were
 * already loaded (`time.sleep = None`) do last until the worker restarts.
 */
export const HARNESS = `
import asyncio, builtins, gc, itertools, linecache, sys, time

def input(prompt=""):
    sys.stdout.flush()
    ok, text = read_input(str(prompt)).to_py()
    if not ok:
        raise RuntimeError(text)
    return text

builtins.input = input
_streams = (sys.stdin, sys.stdout, sys.stderr)
_recursion_limit = sys.getrecursionlimit()
_modules = set(sys.modules)
_sleep = time.sleep

# Pyodide's own event loop hands control back to JavaScript to wait, which a
# program run with the synchronous runPython can't do. So asyncio gets an
# ordinary loop that runs to completion here and sleeps between timers.
#
# This relies on private asyncio names (the loop's _selector and the event loop
# policy). Policies are due to be removed in Python 3.16; when Pyodide gets
# there, replace asyncio.new_event_loop instead.
class _Waiter:
    """Stands in for a selector: there's no I/O, so it only waits for timers."""
    def select(self, timeout=None):
        if timeout is None:
            raise RuntimeError("Every task is waiting for something that will never happen, so the program can't finish.")
        if timeout > 0:
            _sleep(timeout)
        return []

class _EventLoop(asyncio.BaseEventLoop):
    def __init__(self):
        super().__init__()
        self._selector = _Waiter()

    def create_task(self, coro, *, name=None, **kwargs):
        # Python's own count of unnamed tasks would carry on from the last run.
        if name is None:
            name = f"Task-{next(_task_numbers)}"
        return super().create_task(coro, name=name, **kwargs)

    def run_in_executor(self, executor, func, *args):
        # There are no threads here, so asyncio.to_thread runs the call now.
        future = self.create_future()
        try:
            future.set_result(func(*args))
        except (SystemExit, KeyboardInterrupt):
            raise
        except BaseException as error:
            future.set_exception(error)
        return future

    def _process_events(self, events):
        pass

    def _write_to_self(self):
        pass

class _EventLoopPolicy(asyncio.events._BaseDefaultEventLoopPolicy):
    _loop_factory = _EventLoop

# Pyodide replaces asyncio.run with its own version.
asyncio.run = asyncio.runners.run
asyncio.EventLoop = asyncio.SelectorEventLoop = _EventLoop
_pristine = [(module, dict(module.__dict__)) for module in (builtins, asyncio)]

def _prepare(code):
    global _task_numbers
    for module, contents in _pristine:
        module.__dict__.clear()
        module.__dict__.update(contents)
    sys.stdin, sys.stdout, sys.stderr = _streams
    sys.setrecursionlimit(_recursion_limit)
    for name in set(sys.modules) - _modules:
        del sys.modules[name]
    _task_numbers = itertools.count(1)
    asyncio.events._set_event_loop_policy(_EventLoopPolicy())
    # Pyodide leaves its own loop marked as running.
    asyncio._set_running_loop(None)
    # Lets tracebacks show the reader's source lines.
    linecache.cache[${JSON.stringify(USER_FILE)}] = (len(code), None, code.splitlines(True), ${JSON.stringify(USER_FILE)})
    return {"__name__": "__main__", "__builtins__": builtins}

def _flush():
    for stream in _streams[1:]:
        stream.flush()

def _finish():
    """Frees what the program left behind, so that any messages about it (a
    task's unseen error, say) appear in this run and not a later one."""
    sys.stdin, sys.stdout, sys.stderr = _streams
    for name in ("last_exc", "last_type", "last_value", "last_traceback"):
        sys.__dict__.pop(name, None)
    gc.collect()
    _flush()
`;
