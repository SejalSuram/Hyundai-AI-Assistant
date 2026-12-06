import React, { useState } from "react";
import { BookOpen, ChevronDown, ChevronUp, FileText } from "lucide-react";
import type { SourceCitation } from "@/types";
import { Badge } from "@/components/ui/Badge";

interface SourceCitationListProps {
  sources: SourceCitation[];
  title?: string;
}

export const SourceCitationList: React.FC<SourceCitationListProps> = ({
  sources,
  title = "Brochure Sources",
}) => {
  const [expanded, setExpanded] = useState(false);

  if (!sources || sources.length === 0) return null;

  return (
    <div className="mt-3 rounded-xl border border-sky-100 bg-sky-50/60 p-3">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between text-left text-xs font-semibold text-hyundai-navy"
      >
        <span className="flex items-center gap-1.5">
          <BookOpen className="h-3.5 w-3.5 text-hyundai-sky" />
          {title} ({sources.length})
        </span>
        {expanded ? (
          <ChevronUp className="h-4 w-4 text-slate-500" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-500" />
        )}
      </button>

      {!expanded && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {sources.slice(0, 4).map((src) => (
            <Badge key={src.chunk_id} variant="sky" className="text-[11px]">
              <FileText className="h-3 w-3" />
              {src.document_name} · p.{src.page_number}
            </Badge>
          ))}
          {sources.length > 4 && (
            <Badge variant="default" className="text-[11px]">
              +{sources.length - 4} more
            </Badge>
          )}
        </div>
      )}

      {expanded && (
        <div className="mt-2.5 space-y-2">
          {sources.map((src) => (
            <div
              key={src.chunk_id}
              className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <span className="font-semibold text-hyundai-navy flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-hyundai-sky" />
                  {src.document_name}
                </span>
                <div className="flex items-center gap-1.5">
                  <Badge variant="sky">{src.vehicle_model}</Badge>
                  <Badge variant="default">Page {src.page_number}</Badge>
                  {typeof src.score === "number" && (
                    <Badge variant="success">{Math.round(src.score * 100)}% match</Badge>
                  )}
                </div>
              </div>
              <p className="text-slate-600 leading-relaxed">{src.snippet}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
