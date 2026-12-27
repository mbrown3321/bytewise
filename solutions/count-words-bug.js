// replace
function countWords(text) {
  let count = 0;
  let previousWasSpace = true;
  for (const character of text) {
    if (character !== " " && previousWasSpace) {
      count += 1;
    }
    previousWasSpace = character === " ";
  }
  return count;
}
