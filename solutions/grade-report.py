def average(a, b, c):
    return (a + b + c) / 3

def letter_grade(score):
    if score >= 90:
        return "A"
    if score >= 70:
        return "B"
    if score >= 50:
        return "C"
    return "F"

def report(name, a, b, c):
    return f"{name}: {letter_grade(average(a, b, c))}"
