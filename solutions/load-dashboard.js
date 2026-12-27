// replace
async function loadDashboard(load) {
  const user = await load("user");
  const loadAlerts = async () => {
    try {
      return await load("alerts", user.id);
    } catch {
      return [];
    }
  };
  const [posts, alerts] = await Promise.all([load("posts", user.id), loadAlerts()]);
  return { user, posts, alerts };
}
