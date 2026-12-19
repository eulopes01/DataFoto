import type { WarningCode } from "../domain/photoMetadata";
import { errorCodeOf } from "../application/errorCode";

const ERROR_MESSAGES: Record<string, string> = {
  "file-unreadable": "Não foi possível ler o arquivo.",
  "file-too-large": "Arquivo maior que 25 MB.",
  "file-empty": "Arquivo vazio ou ilegível.",
  "unsupported-format": "Formato não suportado.",
  "exif-corrupted": "Metadados EXIF corrompidos.",
  "image-too-large": "Imagem com mais de 80 megapixels.",
  "image-decode-failed": "Não foi possível abrir esta imagem.",
  "invalid-stamp-data": "Os dados do carimbo salvos nesta foto não são válidos.",
  "encode-failed": "Erro ao gerar imagem.",
  "export-failed": "Não foi possível gravar o arquivo.",
  "batch-too-large": "Selecione no máximo 200 fotos por vez.",
  "no-output-folder": "Escolha primeiro a pasta de destino.",
  "invalid-preset": "O estilo não é válido (nome de 1 a 40 caracteres).",
  "too-many-presets": "Limite de 50 estilos salvos atingido. Exclua algum.",
  "no-quick-job": "Escolha primeiro a pasta com as fotos.",
  "no-images-found": "Nenhuma foto (JPG, PNG, HEIC, WebP ou TIFF) nesta pasta.",
  "folder-too-large": "A pasta tem mais de 2000 fotos. Escolha uma pasta menor.",
  "invalid-request": "Pedido inválido.",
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

/** Nothing but a known code ever reaches the screen: never paths, never system messages. */
export function describeUnknownError(error: unknown): string {
  return describeErrorCode(errorCodeOf(error));
}
