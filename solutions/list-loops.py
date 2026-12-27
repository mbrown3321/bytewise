def highest(numbers):
    result = numbers[0]
    for n in numbers:
        if n > result:
            result = n
    return result

def count_above(numbers, limit):
    count = 0
    for n in numbers:
        if n > limit:
            count += 1
    return count

def short_words(words, max_length):
    result = []
    for word in words:
        if len(word) <= max_length:
            result.append(word)
    return result
