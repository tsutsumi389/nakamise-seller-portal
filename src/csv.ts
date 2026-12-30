/** 表の1行。line は、表計算ソフトで見たときの行の番号。 */
export type Row = { line: number; get: (column: string) => string | undefined };
export type Trouble = { line: number; text: string };
/** 取り込むと行うこと。note は、確認の画面に出す変更の内容。 */
export type Step<T> = { title: string; note: string; request: T };
export type Plan<T> = { steps: Step<T>[]; troubles: Trouble[]; same: number };

export class CsvError extends Error {}

const maxRows = 5_000;

/**
 * 表計算ソフトが式とみなす文字で始まる文には ' を付ける。
 * お客さまが入れた文が、開いた人の画面で式として動くのを防ぐ。
 */
const cell = (v: string | bigint) => {
  if (typeof v === "bigint") return String(v);
  const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

/** 先頭の印は、表計算ソフトに UTF-8 と伝えるためのもの。 */
export const toCsv = (columns: readonly string[], rows: (string | bigint)[][]) =>
  `\uFEFF${[[...columns], ...rows].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;

/** 表計算ソフトが保存した Shift_JIS のファイルも読む。 */
export function decode(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("shift_jis").decode(bytes);
  }
}

function split(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;
  const s = text.replace(/^\uFEFF/, "");
  const endCell = () => { row.push(value); value = ""; };
  for (let i = 0; i < s.length; i++) {
    const c = s.charAt(i);
    if (quoted) {
      if (c !== '"') value += c;
      else if (s[i + 1] === '"') { value += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && value === "") quoted = true;
    else if (c === ",") endCell();
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      endCell();
      rows.push(row);
      row = [];
    } else value += c;
  }
  if (quoted) throw new CsvError("ファイルが途中で終わっています。もう一度保存してから選んでください。");
  if (value !== "" || row.length > 0) { endCell(); rows.push(row); }
  return rows;
}

/** 1行目を列の名前として読む。知らない列は使わず、空の行は飛ばす。 */
export function readTable(text: string, required: readonly string[]): Row[] {
  const [head, ...body] = split(text);
  const names = head?.map((h) => h.trim()) ?? [];
  const missing = required.filter((r) => !names.includes(r));
  if (missing.length > 0) throw new CsvError(`「${missing.join("」「")}」の列がありません。書き出したファイルの1行目を、そのまま残してください。`);
  const rows = body.flatMap((cells, i): Row[] => {
    if (cells.every((c) => !c.trim())) return [];
    return [{ line: i + 2, get: (column) => {
      const at = names.indexOf(column);
      return at < 0 ? undefined : (cells[at] ?? "").replaceAll("\r\n", "\n").trim().replace(/^'(?=[=+\-@])/, "");
    } }];
  });
  if (rows.length > maxRows) throw new CsvError(`一度に取り込めるのは${maxRows.toLocaleString("ja-JP")}行までです。ファイルを分けてください。`);
  return rows;
}
