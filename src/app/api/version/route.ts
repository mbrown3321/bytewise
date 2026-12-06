import { APP_VERSION } from "@/lib/version";

/** The live deployment's version. Prerendered, so each deploy serves its own. */
export function GET() {
  return Response.json({ version: APP_VERSION });
}
