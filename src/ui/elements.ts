export const button = (op: string, body: string, cls = "") =>
  '<button class="' + cls + '" data-do="' + op + '">' + body + "</button>";
