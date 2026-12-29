import { describe, expect, it } from "vitest";
import { bucketAndFolder, databaseName } from "@/core/connections";
describe("connection settings", () => {
  it("splits a bucket and folder", () => {
    expect(bucketAndFolder("photos")).toEqual({ bucket: "photos", folder: "" });
    expect(bucketAndFolder("photos/shop")).toEqual({ bucket: "photos", folder: "shop/" });
    expect(bucketAndFolder(" /photos/a/b/ ")).toEqual({ bucket: "photos", folder: "a/b/" });
    expect(bucketAndFolder(undefined)).toEqual({ bucket: undefined, folder: "" });
  });
  it("keeps away from the other website's database", () => {
    expect(databaseName("mongodb://127.0.0.1:27117/?replicaSet=x", undefined)).toBe("lockshield");
    expect(databaseName("mongodb+srv://u:p@c.example.net/", undefined)).toBe("lockshield_shop");
    expect(databaseName("mongodb+srv://u:p@c.example.net/", "chosen")).toBe("chosen");
    expect(databaseName("mongodb://u:p@db.example.net/localhost/", undefined)).toBe("lockshield_shop");
  });
});
