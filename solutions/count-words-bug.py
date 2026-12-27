# replace
def count_words(text):
    count = 0
    previous_was_space = True
    for character in text:
        if character != " " and previous_was_space:
            count += 1
        previous_was_space = character == " "
    return count
