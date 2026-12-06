import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Edit3, History, MessageSquare, Plus, Trash2, X } from "lucide-react";
import { chatApi, extractErrorMessage } from "@/services/api";
import { useToast } from "@/context/ToastContext";
import { formatDateTime } from "@/lib/utils";
import type { ChatSession } from "@/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";

export const ChatHistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");

  const fetchSessions = useCallback(async () => {
    try {
      const data = await chatApi.listSessions();
      setSessions(data);
    } catch (err) {
      showToast({
        title: "Failed to load chat history",
        description: extractErrorMessage(err),
        variant: "error",
      });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const startRename = (sess: ChatSession) => {
    setEditingId(sess.id);
    setEditTitle(sess.title);
  };

  const saveRename = async (id: string) => {
    if (!editTitle.trim()) return;
    try {
      const updated = await chatApi.renameSession(id, editTitle.trim());
      setSessions((prev) => prev.map((s) => (s.id === id ? updated : s)));
      setEditingId(null);
      showToast({ title: "Conversation renamed", variant: "success" });
    } catch (err) {
      showToast({
        title: "Rename failed",
        description: extractErrorMessage(err),
        variant: "error",
      });
    }
  };

  const handleDelete = async (sess: ChatSession) => {
    try {
      await chatApi.deleteSession(sess.id);
      setSessions((prev) => prev.filter((s) => s.id !== sess.id));
      showToast({
        title: "Conversation deleted",
        description: `Deleted "${sess.title}".`,
        variant: "success",
      });
    } catch (err) {
      showToast({
        title: "Delete failed",
        description: extractErrorMessage(err),
        variant: "error",
      });
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-hyundai-navy">
              <History className="h-5 w-5 text-hyundai-sky" />
              Saved Conversations
            </CardTitle>
            <CardDescription>
              Reopen previous Hyundai AI consultations, rename sessions, or remove old threads.
            </CardDescription>
          </div>
          <Button onClick={() => navigate("/chat")}>
            <Plus className="h-4 w-4" />
            New Conversation
          </Button>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          ) : sessions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-10 text-center">
              <MessageSquare className="h-10 w-10 text-slate-300 mx-auto mb-3" />
              <p className="text-base font-semibold text-slate-700">No chat history yet</p>
              <p className="text-sm text-slate-500 mt-1">
                Your multi-turn conversations with the Hyundai AI Consultant will appear here.
              </p>
              <Button className="mt-4" onClick={() => navigate("/chat")}>
                Start Your First Chat
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {sessions.map((sess) => (
                <div
                  key={sess.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 hover:border-sky-200 hover:shadow-sm transition-all"
                >
                  <div className="flex-1 min-w-0">
                    {editingId === sess.id ? (
                      <div className="flex items-center gap-2 max-w-md">
                        <Input
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") saveRename(sess.id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          autoFocus
                        />
                        <Button size="icon" onClick={() => saveRename(sess.id)}>
                          <Check className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setEditingId(null)}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => navigate(`/chat?sessionId=${sess.id}`)}
                        className="text-left group block w-full"
                      >
                        <p className="font-semibold text-hyundai-navy group-hover:text-hyundai-sky transition-colors truncate">
                          {sess.title}
                        </p>
                        <p className="text-xs text-slate-500 mt-1 truncate">
                          {sess.last_message_preview || "No messages yet"}
                        </p>
                      </button>
                    )}

                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <Badge variant="sky">{sess.message_count} messages</Badge>
                      <span>Updated {formatDateTime(sess.updated_at)}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => navigate(`/chat?sessionId=${sess.id}`)}
                    >
                      Open Chat
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Rename Conversation"
                      onClick={() => startRename(sess)}
                    >
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Delete Conversation"
                      onClick={() => handleDelete(sess)}
                    >
                      <Trash2 className="h-4 w-4 text-red-600" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
