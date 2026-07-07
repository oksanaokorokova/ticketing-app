import { Routes, Route, Navigate } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import AppLayout from "./components/AppLayout.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import VerifyPage from "./pages/VerifyPage.jsx";
import ResendVerificationPage from "./pages/ResendVerificationPage.jsx";
import BoardPage from "./pages/BoardPage.jsx";
import TicketDetailPage from "./pages/TicketDetailPage.jsx";
import TeamsPage from "./pages/TeamsPage.jsx";
import EpicsPage from "./pages/EpicsPage.jsx";

export default function App() {
  return (
    <Routes>
      {/* Public routes: simple header only */}
      <Route element={<Layout />}>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/verify" element={<VerifyPage />} />
        <Route path="/resend" element={<ResendVerificationPage />} />
      </Route>

      {/* Signed-in routes: header with navigation + Log out, session-guarded */}
      <Route element={<AppLayout />}>
        <Route path="/board" element={<BoardPage />} />
        <Route path="/tickets/:id" element={<TicketDetailPage />} />
        <Route path="/teams" element={<TeamsPage />} />
        <Route path="/epics" element={<EpicsPage />} />
      </Route>

      {/* Default and unknown paths go to the board (which redirects to login
          if there is no session) */}
      <Route path="/" element={<Navigate to="/board" replace />} />
      <Route path="*" element={<Navigate to="/board" replace />} />
    </Routes>
  );
}
