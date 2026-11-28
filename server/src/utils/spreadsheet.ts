/**
 * Spreadsheet cells beginning with formula markers can execute when an export
 * is opened. Prefix only those cells; ordinary text and phone numbers such as
 * +250... keep their exact value.
 */
export function neutralizeSpreadsheetCell(value: unknown): string {
  const text = String(value ?? '');
  const trimmed = text.trimStart();
  const dangerous =
    /^[=@\t\r]/.test(trimmed) ||
    (/^[+\-]/.test(trimmed) && !/^[+\-]\d/.test(trimmed));
  return dangerous ? `'${text}` : text;
}
