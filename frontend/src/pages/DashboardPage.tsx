import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Car,
  CheckCircle2,
  Clock,
  FileText,
  GitCompare,
  MessageSquare,
  Sparkles,
  Upload,
} from "lucide-react";
import { dashboardApi, extractErrorMessage } from "@/services/api";
import { useToast } from "@/context/ToastContext";
import { formatDateTime, formatFileSize } from "@/lib/utils";
import type { DashboardStats } from "@/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    dashboardApi
      .getStats()
      .then((data) => {
        if (active) setStats(data);
      })
      .catch((err) => {
        if (active) {
          showToast({
            title: "Failed to load dashboard",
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

  const metricCards = [
    {
      label: "Total Brochures",
      value: stats?.total_brochures ?? 0,
      icon: FileText,
      accent: "bg-hyundai-ice text-hyundai-navy",
    },
    {
      label: "Completed Docs",
      value: stats?.completed_documents ?? 0,
      icon: CheckCircle2,
      accent: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Pending Docs",
      value: stats?.pending_documents ?? 0,
      icon: Clock,
      accent: "bg-amber-50 text-amber-700",
    },
    {
      label: "Failed Docs",
      value: stats?.failed_documents ?? 0,
      icon: AlertTriangle,
      accent: "bg-red-50 text-red-700",
    },
    {
      label: "Chat Conversations",
      value: stats?.total_chat_sessions ?? 0,
      icon: MessageSquare,
      accent: "bg-sky-50 text-hyundai-sky",
    },
  ];

  const quickActions = [
    {
      title: "Ask AI Assistant",
      description: "Chat with our brochure-grounded Hyundai consultant.",
      icon: Sparkles,
      to: "/chat",
      color: "from-hyundai-navy to-[#00458F] text-white",
    },
    {
      title: "Upload New Brochure",
      description: "Index a Hyundai PDF brochure into ChromaDB.",
      icon: Upload,
      to: "/documents",
      color: "from-hyundai-sky to-sky-600 text-white",
    },
    {
      title: "Compare Vehicles",
      description: "Side-by-side spec comparison across models.",
      icon: GitCompare,
      to: "/compare",
      color: "from-slate-800 to-slate-900 text-white",
    },
    {
      title: "Explore Hyundai Models",
      description: "Browse Alcazar, Creta, i20, Aura & uploaded specs.",
      icon: Car,
      to: "/vehicles",
      color: "from-sky-700 to-hyundai-navy text-white",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-hyundai-deep via-hyundai-navy to-[#004D99] p-6 sm:p-8 text-white shadow-md">
        <div className="absolute -right-12 -top-12 h-56 w-56 rounded-full bg-hyundai-sky/20 blur-2xl" />
        <div className="relative z-10 max-w-3xl">
          <Badge className="bg-white/15 text-sky-100 border border-white/20 mb-3">
            Hyundai Automotive RAG Platform
          </Badge>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Welcome to Hyundai AI Assistant
          </h2>
          <p className="mt-2 text-sm sm:text-base text-sky-100/90 leading-relaxed">
            Your intelligent automotive consultant. Explore Hyundai vehicles, compare variants, and
            discover the right car for your needs.
          </p>
        </div>
      </div>

      {/* KPI Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {loading
          ? Array.from({ length: 5 }).map((_, i) => (
              <Card key={i} className="p-5">
                <Skeleton className="h-4 w-24 mb-3" />
                <Skeleton className="h-8 w-14" />
              </Card>
            ))
          : metricCards.map(({ label, value, icon: Icon, accent }) => (
              <Card key={label} className="hover:shadow-md transition-shadow">
                <CardContent className="p-5 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-slate-500">{label}</p>
                    <p className="mt-1.5 text-2xl font-bold text-slate-900">{value}</p>
                  </div>
                  <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${accent}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>
            ))}
      </div>

      {/* Quick Action Cards */}
      <div>
        <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500 mb-3">
          Quick Actions
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {quickActions.map(({ title, description, icon: Icon, to, color }) => (
            <button
              key={title}
              type="button"
              onClick={() => navigate(to)}
              className={`group text-left rounded-2xl bg-gradient-to-br ${color} p-5 shadow-sm hover:shadow-lg transition-all duration-200 hover:-translate-y-0.5`}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
                  <Icon className="h-5 w-5" />
                </div>
                <ArrowRight className="h-4 w-4 opacity-70 group-hover:translate-x-1 transition-transform" />
              </div>
              <p className="font-semibold text-base">{title}</p>
              <p className="mt-1 text-xs text-white/80 leading-relaxed">{description}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Recent Brochures & Recent Chats */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recently Uploaded Brochures</CardTitle>
              <CardDescription>Latest Hyundai PDFs in your RAG knowledge base</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate("/documents")}>
              View all
            </Button>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : !stats || stats.recent_brochures.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center">
                <FileText className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-700">No brochures uploaded yet</p>
                <p className="text-xs text-slate-500 mt-1">
                  Upload a Hyundai PDF brochure to enable RAG-grounded answers.
                </p>
                <Button
                  size="sm"
                  className="mt-3"
                  onClick={() => navigate("/documents")}
                >
                  Upload Brochure
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {stats.recent_brochures.map((doc) => (
                  <div
                    key={doc.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-800 truncate">
                        {doc.document_name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {doc.vehicle_model} · {formatFileSize(doc.file_size)} ·{" "}
                        {formatDateTime(doc.upload_date)}
                      </p>
                    </div>
                    <Badge
                      variant={
                        doc.processing_status === "Completed"
                          ? "success"
                          : doc.processing_status === "Failed"
                          ? "danger"
                          : "warning"
                      }
                    >
                      {doc.processing_status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Chat Activity</CardTitle>
              <CardDescription>Resume your recent Hyundai AI consultations</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate("/history")}>
              View all
            </Button>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : !stats || stats.recent_chats.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center">
                <MessageSquare className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-700">No chat conversations yet</p>
                <p className="text-xs text-slate-500 mt-1">
                  Start asking questions about Alcazar, Creta, i20, or Aura.
                </p>
                <Button size="sm" className="mt-3" onClick={() => navigate("/chat")}>
                  Start Conversation
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {stats.recent_chats.map((chat) => (
                  <button
                    key={chat.id}
                    type="button"
                    onClick={() => navigate(`/chat?sessionId=${chat.id}`)}
                    className="w-full text-left py-3 px-2 -mx-2 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-hyundai-navy truncate">
                        {chat.title}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {chat.last_message_preview || "Empty session"}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <Badge variant="sky">{chat.message_count} msgs</Badge>
                      <p className="text-[11px] text-slate-400 mt-1">
                        {formatDateTime(chat.updated_at)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
