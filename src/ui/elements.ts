export const button = (op: string, body: string, cls = "") =>
  '<button class="' + cls + '" data-do="' + op + '">' + body + "</button>";

export function escapeText(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}
