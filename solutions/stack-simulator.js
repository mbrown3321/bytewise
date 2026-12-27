// replace
function totals(events, frameSizes) {
  const stack = [];
  let total = 0;
  return events.map((event) => {
    if (event === "return") {
      total -= stack.pop();
    } else {
      stack.push(frameSizes[event]);
      total += frameSizes[event];
    }
    return total;
  });
}

function peakUsage(events, frameSizes) {
  return Math.max(0, ...totals(events, frameSizes));
}

function overflowAt(events, frameSizes, limit) {
  const index = totals(events, frameSizes).findIndex((total) => total > limit);
  return index === -1 ? null : index;
}
