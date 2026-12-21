import test from "node:test";
import assert from "node:assert/strict";
import pkg from "../package.json" with { type: "json" };
import releases from "../app/releases.json" with { type: "json" };

test("release notes match the app version and are newest first", () => {
  assert.equal(releases[0].version, pkg.version);
  for (const [i, release] of releases.entries()) {
    assert.match(release.version, /^\d+\.\d+\.\d+$/);
    assert.equal(
      new Date(release.date).toISOString().slice(0, 10),
      release.date,
    );
    assert.ok(release.changes.length);
    if (i)
      assert.ok(
        releases[i - 1].version.localeCompare(release.version, "en", {
          numeric: true,
        }) > 0,
      );
  }
});
