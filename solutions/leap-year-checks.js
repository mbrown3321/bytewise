// replace
function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function isLeapYear(year) {
  if (year % 400 === 0) {
    return true;
  }
  if (year % 100 === 0) {
    return false;
  }
  return year % 4 === 0;
}

assert(isLeapYear(2024), "2024 is a leap year");
assert(!isLeapYear(2023), "2023 isn't a leap year");
assert(!isLeapYear(1900), "1900 isn't a leap year");
assert(isLeapYear(2000), "2000 is a leap year");
assert(!isLeapYear(2100), "2100 isn't a leap year");
assert(isLeapYear(2400), "2400 is a leap year");
console.log("All checks passed");
