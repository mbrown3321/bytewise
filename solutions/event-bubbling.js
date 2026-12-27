
dispatch = function (target, event) {
  event.target = target;
  for (let node = target; node !== null; node = node.parent) {
    event.currentTarget = node;
    for (const handler of node.handlers[event.type] ?? []) handler(event);
    if (event.stopped) return;
  }
};
