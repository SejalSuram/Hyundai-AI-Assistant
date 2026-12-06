import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  Car,
  CheckCircle2,
  FileText,
  GitCompare,
  MessageSquare,
  Sparkles,
  Upload,
} from "lucide-react";
import { extractErrorMessage, vehiclesApi } from "@/services/api";
import { useToast } from "@/context/ToastContext";
import type { VehicleDetail, VehicleSummary } from "@/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";
import { Modal } from "@/components/ui/Modal";
import { SourceCitationList } from "@/components/SourceCitationList";

export const VehicleExplorerPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [vehicles, setVehicles] = useState<VehicleSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedModel, setSelectedModel] = useState<string | null>(null);
  const [detail, setDetail] = useState<VehicleDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  useEffect(() => {
    let active = true;
    vehiclesApi
      .list()
      .then((data) => {
        if (active) setVehicles(data);
      })
      .catch((err) => {
        if (active) {
          showToast({
            title: "Failed to load vehicles",
            description: extractErrorMessage(err),
            variant: "error",
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [showToast]);

  const handleViewSpecs = async (model: string) => {
    setSelectedModel(model);
    setDetail(null);
    setLoadingDetail(true);
    try {
      const data = await vehiclesApi.getDetail(model);
      setDetail(data);
    } catch (err) {
      showToast({
        title: "Could not load specifications",
        description: extractErrorMessage(err),
        variant: "error",
      });
      setSelectedModel(null);
    } finally {
      setLoadingDetail(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-hyundai-navy">Hyundai Vehicle Explorer</h2>
          <p className="text-sm text-slate-500">
            Specifications are dynamically extracted from your indexed Hyundai PDF brochures.
          </p>
        </div>
        <Button variant="secondary" onClick={() => navigate("/documents")}>
          <Upload className="h-4 w-4" />
          Upload Brochure
        </Button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Card key={idx} className="p-6 space-y-4">
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-6 w-44" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-10 w-full" />
            </Card>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {vehicles.map((vehicle) => (
            <Card
              key={vehicle.slug}
              className="overflow-hidden flex flex-col hover:shadow-md transition-all"
            >
              {/* Stylized Hyundai Vehicle Visual Banner */}
              <div className="relative h-36 bg-gradient-to-br from-hyundai-deep via-hyundai-navy to-[#0055A5] p-5 flex flex-col justify-between text-white">
                <div className="flex items-center justify-between">
                  <Badge className="bg-white/15 text-sky-100 border border-white/20">
                    Hyundai Lineup
                  </Badge>
                  {vehicle.brochure_available ? (
                    <Badge variant="success">
                      <CheckCircle2 className="h-3 w-3" />
                      {vehicle.document_count} Brochure{vehicle.document_count > 1 ? "s" : ""} Indexed
                    </Badge>
                  ) : (
                    <Badge variant="warning">
                      <AlertCircle className="h-3 w-3" />
                      Brochure Needed
                    </Badge>
                  )}
                </div>

                <div className="flex items-end justify-between">
                  <div>
                    <h3 className="text-xl font-bold tracking-tight">{vehicle.model}</h3>
                    <p className="text-xs text-sky-100/80">
                      {vehicle.brochure_available
                        ? `${vehicle.chunk_count} knowledge chunks ready`
                        : "Awaiting PDF brochure upload"}
                    </p>
                  </div>
                  <Car className="h-12 w-12 text-sky-200/35" />
                </div>
              </div>

              <CardHeader>
                <CardTitle className="text-lg text-hyundai-navy">{vehicle.model}</CardTitle>
                <CardDescription>{vehicle.tagline}</CardDescription>
              </CardHeader>

              <CardContent className="flex-1 flex flex-col justify-between gap-4">
                {!vehicle.brochure_available ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-800 flex items-start gap-2.5">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>
                      {vehicle.message ||
                        "Brochure not available. Upload the relevant brochure to explore specifications."}
                    </span>
                  </div>
                ) : (
                  <div className="rounded-xl border border-sky-100 bg-hyundai-ice/50 p-3 text-xs text-hyundai-navy flex items-center gap-2">
                    <FileText className="h-4 w-4 text-hyundai-sky shrink-0" />
                    <span className="truncate">
                      Source: {vehicle.documents.map((d) => d.document_name).join(", ")}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handleViewSpecs(vehicle.model)}
                  >
                    View Specs
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      navigate(`/compare?modelA=${encodeURIComponent(vehicle.model)}`)
                    }
                  >
                    <GitCompare className="h-3.5 w-3.5" />
                    Compare
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      navigate(
                        `/chat?model=${encodeURIComponent(
                          vehicle.model
                        )}&prompt=${encodeURIComponent(
                          `What are the features and specifications of ${vehicle.model}?`
                        )}`
                      )
                    }
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    Ask AI
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Dynamic Specifications Modal */}
      <Modal
        open={Boolean(selectedModel)}
        onClose={() => setSelectedModel(null)}
        title={selectedModel ? `${selectedModel} — Brochure Specifications` : "Specifications"}
        subtitle="Extracted directly from your indexed Hyundai PDF brochure(s)"
        maxWidthClass="max-w-3xl"
      >
        {loadingDetail ? (
          <div className="space-y-4">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : detail && !detail.brochure_available ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center space-y-3">
            <AlertCircle className="h-10 w-10 text-amber-500 mx-auto" />
            <p className="text-sm font-semibold text-amber-900">
              {detail.message ||
                "Brochure not available. Upload the relevant brochure to explore specifications."}
            </p>
            <Button onClick={() => navigate("/documents")}>
              <Upload className="h-4 w-4" />
              Go to Document Library
            </Button>
          </div>
        ) : detail ? (
          <div className="space-y-5">
            {detail.overview && (
              <div className="rounded-xl bg-hyundai-ice/60 border border-sky-100 p-4 text-sm text-slate-700 leading-relaxed">
                <p className="text-xs font-semibold uppercase tracking-wide text-hyundai-navy mb-1 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-hyundai-sky" />
                  Brochure Overview
                </p>
                {detail.overview}
              </div>
            )}

            {detail.variants.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Detected Variants
                </h4>
                <div className="flex flex-wrap gap-2">
                  {detail.variants.map((v) => (
                    <Badge key={v} variant="navy">
                      {v}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Extracted Specifications
              </h4>
              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 overflow-hidden">
                {Object.entries(detail.specifications).map(([category, value]) => (
                  <div
                    key={category}
                    className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-3.5 bg-white text-sm"
                  >
                    <span className="font-semibold text-hyundai-navy">{category}</span>
                    <span className="sm:col-span-2 text-slate-700">{value}</span>
                  </div>
                ))}
              </div>
            </div>

            <SourceCitationList sources={detail.sources} title="Indexed Brochure References" />
          </div>
        ) : null}
      </Modal>
    </div>
  );
};
