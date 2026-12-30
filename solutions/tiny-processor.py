# replace
def run(program, registers):
    labels = {
        instruction[1]: index
        for index, instruction in enumerate(program)
        if instruction[0] == "label"
    }

    def value(operand):
        return registers[operand] if isinstance(operand, str) else operand

    difference = 0  # the first value minus the second, from the last cmp
    index = 0
    while index < len(program):
        name, *operands = program[index]
        index += 1
        if name == "mov":
            registers[operands[0]] = value(operands[1])
        elif name == "add":
            registers[operands[0]] += value(operands[1])
        elif name == "cmp":
            difference = value(operands[0]) - value(operands[1])
        elif (
            name == "jmp"
            or (name == "je" and difference == 0)
            or (name == "jl" and difference < 0)
            or (name == "jg" and difference > 0)
        ):
            index = labels[operands[0]]
    return registers
