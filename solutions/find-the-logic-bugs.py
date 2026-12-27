# replace
def longest_word(words):
    longest = ""
    for word in words:
        if len(word) > len(longest):
            longest = word
    return longest

def count_matches(items, target):
    count = 0
    for item in items:
        if item == target:
            count += 1
    return count

def average(numbers):
    total = 0
    for number in numbers:
        total += number
    return total / len(numbers)

print(longest_word(["hi", "hello", "hey"]))
print(count_matches(["a", "b", "a", "a"], "a"))
print(average([2, 4, 6]))
