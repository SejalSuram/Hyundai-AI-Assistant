import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "@/context/AuthContext";
import { SettingsProvider } from "@/context/SettingsContext";
import { ToastProvider } from "@/context/ToastContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { ToastContainer } from "@/components/ui/ToastContainer";
import { DashboardLayout } from "@/layouts/DashboardLayout";
import { LoginPage } from "@/pages/LoginPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { ChatPage } from "@/pages/ChatPage";
import { VehicleExplorerPage } from "@/pages/VehicleExplorerPage";
import { CompareVehiclesPage } from "@/pages/CompareVehiclesPage";
import { DocumentLibraryPage } from "@/pages/DocumentLibraryPage";
import { ChatHistoryPage } from "@/pages/ChatHistoryPage";
import { SettingsPage } from "@/pages/SettingsPage";

export const App: React.FC = () => {
  return (
    <ToastProvider>
      <AuthProvider>
        <SettingsProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage initialMode="login" />} />
              <Route path="/register" element={<LoginPage initialMode="register" />} />

              <Route
                element={
                  <ProtectedRoute>
                    <DashboardLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/chat" element={<ChatPage />} />
                <Route path="/vehicles" element={<VehicleExplorerPage />} />
                <Route path="/compare" element={<CompareVehiclesPage />} />
                <Route path="/documents" element={<DocumentLibraryPage />} />
                <Route path="/history" element={<ChatHistoryPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </BrowserRouter>
          <ToastContainer />
        </SettingsProvider>
      </AuthProvider>
    </ToastProvider>
  );
};

export default App;
