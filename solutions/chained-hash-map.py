# replace
def hash_string(text):
    h = 0
    for character in text:
        h = (h * 31 + ord(character)) % 1_000_000_007
    return h

class HashMap:
    def __init__(self, bucket_count=4):
        self.buckets = [[] for _ in range(bucket_count)]

    def bucket_for(self, key):
        return self.buckets[hash_string(key) % len(self.buckets)]

    def put(self, key, value):
        bucket = self.bucket_for(key)
        for pair in bucket:
            if pair[0] == key:
                pair[1] = value
                return
        bucket.append([key, value])

    def get(self, key):
        for pair in self.bucket_for(key):
            if pair[0] == key:
                return pair[1]
        return None

    def remove(self, key):
        bucket = self.bucket_for(key)
        for i, pair in enumerate(bucket):
            if pair[0] == key:
                bucket.pop(i)
                return

    def size(self):
        return sum(len(bucket) for bucket in self.buckets)
