/** "photos/lockshield" means the bucket "photos" and the folder "lockshield/" inside it. */
export function bucketAndFolder(value: string | undefined) {
  const [bucket = "", ...rest] = (value ?? "").trim().split("/").map((x) => x.trim()).filter(Boolean);
  return { bucket: bucket || undefined, folder: rest.length ? rest.join("/") + "/" : "" };
}
/** The company's other website already uses the name "lockshield" on the same server, so the shop never picks that name by itself there. */
export const databaseName = (uri: string, name: string | undefined) => name || (/^mongodb:\/\/([^@/]*@)?(127\.0\.0\.1|localhost)[:/]/.test(uri) ? "lockshield" : "lockshield_shop");
