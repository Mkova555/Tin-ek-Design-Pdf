export type PdfTab = 'viewer' | 'converter' | 'creator' | 'merge';

export type DocumentSourceType = 'pdf' | 'created' | 'converted' | 'merged';

export interface LibraryDocument {
  id: string;
  name: string;
  bytes: Uint8Array;
  pageCount: number;
  sizeBytes: number;
  createdAt: number;
  updatedAt: number;
  lastOpenedAt?: number;
  favorite: boolean;
  sourceType: DocumentSourceType;
}

export interface HistoryEntry {
  id: string;
  docId: string;
  name: string;
  pageCount: number;
  openedAt: number;
}

export type ConvertFileKind = 'image' | 'docx' | 'markdown' | 'text' | 'csv' | 'json' | 'html';

export interface QueuedConvertFile {
  id: string;
  file: File;
  name: string;
  sizeBytes: number;
  kind: ConvertFileKind;
  previewUrl?: string;
}

export type PageSizePreset = 'A4' | 'Letter' | 'A5';
export type PageOrientation = 'portrait' | 'landscape';
export type MarginPreset = 'narrow' | 'standard' | 'wide';
export type FontPreset = 'sans' | 'serif' | 'mono';

export interface PdfCreationOptions {
  title: string;
  subtitle?: string;
  fileName: string;
  body: string;
  pageSize: PageSizePreset;
  orientation: PageOrientation;
  margin: MarginPreset;
  font: FontPreset;
  fontSize: number;
  includeHeaderFooter: boolean;
  includePageNumbers: boolean;
}

export interface WatermarkOptions {
  text: string;
  opacity: number;
  fontSize: number;
  diagonal: boolean;
  color: 'red' | 'slate' | 'amber';
  applyToAllPages: boolean;
  pageIndex: number;
}

export interface SignaturePlacement {
  dataUrl: string;
  pageIndex: number;
  xRatio: number;
  yRatio: number;
  widthRatio: number;
  heightRatio: number;
}

export interface MergeEntryInput {
  bytes: Uint8Array;
  pageIndices: number[];
}
