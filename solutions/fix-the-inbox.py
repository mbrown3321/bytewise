# replace
class Inbox:
    def __init__(self):
        self.messages = []
        self.render()

    def count_unread(self):
        return len([message for message in self.messages if not message["read"]])

    def render(self):
        unread = self.count_unread()
        self.page = {
            "title": f"Inbox ({unread})" if unread else "Inbox",
            "badge": unread,
            "empty_note": len(self.messages) == 0,
        }

    def receive(self, message_id):
        self.messages.append({"id": message_id, "read": False})
        self.render()

    def mark_read(self, message_id):
        for message in self.messages:
            if message["id"] == message_id:
                message["read"] = True
        self.render()

    def delete(self, message_id):
        self.messages = [message for message in self.messages if message["id"] != message_id]
        self.render()
