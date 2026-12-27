// replace
function longestWord(words) {
  let longest = "";
  for (const word of words) {
    if (word.length > longest.length) {
      longest = word;
    }
  }
  return longest;
}

function countMatches(items, target) {
  let count = 0;
  for (const item of items) {
    if (item === target) {
      count += 1;
    }
  }
  return count;
}

function average(numbers) {
  let total = 0;
  for (const number of numbers) {
    total += number;
  }
  return total / numbers.length;
}

console.log(longestWord(["hi", "hello", "hey"]));
console.log(countMatches(["a", "b", "a", "a"], "a"));
console.log(average([2, 4, 6]));
