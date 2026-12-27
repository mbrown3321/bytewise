
def parse_response(raw):
    head, body = raw.split("\r\n\r\n", 1)
    status_line, *lines = head.split("\r\n")
    headers = {}
    for line in lines:
        name, value = line.split(":", 1)
        headers[name.lower()] = value.strip()
    return {"status": int(status_line.split(" ")[1]), "headers": headers, "body": body}
