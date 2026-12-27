// replace
let current = null; // the effect that's running now

function signal(value) {
  const effects = new Set();

  function read() {
    if (current) effects.add(current);
    return value;
  }

  function write(newValue) {
    if (newValue === value) return;
    value = newValue;
    for (const run of [...effects]) run();
  }

  return [read, write];
}

function effect(fn) {
  let stopped = false;

  function run() {
    if (stopped) return;
    const previous = current;
    current = run;
    try {
      fn();
    } finally {
      current = previous;
    }
  }

  function stop() {
    stopped = true;
  }

  run();
  return stop;
}
