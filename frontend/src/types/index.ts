export type ProcessingStatus = "Uploaded" | "Processing" | "Completed" | "Failed";

export interface User {
  id: string;
  name: string;
  email: string;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface DocumentItem {
  id: string;
  user_id: string;
  document_name: string;
  vehicle_model: string;
  upload_date: string;
  file_size: number;
  page_count: number;
  chunk_count: number;
  processing_status: ProcessingStatus;
  error_message?: string | null;
}

export interface DocumentListResponse {
  documents: DocumentItem[];
  total: number;
}

export interface SourceCitation {
  document_id: string;
  document_name: string;
  vehicle_model: string;
  page_number: number;
  chunk_id: string;
  snippet: string;
  score?: number | null;
}

export interface ChatMessage {
  id: string;
  session_id: string;
  role: "user" | "assistant";
  message: string;
  sources?: SourceCitation[] | null;
  created_at: string;
}

export interface ChatResponse {
  session_id: string;
  session_title: string;
  user_message: ChatMessage;
  assistant_message: ChatMessage;
  sources: SourceCitation[];
}

export interface ChatSession {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
  message_count: number;
  last_message_preview?: string | null;
}

export interface ChatSessionDetail {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
  messages: ChatMessage[];
}

export interface VehicleSummary {
  model: string;
  slug: string;
  tagline: string;
  brochure_available: boolean;
  document_count: number;
  chunk_count: number;
  documents: DocumentItem[];
  message?: string | null;
}

export interface VehicleDetail {
  model: string;
  slug: string;
  brochure_available: boolean;
  message?: string | null;
  documents: DocumentItem[];
  overview?: string | null;
  specifications: Record<string, string>;
  variants: string[];
  sources: SourceCitation[];
}

export interface VehicleCompareCategory {
  category: string;
  model_a_value: string;
  model_b_value: string;
  is_different: boolean;
}

export interface VehicleCompareResponse {
  model_a: string;
  model_b: string;
  variant_a?: string | null;
  variant_b?: string | null;
  model_a_available: boolean;
  model_b_available: boolean;
  comparison_table: VehicleCompareCategory[];
  summary: string;
  sources_a: SourceCitation[];
  sources_b: SourceCitation[];
}

export interface DashboardStats {
  total_brochures: number;
  completed_documents: number;
  pending_documents: number;
  failed_documents: number;
  total_chat_sessions: number;
  recent_brochures: DocumentItem[];
  recent_chats: ChatSession[];
}

export interface RagSettings {
  topK: number;
  similarityThreshold: number;
  defaultVehicleModel: string;
}

export interface HealthStatus {
  status: string;
  app: string;
  gemini_configured: boolean;
  chat_model: string;
  embedding_model: string;
}
