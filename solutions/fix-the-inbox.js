// replace
class Inbox {
  constructor() {
    this.messages = [];
    this.render();
  }

  countUnread() {
    return this.messages.filter((message) => !message.read).length;
  }

  render() {
    const unread = this.countUnread();
    this.page = {
      title: unread ? `Inbox (${unread})` : "Inbox",
      badge: unread,
      emptyNote: this.messages.length === 0,
    };
  }

  receive(messageId) {
    this.messages.push({ id: messageId, read: false });
    this.render();
  }

  markRead(messageId) {
    for (const message of this.messages) {
      if (message.id === messageId) {
        message.read = true;
      }
    }
    this.render();
  }

  delete(messageId) {
    this.messages = this.messages.filter((message) => message.id !== messageId);
    this.render();
  }
}
