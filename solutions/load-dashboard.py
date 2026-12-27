# replace
import asyncio

async def load_dashboard(load):
    user = await load("user")

    async def load_alerts():
        try:
            return await load("alerts", user["id"])
        except Exception:
            return []

    posts, alerts = await asyncio.gather(load("posts", user["id"]), load_alerts())
    return {"user": user, "posts": posts, "alerts": alerts}
