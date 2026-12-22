export function isPublicCompletion(label: string): boolean {
  return (
    !label.startsWith("__gts_") &&
    !label.startsWith("~") &&
    label !== "ωAttrNameHint"
  );
}
