function highest(numbers) {
  let result = numbers[0];
  for (const n of numbers) {
    if (n > result) {
      result = n;
    }
  }
  return result;
}

function countAbove(numbers, limit) {
  let count = 0;
  for (const n of numbers) {
    if (n > limit) {
      count += 1;
    }
  }
  return count;
}

function shortWords(words, maxLength) {
  const result = [];
  for (const word of words) {
    if (word.length <= maxLength) {
      result.push(word);
    }
  }
  return result;
}
