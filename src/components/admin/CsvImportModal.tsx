"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from "lucide-react";
import { REQUIRED_CSV_COLUMNS } from "@/lib/core/csv";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

export function CsvImportModal({
  open,
  onOpenChange,
  onImported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
}) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [errorSummary, setErrorSummary] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<string[]>([]);

  function handleFileSelect(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setErrorSummary(null);
    setRowErrors([]);
    setResult(null);
  }

  async function handleImport() {
    if (!selectedFile) return;
    setImporting(true);
    setErrorSummary(null);
    setRowErrors([]);
    setResult(null);
    try {
      const fd = new FormData();
      fd.append("file", selectedFile);
      const res = await fetch("/api/v1/admin/products/csv", {
        method: "POST",
        body: fd,
      });
      const data = (await res.json()) as {
        importedRows?: number;
        error?: string;
        details?: { errors?: string[] };
      };
      if (!res.ok) {
        setErrorSummary(
          data.error ||
            "File validation failed. No products were added to the database."
        );
        setRowErrors(data.details?.errors ?? []);
      } else {
        setResult(`Imported ${data.importedRows} product rows successfully.`);
        onImported();
      }
    } finally {
      setImporting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogTitle>Import Products (CSV / Excel)</DialogTitle>
        <p className="mt-1 text-xs text-[#5C6460]">
          Upload a `.csv`, `.xlsx`, or `.xls` catalog sheet. All products and
          required columns are validated strictly before saving—if any row has
          missing or invalid details, nothing is written to the database.
        </p>

        <div className="mt-3 rounded-sm border border-[#E2E0D8] bg-[#FAF9F6] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#1A1A1A]">
              Required File Columns
            </span>
            <div className="flex flex-wrap gap-2">
              <a href="/api/v1/admin/products/csv?template=1">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1.5 text-xs"
                >
                  <Upload className="h-3.5 w-3.5" />
                  CSV Template
                </Button>
              </a>
              <a href="/api/v1/admin/products/csv?template=xlsx">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1.5 text-xs"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Excel (.xlsx) Template
                </Button>
              </a>
            </div>
          </div>
          <p className="mt-1.5 font-mono text-[11px] text-[#5C6460]">
            {REQUIRED_CSV_COLUMNS.join(", ")}
          </p>
        </div>

        <div className="mt-4 space-y-3">
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFileSelect(e.dataTransfer.files);
            }}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-sm border-2 border-dashed p-6 text-center transition ${
              errorSummary
                ? "border-[#C85A32] bg-[#C85A32]/5"
                : "border-[#E2E0D8] bg-[#FAF9F6] hover:border-[#1A1A1A]"
            }`}
          >
            <FileSpreadsheet className="h-7 w-7 text-[#2B4C3F]" />
            <span className="mt-2 text-xs font-bold text-[#1A1A1A]">
              {selectedFile
                ? selectedFile.name
                : "Click to choose or drag & drop a .csv, .xlsx, or .xls file"}
            </span>
            <span className="mt-1 text-[11px] text-[#5C6460]">
              {selectedFile
                ? `${Math.max(1, Math.round(selectedFile.size / 1024))} KB ready to validate`
                : "All rows checked strictly before database import"}
            </span>
            <input
              type="file"
              accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              onChange={(e) => handleFileSelect(e.target.files)}
              className="hidden"
            />
          </label>

          {errorSummary && (
            <div className="rounded-sm border border-[#C85A32]/40 bg-[#C85A32]/10 p-3 text-xs text-[#C85A32]">
              <div className="flex items-center gap-1.5 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{errorSummary}</span>
              </div>
              {rowErrors.length > 0 && (
                <ul className="mt-2 max-h-48 list-disc space-y-1 overflow-y-auto pl-5 font-mono text-[11px]">
                  {rowErrors.map((err, idx) => (
                    <li key={idx}>{err}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {result && (
            <div className="flex items-center gap-2 rounded-sm bg-[#2B4C3F]/10 p-3 text-xs font-semibold text-[#2B4C3F]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{result}</span>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
            <Button
              disabled={importing || !selectedFile}
              onClick={handleImport}
              className="gap-1.5"
            >
              <Download className="h-3.5 w-3.5" />
              {importing ? "Validating & Importing..." : "Validate & Import"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
