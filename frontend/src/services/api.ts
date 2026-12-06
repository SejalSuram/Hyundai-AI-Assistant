import axios, { AxiosError } from "axios";
import type {
  AuthResponse,
  ChatResponse,
  ChatSession,
  ChatSessionDetail,
  DashboardStats,
  DocumentItem,
  DocumentListResponse,
  HealthStatus,
  User,
  VehicleCompareResponse,
  VehicleDetail,
  VehicleSummary,
} from "@/types";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "/api";

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("hyundai_ai_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      const path = window.location.pathname;
      if (path !== "/login" && path !== "/register") {
        localStorage.removeItem("hyundai_ai_token");
        localStorage.removeItem("hyundai_ai_user");
        window.dispatchEvent(new Event("hyundai-auth-expired"));
      }
    }
    return Promise.reject(error);
  }
);

export function extractErrorMessage(err: unknown, fallback = "Something went wrong."): string {
  if (axios.isAxiosError(err)) {
    if (!err.response) {
      return "Cannot reach the backend API server. Ensure the FastAPI server is running on port 8000.";
    }
    const detail = err.response?.data?.detail;
    if (typeof detail === "string" && detail.trim()) return detail;
    if (Array.isArray(detail) && detail[0]?.msg) return String(detail[0].msg);
    if (err.message) return err.message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export const authApi = {
  register: async (name: string, email: string, password: string): Promise<AuthResponse> => {
    const { data } = await apiClient.post<AuthResponse>("/auth/register", {
      name,
      email,
      password,
    });
    return data;
  },
  login: async (email: string, password: string): Promise<AuthResponse> => {
    const { data } = await apiClient.post<AuthResponse>("/auth/login", {
      email,
      password,
    });
    return data;
  },
  me: async (): Promise<User> => {
    const { data } = await apiClient.get<User>("/auth/me");
    return data;
  },
};

export const dashboardApi = {
  getStats: async (): Promise<DashboardStats> => {
    const { data } = await apiClient.get<DashboardStats>("/dashboard/stats");
    return data;
  },
};

export const documentsApi = {
  list: async (params?: { search?: string; vehicle_model?: string }): Promise<DocumentListResponse> => {
    const { data } = await apiClient.get<DocumentListResponse>("/documents", { params });
    return data;
  },
  upload: async (file: File, vehicleModel: string): Promise<DocumentItem> => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("vehicle_model", vehicleModel);
    const { data } = await apiClient.post<DocumentItem>("/documents/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data;
  },
  get: async (id: string): Promise<DocumentItem> => {
    const { data } = await apiClient.get<DocumentItem>(`/documents/${id}`);
    return data;
  },
  reprocess: async (id: string): Promise<DocumentItem> => {
    const { data } = await apiClient.post<DocumentItem>(`/documents/${id}/reprocess`);
    return data;
  },
  remove: async (id: string): Promise<void> => {
    await apiClient.delete(`/documents/${id}`);
  },
};

export const chatApi = {
  sendMessage: async (payload: {
    message: string;
    session_id?: string | null;
    top_k?: number;
    similarity_threshold?: number;
    vehicle_model?: string | null;
    document_id?: string | null;
  }): Promise<ChatResponse> => {
    const { data } = await apiClient.post<ChatResponse>("/chat", payload);
    return data;
  },
  listSessions: async (): Promise<ChatSession[]> => {
    const { data } = await apiClient.get<ChatSession[]>("/chat/sessions");
    return data;
  },
  getSession: async (sessionId: string): Promise<ChatSessionDetail> => {
    const { data } = await apiClient.get<ChatSessionDetail>(`/chat/sessions/${sessionId}`);
    return data;
  },
  renameSession: async (sessionId: string, title: string): Promise<ChatSession> => {
    const { data } = await apiClient.patch<ChatSession>(`/chat/sessions/${sessionId}`, {
      title,
    });
    return data;
  },
  clearSessionMessages: async (sessionId: string): Promise<void> => {
    await apiClient.delete(`/chat/sessions/${sessionId}/messages`);
  },
  deleteSession: async (sessionId: string): Promise<void> => {
    await apiClient.delete(`/chat/sessions/${sessionId}`);
  },
};

export const vehiclesApi = {
  list: async (): Promise<VehicleSummary[]> => {
    const { data } = await apiClient.get<VehicleSummary[]>("/vehicles");
    return data;
  },
  getDetail: async (model: string): Promise<VehicleDetail> => {
    const { data } = await apiClient.get<VehicleDetail>(
      `/vehicles/${encodeURIComponent(model)}`
    );
    return data;
  },
  compare: async (payload: {
    model_a: string;
    model_b: string;
    variant_a?: string;
    variant_b?: string;
  }): Promise<VehicleCompareResponse> => {
    const { data } = await apiClient.post<VehicleCompareResponse>("/vehicles/compare", payload);
    return data;
  },
};

export const systemApi = {
  health: async (): Promise<HealthStatus> => {
    const { data } = await apiClient.get<HealthStatus>("/health");
    return data;
  },
};
