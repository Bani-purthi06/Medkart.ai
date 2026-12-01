import { Navigate, Route, Routes } from "react-router-dom";
import { useLocation } from "react-router-dom";
import { AuthGuard } from "@/components/AuthGuard";
import { SplashScreen } from "@/components/SplashScreen";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { ToastHost } from "@/components/ui/Toast";
import { LoginPage as NewLoginPage } from "@/features/auth/LoginPage";
import { RegisterPage } from "@/features/auth/RegisterPage";
import { LandingPage } from "@/pages/LandingPage";
import { SearchPage } from "@/pages/SearchPage";
import { MedicineDetailPage } from "@/pages/MedicineDetailPage";
import { PrescriptionUploadPage } from "@/pages/PrescriptionUploadPage";
import { PrescriptionReviewPage } from "@/pages/PrescriptionReviewPage";
import { WatchlistPage } from "@/pages/WatchlistPage";
import { AlertsPage } from "@/pages/AlertsPage";
import { ProfilePage } from "@/pages/ProfilePage";
import { ConditionSearchPage } from "@/features/condition-search/ConditionSearchPage";
import { InteractionCheckPage } from "@/features/interaction-warnings/InteractionCheckPage";
import { OrgPortalPage } from "@/features/org-portal/OrgPortalPage";
import { RefillRemindersPage } from "@/features/refill-reminders/RefillRemindersPage";
import { AdminCatalogPage, AdminDashboardPage, AdminScrapersPage, AdminUsersPage } from "@/pages/AdminPages";

export default function App() {
  const location = useLocation();
  const isPublicLanding = location.pathname === "/";
  const isAuthPage = location.pathname === "/login" || location.pathname === "/register";
  return (
    <div className="min-h-screen bg-gradient-to-b from-orange-50 via-amber-50/30 to-white text-ink">
      {!isAuthPage && !isPublicLanding && <Navbar />}
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<NewLoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/search" element={<AuthGuard><SearchPage /></AuthGuard>} />
        <Route path="/medicine/:id" element={<AuthGuard><MedicineDetailPage /></AuthGuard>} />
        <Route path="/symptoms" element={<AuthGuard><ConditionSearchPage /></AuthGuard>} />
        <Route path="/interactions" element={<AuthGuard><InteractionCheckPage /></AuthGuard>} />
        <Route path="/refills" element={<AuthGuard><RefillRemindersPage /></AuthGuard>} />
        <Route path="/org" element={<AuthGuard orgOnly><OrgPortalPage /></AuthGuard>} />
        <Route path="/prescription/upload" element={<AuthGuard><PrescriptionUploadPage /></AuthGuard>} />
        <Route path="/prescription/:id" element={<AuthGuard><PrescriptionReviewPage /></AuthGuard>} />
        <Route path="/watchlist" element={<AuthGuard><WatchlistPage /></AuthGuard>} />
        <Route path="/alerts" element={<AuthGuard><AlertsPage /></AuthGuard>} />
        <Route path="/profile" element={<AuthGuard><ProfilePage /></AuthGuard>} />
        <Route path="/admin/dashboard" element={<AuthGuard adminOnly><AdminDashboardPage /></AuthGuard>} />
        <Route path="/admin/catalog" element={<AuthGuard adminOnly><AdminCatalogPage /></AuthGuard>} />
        <Route path="/admin/users" element={<AuthGuard adminOnly><AdminUsersPage /></AuthGuard>} />
        <Route path="/admin/scrapers" element={<AuthGuard adminOnly><AdminScrapersPage /></AuthGuard>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {!isAuthPage && !isPublicLanding && <Footer />}
      <ToastHost />
    </div>
  );
}
