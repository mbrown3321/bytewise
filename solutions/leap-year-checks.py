# replace
def is_leap_year(year):
    if year % 400 == 0:
        return True
    if year % 100 == 0:
        return False
    return year % 4 == 0

assert is_leap_year(2024), "2024 is a leap year"
assert not is_leap_year(2023), "2023 isn't a leap year"
assert not is_leap_year(1900), "1900 isn't a leap year"
assert is_leap_year(2000), "2000 is a leap year"
assert not is_leap_year(2100), "2100 isn't a leap year"
assert is_leap_year(2400), "2400 is a leap year"
print("All checks passed")
