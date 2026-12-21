import type { Db } from "mongodb";
import releases from "../../releases.json" with { type: "json" };

type Release = (typeof releases)[number];

// Only server-bundled notes can be published. Older deployments cannot
// overwrite history or remove a release published by a newer deployment.
export async function publishChangelogs(db: Db) {
  const collection = db.collection<Release & { _id: string }>("changelogs");
  await collection.bulkWrite(
    releases.map((release) => ({
      updateOne: {
        filter: { _id: release.version },
        update: { $setOnInsert: release },
        upsert: true,
      },
    })),
  );
}
