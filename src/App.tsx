import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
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
import BracketPage from "@/routes/_app/bracket";
import ResultsPage from "@/routes/_app/results";
import StatsPage from "@/routes/_app/stats";
import AnnouncementsPage from "@/routes/_app/announcements";
import SuggestionsPage from "@/routes/_app/suggestions";
import VenuesPage from "@/routes/_app/venues";
import UsersPage from "@/routes/_app/users";
import UserProfile from "@/routes/_app/users.$id";
import ProfilePage from "@/routes/_app/profile";
import SettingsPage from "@/routes/_app/settings";
import SeasonsPage from "@/routes/_app/seasons";
import MediaPage from "@/routes/_app/media";
import HolidaysPage from "@/routes/_app/holidays";
import DatabasePage from "@/routes/_app/database";

const createInitialQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  });

const queryClient = createInitialQueryClient();

export default function App() {
  return (
    <React.StrictMode>
      <MotionConfig reducedMotion="user">
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <AuthProvider>
              <BrowserRouter>
                <Routes>
                  {/* Entry & Auth routes */}
                  <Route path="/" element={<IndexPage />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/signup" element={<SignupPage />} />

                  {/* Authenticated / Guest Portal Workspace */}
                  <Route element={<AppLayout />}>
                    <Route path="/dashboard" element={<Dashboard />} />
                    <Route path="/teams" element={<TeamsPage />} />
                    <Route path="/teams/:id" element={<TeamProfile />} />
                    <Route path="/players" element={<PlayersPage />} />
                    <Route path="/players/:id" element={<PlayerProfile />} />
                    <Route path="/schedule" element={<SchedulePage />} />
                    <Route path="/bracket" element={<BracketPage />} />
                    <Route path="/results" element={<ResultsPage />} />
                    <Route path="/stats" element={<StatsPage />} />
                    <Route path="/announcements" element={<AnnouncementsPage />} />
                    <Route path="/suggestions" element={<SuggestionsPage />} />
                    <Route path="/venues" element={<VenuesPage />} />
                    <Route path="/profile" element={<ProfilePage />} />
                    <Route path="/users" element={<UsersPage />} />
                    <Route path="/users/:id" element={<UserProfile />} />
                    <Route path="/seasons" element={<SeasonsPage />} />
                    <Route path="/settings" element={<SettingsPage />} />
                    <Route path="/media" element={<MediaPage />} />
                    <Route path="/holidays" element={<HolidaysPage />} />
                    <Route path="/database" element={<DatabasePage />} />
                  </Route>

                  {/* Fallback */}
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
                <Toaster closeButton />
              </BrowserRouter>
            </AuthProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </MotionConfig>
    </React.StrictMode>
  );
}
