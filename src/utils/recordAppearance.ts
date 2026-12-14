// Assign a stable accent to a record across views, regardless of list order.
// The supplied ID is never interpolated into CSS.
const tones = ["iris", "lagoon", "berry", "azure", "copper", "fern"] as const;

export function recordColor(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (Math.imul(hash, 31) + id.charCodeAt(i)) >>> 0;
  return tones[hash % tones.length]!;
}

export function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2)
    .map(part => Array.from(part)[0]?.toUpperCase() ?? "").join("");
}
