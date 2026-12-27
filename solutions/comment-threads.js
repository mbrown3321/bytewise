// replace
function deepest(comment) {
  return 1 + Math.max(0, ...comment.replies.map(deepest));
}

function pathTo(comment, targetId) {
  if (comment.id === targetId) return [comment.id];
  for (const reply of comment.replies) {
    const path = pathTo(reply, targetId);
    if (path !== null) return [comment.id, ...path];
  }
  return null;
}
