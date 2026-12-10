import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "@/lib/auth-context";
import { ThemeProvider } from "@/lib/theme";
import { Toaster } from "@/components/ui/sonner";
import IndexPage from "@/routes/index";
import LoginPage from "@/routes/login";
import SignupPage from "@/routes/signup";
import AppLayout from "@/routes/_app";
import Dashboard from "@/routes/_app/dashboard";
import TeamsPage from "@/routes/_app/teams";
import TeamProfile from "@/routes/_app/teams.$id";
import PlayersPage from "@/routes/_app/players";
import PlayerProfile from "@/routes/_app/players.$id";
import SchedulePage from "@/routes/_app/schedule";
import ResultsPage from "@/routes/_app/results";
import StatsPage from "@/routes/_app/stats";
import VenuesPage from "@/routes/_app/venues";
import UsersPage from "@/routes/_app/users";
import UserProfile from "@/routes/_app/users.$id";
import SettingsPage from "@/routes/_app/settings";
import MediaPage from "@/routes/_app/media";
import DatabasePage from "@/routes/_app/database";
import "./styles.css";

const queryClient = new QueryClient();

function App() {
  return (
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AuthProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/" element={<IndexPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/signup" element={<SignupPage />} />
                <Route element={<AppLayout />}>
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/teams" element={<TeamsPage />} />
                  <Route path="/teams/:id" element={<TeamProfile />} />
                  <Route path="/players" element={<PlayersPage />} />
                  <Route path="/players/:id" element={<PlayerProfile />} />
                  <Route path="/schedule" element={<SchedulePage />} />
                  <Route path="/results" element={<ResultsPage />} />
                  <Route path="/stats" element={<StatsPage />} />
                  <Route path="/venues" element={<VenuesPage />} />
                  <Route path="/users" element={<UsersPage />} />
                  <Route path="/users/:id" element={<UserProfile />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/media" element={<MediaPage />} />
                  <Route path="/database" element={<DatabasePage />} />
                </Route>
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
              <Toaster />
            </BrowserRouter>
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </React.StrictMode>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
