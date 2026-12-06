import React, { useEffect, useState } from "react";
import { CheckCircle2, RotateCcw, Server, Sliders, User as UserIcon, XCircle } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useRagSettings } from "@/context/SettingsContext";
import { useToast } from "@/context/ToastContext";
import { systemApi } from "@/services/api";
import { formatDateTime, HYUNDAI_MODELS } from "@/lib/utils";
import type { HealthStatus } from "@/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

export const SettingsPage: React.FC = () => {
  const { user } = useAuth();
  const { ragSettings, updateRagSettings, resetRagSettings } = useRagSettings();
  const { showToast } = useToast();
  const [health, setHealth] = useState<HealthStatus | null>(null);

  useEffect(() => {
    systemApi
      .health()
      .then(setHealth)
      .catch(() => {});
  }, []);

  const handleReset = () => {
    resetRagSettings();
    showToast({
      title: "RAG settings reset",
      description: "Restored default Top-K (5) and Similarity Threshold (0.25).",
      variant: "info",
    });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* RAG Pipeline Settings */}
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2 text-hyundai-navy">
              <Sliders className="h-5 w-5 text-hyundai-sky" />
              RAG Retrieval Configuration
            </CardTitle>
            <CardDescription>
              Fine-tune ChromaDB vector search depth and similarity filtering for AI responses.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={handleReset}>
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </Button>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-semibold text-slate-800">
                Top-K Retrieved Chunks
              </label>
              <Badge variant="navy">{ragSettings.topK} chunks</Badge>
            </div>
            <input
              type="range"
              min={1}
              max={15}
              step={1}
              value={ragSettings.topK}
              onChange={(e) => updateRagSettings({ topK: Number(e.target.value) })}
              className="w-full accent-hyundai-navy"
            />
            <p className="text-xs text-slate-500 mt-1">
              Controls how many brochure excerpts are passed into Gemini per question (default: 5).
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-semibold text-slate-800">
                Minimum Cosine Similarity Threshold
              </label>
              <Badge variant="sky">{ragSettings.similarityThreshold.toFixed(2)}</Badge>
            </div>
            <input
              type="range"
              min={0}
              max={0.85}
              step={0.05}
              value={ragSettings.similarityThreshold}
              onChange={(e) =>
                updateRagSettings({ similarityThreshold: Number(e.target.value) })
              }
              className="w-full accent-hyundai-sky"
            />
            <p className="text-xs text-slate-500 mt-1">
              Higher values enforce stricter semantic matching; lower values retrieve broader context.
            </p>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-2">
              Default Vehicle Model Filter
            </label>
            <select
              value={ragSettings.defaultVehicleModel}
              onChange={(e) => updateRagSettings({ defaultVehicleModel: e.target.value })}
              className="h-10 w-full sm:w-72 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-hyundai-sky focus:outline-none"
            >
              <option value="all">All Uploaded Models</option>
              {HYUNDAI_MODELS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </CardContent>
      </Card>

      {/* Account & Backend Status */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-hyundai-navy">
              <UserIcon className="h-5 w-5 text-hyundai-sky" />
              Account Profile
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <p className="text-xs text-slate-500">Full Name</p>
              <p className="font-semibold text-slate-900">{user?.name}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Email Address</p>
              <p className="font-semibold text-slate-900">{user?.email}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Member Since</p>
              <p className="font-medium text-slate-700">
                {user?.created_at ? formatDateTime(user.created_at) : "—"}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-hyundai-navy">
              <Server className="h-5 w-5 text-hyundai-sky" />
              AI & Backend Status
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-600">API Service</span>
              {health?.status === "ok" ? (
                <Badge variant="success">
                  <CheckCircle2 className="h-3 w-3" /> Online
                </Badge>
              ) : (
                <Badge variant="danger">
                  <XCircle className="h-3 w-3" /> Unreachable
                </Badge>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Gemini API Key</span>
              {health?.gemini_configured ? (
                <Badge variant="success">Configured</Badge>
              ) : (
                <Badge variant="warning">Missing in backend/.env</Badge>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Chat Model</span>
              <span className="font-mono text-xs text-slate-800">
                {health?.chat_model || "—"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Embedding Model</span>
              <span className="font-mono text-xs text-slate-800">
                {health?.embedding_model || "—"}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
