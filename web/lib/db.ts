import { neon } from "@neondatabase/serverless";

let client: ReturnType<typeof neon> | undefined;

export function getSql(): ReturnType<typeof neon> {
  if (client === undefined) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error("DATABASE_URL is not configured");
    }
    client = neon(url);
  }
  return client;
}

export async function query<T>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const rows = await getSql()(text, params);
  return rows as unknown as T[];
}
