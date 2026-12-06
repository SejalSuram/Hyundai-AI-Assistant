import React, { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Bot,
  Eraser,
  Filter,
  Plus,
  Send,
  Sparkles,
  User as UserIcon,
} from "lucide-react";
import { chatApi, documentsApi, extractErrorMessage } from "@/services/api";
import { useRagSettings } from "@/context/SettingsContext";
import { useToast } from "@/context/ToastContext";
import { formatDateTime, HYUNDAI_MODELS } from "@/lib/utils";
import type { ChatMessage, DocumentItem } from "@/types";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { SourceCitationList } from "@/components/SourceCitationList";

const WELCOME_MESSAGE =
  "Hello! I'm your Hyundai Automotive Assistant. I can help you explore Hyundai vehicles, understand specifications, compare variants, and recommend a suitable car based on your requirements.";

const SUGGESTED_QUESTIONS = [
  "What are the features of Hyundai Alcazar?",
  "Compare Hyundai Alcazar and Hyundai Creta.",
  "Compare all Hyundai Alcazar variants.",
  "Which is better: Hyundai i20 or Hyundai Aura?",
  "Which Hyundai car is suitable for a family of five?",
  "Explain the engine specifications of Hyundai Alcazar.",
];

export const ChatPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { ragSettings } = useRagSettings();
  const { showToast } = useToast();

  const [sessionId, setSessionId] = useState<string | null>(
    searchParams.get("sessionId")
  );
  const [sessionTitle, setSessionTitle] = useState<string>("New Consultation");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState<string>(searchParams.get("prompt") || "");
  const [sending, setSending] = useState(false);
  const [loadingSession, setLoadingSession] = useState(false);

  const [modelFilter, setModelFilter] = useState<string>(
    searchParams.get("model") || ragSettings.defaultVehicleModel || "all"
  );
  const [documentFilter, setDocumentFilter] = useState<string>("all");
  const [completedDocs, setCompletedDocs] = useState<DocumentItem[]>([]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    documentsApi
      .list()
      .then((res) =>
        setCompletedDocs(
          res.documents.filter((d) => d.processing_status === "Completed")
        )
      )
      .catch(() => {});
  }, []);

  useEffect(() => {
    const paramSession = searchParams.get("sessionId");
    if (!paramSession) {
      setSessionId(null);
      setSessionTitle("New Consultation");
      setMessages([]);
      return;
    }
    setLoadingSession(true);
    chatApi
      .getSession(paramSession)
      .then((detail) => {
        setSessionId(detail.id);
        setSessionTitle(detail.title);
        setMessages(detail.messages);
      })
      .catch((err) => {
        showToast({
          title: "Could not load conversation",
          description: extractErrorMessage(err),
          variant: "error",
        });
      })
      .finally(() => setLoadingSession(false));
  }, [searchParams, showToast]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? inputText).trim();
    if (!text || sending) return;

    const optimisticUser: ChatMessage = {
      id: `temp-${Date.now()}`,
      session_id: sessionId || "pending",
      role: "user",
      message: text,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimisticUser]);
    if (!textOverride) setInputText("");
    setSending(true);

    try {
      const response = await chatApi.sendMessage({
        message: text,
        session_id: sessionId,
        top_k: ragSettings.topK,
        similarity_threshold: ragSettings.similarityThreshold,
        vehicle_model: modelFilter !== "all" ? modelFilter : null,
        document_id: documentFilter !== "all" ? documentFilter : null,
      });

      setSessionId(response.session_id);
      setSessionTitle(response.session_title);
      if (searchParams.get("sessionId") !== response.session_id) {
        setSearchParams({ sessionId: response.session_id }, { replace: true });
      }

      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticUser.id),
        response.user_message,
        response.assistant_message,
      ]);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
      showToast({
        title: "AI Assistant Error",
        description: extractErrorMessage(err),
        variant: "error",
      });
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const handleNewConversation = () => {
    setSessionId(null);
    setSessionTitle("New Consultation");
    setMessages([]);
    setSearchParams({});
  };

  const handleClearConversation = async () => {
    if (!sessionId) {
      setMessages([]);
      return;
    }
    try {
      await chatApi.clearSessionMessages(sessionId);
      setMessages([]);
      showToast({
        title: "Conversation cleared",
        description: "All messages in this session were cleared.",
        variant: "info",
      });
    } catch (err) {
      showToast({
        title: "Failed to clear conversation",
        description: extractErrorMessage(err),
        variant: "error",
      });
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-8.5rem)] min-h-[540px] rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      {/* Chat Header & Retrieval Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-hyundai-navy text-white">
            <Bot className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-hyundai-navy">{sessionTitle}</h2>
            <p className="text-[11px] text-slate-500">
              Top-{ragSettings.topK} retrieval · Min similarity{" "}
              {Math.round(ragSettings.similarityThreshold * 100)}%
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1">
            <Filter className="h-3.5 w-3.5 text-slate-400" />
            <select
              aria-label="Filter by vehicle model"
              value={modelFilter}
              onChange={(e) => setModelFilter(e.target.value)}
              className="text-xs font-medium text-slate-700 bg-transparent focus:outline-none"
            >
              <option value="all">All Models</option>
              {HYUNDAI_MODELS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          {completedDocs.length > 0 && (
            <select
              aria-label="Filter by brochure document"
              value={documentFilter}
              onChange={(e) => setDocumentFilter(e.target.value)}
              className="h-8 max-w-[180px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:outline-none"
            >
              <option value="all">All Brochures ({completedDocs.length})</option>
              {completedDocs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.document_name}
                </option>
              ))}
            </select>
          )}

          <Button variant="outline" size="sm" onClick={handleNewConversation}>
            <Plus className="h-3.5 w-3.5" />
            New Chat
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleClearConversation}
            disabled={messages.length === 0}
          >
            <Eraser className="h-3.5 w-3.5" />
            Clear
          </Button>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 bg-slate-50/40">
        {loadingSession ? (
          <div className="flex items-center justify-center h-full text-sm text-slate-500">
            Loading conversation history...
          </div>
        ) : (
          <>
            {/* Welcome Card */}
            <div className="flex items-start gap-3 max-w-3xl">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-hyundai-navy text-white mt-0.5">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="rounded-2xl rounded-tl-sm border border-sky-100 bg-white p-4 shadow-sm">
                <p className="text-sm text-slate-700 leading-relaxed">{WELCOME_MESSAGE}</p>
                {messages.length === 0 && (
                  <div className="mt-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                      Suggested Questions
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {SUGGESTED_QUESTIONS.map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => sendMessage(q)}
                          disabled={sending}
                          className="rounded-xl border border-sky-200 bg-hyundai-ice/60 px-3 py-1.5 text-left text-xs font-medium text-hyundai-navy hover:bg-hyundai-ice transition-colors"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Conversation Turns */}
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-3 ${
                    isUser ? "justify-end" : "justify-start"
                  }`}
                >
                  {!isUser && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-hyundai-navy text-white mt-0.5">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] sm:max-w-3xl rounded-2xl p-4 shadow-sm ${
                      isUser
                        ? "rounded-tr-sm bg-hyundai-navy text-white"
                        : "rounded-tl-sm border border-slate-200 bg-white text-slate-800"
                    }`}
                  >
                    {isUser ? (
                      <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.message}</p>
                    ) : (
                      <>
                        <MarkdownRenderer content={msg.message} />
                        {msg.sources && msg.sources.length > 0 && (
                          <SourceCitationList sources={msg.sources} />
                        )}
                      </>
                    )}
                    <div
                      className={`mt-2 flex items-center justify-between text-[10px] ${
                        isUser ? "text-sky-200" : "text-slate-400"
                      }`}
                    >
                      <span>{formatDateTime(msg.created_at)}</span>
                      {!isUser && msg.sources && (
                        <Badge variant="default" className="text-[10px] py-0">
                          {msg.sources.length} cited chunks
                        </Badge>
                      )}
                    </div>
                  </div>

                  {isUser && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-hyundai-sky text-white mt-0.5">
                      <UserIcon className="h-4 w-4" />
                    </div>
                  )}
                </div>
              );
            })}

            {/* Typing Indicator */}
            {sending && (
              <div className="flex items-start gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-hyundai-navy text-white">
                  <Bot className="h-4 w-4" />
                </div>
                <div className="rounded-2xl rounded-tl-sm border border-slate-200 bg-white px-4 py-3 shadow-sm flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-hyundai-sky animate-bounce" />
                  <span
                    className="h-2 w-2 rounded-full bg-hyundai-sky animate-bounce"
                    style={{ animationDelay: "150ms" }}
                  />
                  <span
                    className="h-2 w-2 rounded-full bg-hyundai-sky animate-bounce"
                    style={{ animationDelay: "300ms" }}
                  />
                  <span className="text-xs text-slate-500 ml-1">
                    Searching Hyundai brochures & generating answer...
                  </span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {/* Input Footer */}
      <div className="border-t border-slate-200 bg-white p-3 sm:p-4">
        <div className="flex items-end gap-2.5">
          <textarea
            rows={1}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about Hyundai Alcazar features, Creta comparison, or personalized car recommendations..."
            className="flex-1 resize-none rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-hyundai-sky focus:bg-white focus:outline-none focus:ring-2 focus:ring-hyundai-sky/25 max-h-32"
          />
          <Button
            type="button"
            onClick={() => sendMessage()}
            disabled={!inputText.trim() || sending}
            className="h-10 px-4 shrink-0"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Send</span>
          </Button>
        </div>
        <p className="mt-1.5 text-[11px] text-slate-400">
          Press <kbd className="rounded bg-slate-100 px-1 py-0.5 text-slate-600">Enter</kbd> to
          send · <kbd className="rounded bg-slate-100 px-1 py-0.5 text-slate-600">Shift+Enter</kbd>{" "}
          for new line
        </p>
      </div>
    </div>
  );
};
