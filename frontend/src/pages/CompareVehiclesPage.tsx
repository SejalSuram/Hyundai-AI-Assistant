import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, GitCompare, Sparkles } from "lucide-react";
import { extractErrorMessage, vehiclesApi } from "@/services/api";
import { useToast } from "@/context/ToastContext";
import { HYUNDAI_MODELS } from "@/lib/utils";
import type { VehicleCompareResponse } from "@/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { SourceCitationList } from "@/components/SourceCitationList";

export const CompareVehiclesPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();

  const [modelA, setModelA] = useState(searchParams.get("modelA") || "Hyundai Alcazar");
  const [modelB, setModelB] = useState(searchParams.get("modelB") || "Hyundai Creta");
  const [variantA, setVariantA] = useState("");
  const [variantB, setVariantB] = useState("");

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VehicleCompareResponse | null>(null);

  const runComparison = async () => {
    setLoading(true);
    try {
      const data = await vehiclesApi.compare({
        model_a: modelA,
        model_b: modelB,
        variant_a: variantA.trim() || undefined,
        variant_b: variantB.trim() || undefined,
      });
      setResult(data);
    } catch (err) {
      showToast({
        title: "Comparison failed",
        description: extractErrorMessage(err),
        variant: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (searchParams.get("modelA")) {
      setModelA(searchParams.get("modelA") || "Hyundai Alcazar");
    }
  }, [searchParams]);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-hyundai-navy">
            <GitCompare className="h-5 w-5 text-hyundai-sky" />
            Interactive Hyundai Vehicle Comparison
          </CardTitle>
          <CardDescription>
            Compare two Hyundai models or specific variants side-by-side using strictly grounded
            brochure data.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                Vehicle A
              </label>
              <select
                value={modelA}
                onChange={(e) => setModelA(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-hyundai-sky focus:outline-none"
              >
                {HYUNDAI_MODELS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                Variant A (Optional)
              </label>
              <Input
                placeholder="e.g. Signature"
                value={variantA}
                onChange={(e) => setVariantA(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                Vehicle B
              </label>
              <select
                value={modelB}
                onChange={(e) => setModelB(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-hyundai-sky focus:outline-none"
              >
                {HYUNDAI_MODELS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                Variant B (Optional)
              </label>
              <Input
                placeholder="e.g. SX(O)"
                value={variantB}
                onChange={(e) => setVariantB(e.target.value)}
              />
            </div>

            <Button onClick={runComparison} isLoading={loading} className="w-full">
              <GitCompare className="h-4 w-4" />
              Compare Now
            </Button>
          </div>
        </CardContent>
      </Card>

      {loading && (
        <Card className="p-6 space-y-4">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-32 w-full" />
        </Card>
      )}

      {!loading && !result && (
        <Card className="p-10 text-center border-dashed">
          <GitCompare className="h-10 w-10 text-slate-300 mx-auto mb-3" />
          <p className="text-base font-semibold text-slate-700">
            Select two Hyundai models and click Compare Now
          </p>
          <p className="text-sm text-slate-500 mt-1 max-w-lg mx-auto">
            The AI compares Engine, Transmission, Power, Torque, Safety, Comfort, Technology,
            Dimensions, Seating, and Performance strictly from your uploaded brochures.
          </p>
        </Card>
      )}

      {!loading && result && (
        <div className="space-y-6">
          {/* Availability Banner */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div
              className={`rounded-xl border p-4 flex items-center justify-between ${
                result.model_a_available
                  ? "border-emerald-200 bg-emerald-50/70"
                  : "border-amber-200 bg-amber-50/70"
              }`}
            >
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">Vehicle A</p>
                <p className="text-base font-bold text-hyundai-navy">
                  {result.model_a} {result.variant_a ? `(${result.variant_a})` : ""}
                </p>
              </div>
              {result.model_a_available ? (
                <Badge variant="success">
                  <CheckCircle2 className="h-3 w-3" /> Brochure Indexed
                </Badge>
              ) : (
                <Badge variant="warning">
                  <AlertCircle className="h-3 w-3" /> Brochure Missing
                </Badge>
              )}
            </div>

            <div
              className={`rounded-xl border p-4 flex items-center justify-between ${
                result.model_b_available
                  ? "border-emerald-200 bg-emerald-50/70"
                  : "border-amber-200 bg-amber-50/70"
              }`}
            >
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">Vehicle B</p>
                <p className="text-base font-bold text-hyundai-navy">
                  {result.model_b} {result.variant_b ? `(${result.variant_b})` : ""}
                </p>
              </div>
              {result.model_b_available ? (
                <Badge variant="success">
                  <CheckCircle2 className="h-3 w-3" /> Brochure Indexed
                </Badge>
              ) : (
                <Badge variant="warning">
                  <AlertCircle className="h-3 w-3" /> Brochure Missing
                </Badge>
              )}
            </div>
          </div>

          {/* Comparison Table */}
          <Card>
            <CardHeader>
              <CardTitle>Specification Comparison Matrix</CardTitle>
              <CardDescription>
                Rows highlighted in light blue indicate key differences between the selected models.
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-sm border-collapse rounded-xl overflow-hidden border border-slate-200">
                <thead>
                  <tr className="bg-hyundai-navy text-white text-left">
                    <th className="px-4 py-3 font-semibold w-44">Category</th>
                    <th className="px-4 py-3 font-semibold">
                      {result.model_a} {result.variant_a ? `(${result.variant_a})` : ""}
                    </th>
                    <th className="px-4 py-3 font-semibold">
                      {result.model_b} {result.variant_b ? `(${result.variant_b})` : ""}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {result.comparison_table.map((row) => (
                    <tr
                      key={row.category}
                      className={row.is_different ? "bg-hyundai-ice/45" : "bg-white"}
                    >
                      <td className="px-4 py-3 font-semibold text-hyundai-navy align-top">
                        <div className="flex items-center gap-2">
                          <span>{row.category}</span>
                          {row.is_different && (
                            <Badge variant="sky" className="text-[10px]">
                              Diff
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700 align-top">{row.model_a_value}</td>
                      <td className="px-4 py-3 text-slate-700 align-top">{row.model_b_value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          {/* AI Comparison Summary */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-hyundai-navy">
                <Sparkles className="h-5 w-5 text-hyundai-sky" />
                AI Consultant Comparison Summary
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <MarkdownRenderer content={result.summary} />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <SourceCitationList
                  sources={result.sources_a}
                  title={`${result.model_a} Sources`}
                />
                <SourceCitationList
                  sources={result.sources_b}
                  title={`${result.model_b} Sources`}
                />
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};
