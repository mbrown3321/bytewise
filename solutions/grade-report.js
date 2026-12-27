function average(a, b, c) {
  return (a + b + c) / 3;
}

function letterGrade(score) {
  if (score >= 90) {
    return "A";
  }
  if (score >= 70) {
    return "B";
  }
  if (score >= 50) {
    return "C";
  }
  return "F";
}

function report(name, a, b, c) {
  return `${name}: ${letterGrade(average(a, b, c))}`;
}
