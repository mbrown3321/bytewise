// replace
function run(program, registers) {
  const labels = {};
  program.forEach(([name, label], index) => {
    if (name === "label") labels[label] = index;
  });

  const value = (operand) =>
    typeof operand === "string" ? registers[operand] : operand;

  let difference = 0; // the first value minus the second, from the last cmp
  let index = 0;
  while (index < program.length) {
    const [name, first, second] = program[index];
    index += 1;
    if (name === "mov") {
      registers[first] = value(second);
    } else if (name === "add") {
      registers[first] += value(second);
    } else if (name === "cmp") {
      difference = value(first) - value(second);
    } else if (
      name === "jmp" ||
      (name === "je" && difference === 0) ||
      (name === "jl" && difference < 0) ||
      (name === "jg" && difference > 0)
    ) {
      index = labels[first];
    }
  }
  return registers;
}
