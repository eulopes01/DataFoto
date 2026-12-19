import type { WarningCode } from "../domain/photoMetadata";

const ERROR_MESSAGES: Record<string, string> = {
  "file-unreadable": "Não foi possível ler o arquivo.",
  "file-too-large": "Arquivo maior que 25 MB.",
  "file-empty": "Arquivo vazio.",
  "unsupported-format": "Formato não suportado.",
  "exif-corrupted": "Metadados EXIF corrompidos.",
  "export-failed": "Não foi possível gravar o arquivo exportado.",
  "batch-too-large": "Selecione no máximo 200 fotos por vez.",
  "invalid-response": "Resposta inesperada do aplicativo.",
};

const WARNING_MESSAGES: Record<WarningCode, string> = {
  "no-exif-data": "Sem metadados EXIF (comum em fotos enviadas por mensageiros).",
  "missing-date": "Sem data de captura.",
  "missing-gps": "Sem coordenadas GPS.",
  "timezone-unknown": "Fuso horário desconhecido.",
  "invalid-gps": "GPS inválido ou fora da faixa.",
  "invalid-date": "Data inválida.",
  "date-gps-mismatch": "Data diverge do horário GPS (possível edição).",
};

const GENERIC_ERROR = "Ocorreu um erro inesperado.";

export function describeErrorCode(code: string): string {
  return Object.hasOwn(ERROR_MESSAGES, code) ? (ERROR_MESSAGES[code] as string) : GENERIC_ERROR;
}

export function describeWarning(code: WarningCode): string {
  return WARNING_MESSAGES[code];
}

/** Commands reject with `{ code }`; anything else becomes a generic message. */
export function describeUnknownError(error: unknown): string {
  const code = typeof error === "object" && error !== null ? (error as { code?: unknown }).code : undefined;
  return typeof code === "string" ? describeErrorCode(code) : GENERIC_ERROR;
}
