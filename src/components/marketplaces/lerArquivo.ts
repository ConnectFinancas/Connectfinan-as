import { lerCsv } from "@/lib/marketplaces/importar";

// Lê um .csv ou .xlsx do navegador e devolve as linhas como matriz de valores. O .xlsx usa o
// exceljs (já é dependência do projeto), carregado só quando precisa.
export async function lerArquivo(file: File): Promise<unknown[][]> {
  const nome = file.name.toLowerCase();
  if (nome.endsWith(".csv") || nome.endsWith(".txt")) {
    return lerCsv(await file.text());
  }
  if (nome.endsWith(".xlsx")) {
    const { Workbook } = await import("exceljs");
    const wb = new Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    const ws = wb.worksheets[0];
    if (!ws) return [];
    const linhas: unknown[][] = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      const valores = Array.isArray(row.values) ? row.values.slice(1) : [];
      linhas.push(valores.map(valorDaCelula));
    });
    return linhas;
  }
  throw new Error("Formato não suportado. Envie um arquivo .csv ou .xlsx.");
}

function valorDaCelula(v: unknown): unknown {
  if (v === null || v === undefined) return "";
  if (v instanceof Date || typeof v !== "object") return v;
  const o = v as { richText?: { text: string }[]; text?: string; result?: unknown };
  if (Array.isArray(o.richText)) return o.richText.map((t) => t.text).join("");
  if ("result" in o) return o.result ?? "";
  if (typeof o.text === "string") return o.text;
  return String(v);
}
