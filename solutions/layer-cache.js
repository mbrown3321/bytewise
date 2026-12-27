// replace
function stepsToRerun(steps, changed) {
  let dirty = false;
  return steps.filter((s) => (dirty ||= s.files.some((f) => changed.includes(f)))).map((s) => s.instruction);
}
