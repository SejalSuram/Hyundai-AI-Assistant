import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { documentsApi, extractErrorMessage } from "@/services/api";
import { useToast } from "@/context/ToastContext";
import { formatDateTime, formatFileSize, HYUNDAI_MODELS } from "@/lib/utils";
import type { DocumentItem } from "@/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";
import { Modal } from "@/components/ui/Modal";

export const DocumentLibraryPage: React.FC = () => {
  const { showToast } = useToast();
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadModel, setUploadModel] = useState<string>(HYUNDAI_MODELS[0]);
  const [customModel, setCustomModel] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [filterModel, setFilterModel] = useState("all");
  const [detailDoc, setDetailDoc] = useState<DocumentItem | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchDocuments = useCallback(async () => {
    try {
      const res = await documentsApi.list({
        search: searchQuery.trim() || undefined,
        vehicle_model: filterModel !== "all" ? filterModel : undefined,
      });
      setDocuments(res.documents);
    } catch (err) {
      showToast({
        title: "Failed to load brochures",
        description: extractErrorMessage(err),
        variant: "error",
      });
    } finally {
      setLoading(false);
    }
  }, [searchQuery, filterModel, showToast]);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  // Poll while any document is Uploaded or Processing
  useEffect(() => {
    const hasPending = documents.some(
      (d) => d.processing_status === "Uploaded" || d.processing_status === "Processing"
    );
    if (!hasPending) return;
    const timer = setInterval(() => {
      fetchDocuments();
    }, 2500);
    return () => clearInterval(timer);
  }, [documents, fetchDocuments]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (file && !file.name.toLowerCase().endsWith(".pdf")) {
      showToast({
        title: "Invalid file type",
        description: "Only PDF brochure files (.pdf) are supported.",
        variant: "error",
      });
      e.target.value = "";
      return;
    }
    setSelectedFile(file);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      showToast({
        title: "No PDF selected",
        description: "Please choose a Hyundai brochure PDF file to upload.",
        variant: "error",
      });
      return;
    }
    const modelToSend =
      uploadModel === "__custom__" ? customModel.trim() || "Hyundai General" : uploadModel;

    setUploading(true);
    try {
      const created = await documentsApi.upload(selectedFile, modelToSend);
      showToast({
        title: "Brochure uploaded",
        description: `${created.document_name} queued for RAG text extraction and embedding.`,
        variant: "success",
      });
      setSelectedFile(null);
      const fileInput = document.getElementById("brochure-file-input") as HTMLInputElement | null;
      if (fileInput) fileInput.value = "";
      await fetchDocuments();
    } catch (err) {
      showToast({
        title: "Upload failed",
        description: extractErrorMessage(err),
        variant: "error",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (doc: DocumentItem) => {
    setDeletingId(doc.id);
    try {
      await documentsApi.remove(doc.id);
      showToast({
        title: "Document deleted",
        description: `Removed '${doc.document_name}' and its ChromaDB vectors.`,
        variant: "success",
      });
      if (detailDoc?.id === doc.id) setDetailDoc(null);
      await fetchDocuments();
    } catch (err) {
      showToast({
        title: "Delete failed",
        description: extractErrorMessage(err),
        variant: "error",
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleReprocess = async (doc: DocumentItem) => {
    try {
      await documentsApi.reprocess(doc.id);
      showToast({
        title: "Reprocessing started",
        description: `Re-extracting and embedding ${doc.document_name}.`,
        variant: "info",
      });
      await fetchDocuments();
    } catch (err) {
      showToast({
        title: "Reprocess failed",
        description: extractErrorMessage(err),
        variant: "error",
      });
    }
  };

  const renderStatusBadge = (status: DocumentItem["processing_status"]) => {
    if (status === "Completed") {
      return (
        <Badge variant="success">
          <CheckCircle2 className="h-3 w-3" />
          Completed
        </Badge>
      );
    }
    if (status === "Failed") {
      return (
        <Badge variant="danger">
          <AlertCircle className="h-3 w-3" />
          Failed
        </Badge>
      );
    }
    return (
      <Badge variant="warning">
        <Clock className="h-3 w-3 animate-spin" />
        {status}
      </Badge>
    );
  };

  return (
    <div className="space-y-6">
      {/* Upload Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-hyundai-navy">
            <Upload className="h-5 w-5 text-hyundai-sky" />
            Upload Hyundai PDF Brochure
          </CardTitle>
          <CardDescription>
            PDFs are extracted with PyPDF, chunked with page citations, embedded via Gemini
            Embedding API, and indexed in ChromaDB.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleUpload} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-5">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                PDF Brochure File (Max 25 MB)
              </label>
              <input
                id="brochure-file-input"
                type="file"
                accept=".pdf,application/pdf"
                onChange={handleFileChange}
                className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-hyundai-ice file:px-3.5 file:py-2 file:text-xs file:font-semibold file:text-hyundai-navy hover:file:bg-sky-100 border border-slate-300 rounded-lg p-1 bg-white"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                Vehicle Model
              </label>
              <select
                value={uploadModel}
                onChange={(e) => setUploadModel(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-hyundai-sky focus:outline-none focus:ring-2 focus:ring-hyundai-sky/25"
              >
                {HYUNDAI_MODELS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
                <option value="__custom__">Other Hyundai Model...</option>
              </select>
            </div>

            {uploadModel === "__custom__" && (
              <div className="md:col-span-3">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                  Custom Model Name
                </label>
                <Input
                  placeholder="e.g. Hyundai Kona Electric"
                  value={customModel}
                  onChange={(e) => setCustomModel(e.target.value)}
                  required
                />
              </div>
            )}

            <div className={uploadModel === "__custom__" ? "md:col-span-12" : "md:col-span-3"}>
              <Button type="submit" className="w-full" isLoading={uploading}>
                <Upload className="h-4 w-4" />
                Upload & Index PDF
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Filter & Table Card */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <CardTitle>Indexed Brochure Library</CardTitle>
            <CardDescription>
              Search, filter by Hyundai model, inspect processing status, or remove indexed PDFs.
            </CardDescription>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 w-full sm:w-auto">
            <div className="relative sm:w-60">
              <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search brochures..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
            <select
              value={filterModel}
              onChange={(e) => setFilterModel(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-hyundai-sky focus:outline-none"
            >
              <option value="all">All Models</option>
              {HYUNDAI_MODELS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : documents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-10 text-center">
              <FileText className="h-10 w-10 text-slate-300 mx-auto mb-3" />
              <p className="text-base font-semibold text-slate-700">No brochures found</p>
              <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
                Upload a text-based Hyundai PDF brochure above to start asking questions and
                comparing models.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 pr-4">Document Name</th>
                    <th className="py-3 px-4">Vehicle Model</th>
                    <th className="py-3 px-4">Upload Date</th>
                    <th className="py-3 px-4">Size</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 pl-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {documents.map((doc) => (
                    <tr key={doc.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 pr-4">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-hyundai-ice text-hyundai-navy">
                            <FileText className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="font-semibold text-slate-800">{doc.document_name}</p>
                            {doc.processing_status === "Completed" && (
                              <p className="text-xs text-slate-500">
                                {doc.page_count} pages · {doc.chunk_count} chunks indexed
                              </p>
                            )}
                            {doc.processing_status === "Failed" && doc.error_message && (
                              <p className="text-xs text-red-600 max-w-md truncate">
                                {doc.error_message}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge variant="sky">{doc.vehicle_model}</Badge>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                        {formatDateTime(doc.upload_date)}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                        {formatFileSize(doc.file_size)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {renderStatusBadge(doc.processing_status)}
                      </td>
                      <td className="py-3.5 pl-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            title="View Details"
                            onClick={() => setDetailDoc(doc)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          {doc.processing_status === "Failed" && (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Reprocess Document"
                              onClick={() => handleReprocess(doc)}
                            >
                              <RefreshCw className="h-4 w-4 text-amber-600" />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Delete Document"
                            disabled={deletingId === doc.id}
                            onClick={() => handleDelete(doc)}
                          >
                            <Trash2 className="h-4 w-4 text-red-600" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Document Details Modal */}
      <Modal
        open={Boolean(detailDoc)}
        onClose={() => setDetailDoc(null)}
        title={detailDoc?.document_name || "Document Details"}
        subtitle={detailDoc ? `Vehicle Model: ${detailDoc.vehicle_model}` : undefined}
      >
        {detailDoc && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
                <p className="text-xs text-slate-500">Status</p>
                <div className="mt-1">{renderStatusBadge(detailDoc.processing_status)}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
                <p className="text-xs text-slate-500">File Size</p>
                <p className="mt-1 font-semibold text-slate-900">
                  {formatFileSize(detailDoc.file_size)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
                <p className="text-xs text-slate-500">Extracted Pages</p>
                <p className="mt-1 font-semibold text-slate-900">{detailDoc.page_count}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
                <p className="text-xs text-slate-500">Indexed Vector Chunks</p>
                <p className="mt-1 font-semibold text-slate-900">{detailDoc.chunk_count}</p>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
              <p className="text-xs text-slate-500">Upload Timestamp</p>
              <p className="mt-1 font-medium text-slate-800">
                {formatDateTime(detailDoc.upload_date)}
              </p>
            </div>

            {detailDoc.error_message && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">
                <p className="font-semibold text-xs uppercase tracking-wide mb-1">
                  Processing Error
                </p>
                <p className="text-sm">{detailDoc.error_message}</p>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              {detailDoc.processing_status === "Failed" && (
                <Button variant="secondary" onClick={() => handleReprocess(detailDoc)}>
                  <RefreshCw className="h-4 w-4" />
                  Retry Processing
                </Button>
              )}
              <Button variant="outline" onClick={() => setDetailDoc(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
