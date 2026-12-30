'use client';

/**
 * ============================================================================
 * STAYWISE PLATFORM — MAIN VIEW ORCHESTRATOR & APPLICATION SHELL
 * ============================================================================
 * This is the root page component (`/`). It wraps the UI with `AppStateProvider`
 * and dynamically renders the appropriate dashboard or module view based on:
 * 1. Current Authentication State (unauthenticated -> LoginView)
 * 2. Active User Persona (activeRole: 'owner' | 'tenant' | 'admin' | 'manager' | etc.)
 * 3. Active View (activeView: 'dashboard' | 'properties' | 'rentflow' | 'pg' | etc.)
 * 
 * Tenants are strictly confined to tenant-specific views for privacy & isolation.
 * ============================================================================
 */

import React from 'react';
import { AppStateProvider, useAppState } from '../context/AppStateContext';
import LoginView from '../components/auth/LoginView';
import TopHeader from '../components/layout/TopHeader';
import FloatingNavRail from '../components/layout/FloatingNavRail';
import MobileNav from '../components/layout/MobileNav';
import GlobalSearchModal from '../components/layout/GlobalSearchModal';
import LiveActivityTicker from '../components/layout/LiveActivityTicker';

// Dashboards
import OwnerDashboard from '../components/dashboards/OwnerDashboard';
import TenantDashboard from '../components/dashboards/TenantDashboard';
import AdminDashboard from '../components/dashboards/AdminDashboard';

// Modules
import PropertyList from '../components/modules/properties/PropertyList';
import AddPropertyModal from '../components/modules/properties/AddPropertyModal';
import EditPropertyModal from '../components/modules/properties/EditPropertyModal';
import ExistingTenantWizardModal from '../components/modules/onboarding/ExistingTenantWizardModal';
import RentFlowOverview from '../components/modules/rentflow/RentFlowOverview';
import PayRentModal from '../components/modules/rentflow/PayRentModal';
import RentReceiptModal from '../components/modules/rentflow/RentReceiptModal';
import VacancyEngine from '../components/modules/vacancy/VacancyEngine';
import MaintenanceList from '../components/modules/maintenance/MaintenanceList';
import CreateTicketModal from '../components/modules/maintenance/CreateTicketModal';
import LeadsCRM from '../components/modules/leasing/LeadsCRM';
import EstateHospitalityDashboard from '../components/dashboards/EstateHospitalityDashboard';
import EstateSettingsView from '../components/modules/estate/EstateSettingsView';
import TenantSettingsView from '../components/modules/tenant/TenantSettingsView';
import StaywiseAIPanel from '../components/modules/ai/StaywiseAIPanel';
import MarketplaceNRI from '../components/modules/services/MarketplaceNRI';

import TenantsDirectory from '../components/modules/tenants/TenantsDirectory';
import FinancialAnalyticsView from '../components/modules/analytics/FinancialAnalyticsView';
import SettingsView from '../components/modules/settings/SettingsView';
import UploadElectricityBillModal from '../components/modules/rentflow/UploadElectricityBillModal';

// Master Universe Architectural Modules
import PGBedManagementView from '../components/modules/pg/PGBedManagementView';
import CommercialCAMView from '../components/modules/commercial/CommercialCAMView';
import MoveFlowRetentionView from '../components/modules/moveflow/MoveFlowRetentionView';
import FindHomeView from '../components/modules/discovery/FindHomeView';
import LandingPageView from '../components/landing/LandingPageView';
import StaywiseRewardsHub from '../components/modules/rewards/StaywiseRewardsHub';
import RentProtectHub from '../components/modules/rentprotect/RentProtectHub';
import StaywiseWalletPanel from '../components/modules/wallet/StaywiseWalletPanel';

function MainAppShell() {
  const { 
    isAuthenticated, 
    activeRole, 
    activeView, 
    setActiveView,
    isUploadBillModalOpen, 
    setIsUploadBillModalOpen, 
    preselectedUnitForUpload 
  } = useAppState();

  const [unauthScreen, setUnauthScreen] = React.useState<'landing' | 'login'>(() => {
    if (typeof window !== 'undefined') {
      try {
        const urlParams = new URLSearchParams(window.location.search);
        if (urlParams.get('login') === 'true' || urlParams.get('view') === 'login' || urlParams.get('logout') === 'true') {
          return 'login';
        }
        const saved = sessionStorage.getItem('staywise_unauth_screen') || localStorage.getItem('staywise_unauth_screen');
        if (saved === 'login') return 'login';
      } catch (e) {}
    }
    return 'landing';
  });

  // Check URL query parameters (?login=true or ?view=login)
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.get('login') === 'true' || urlParams.get('view') === 'login' || urlParams.get('logout') === 'true') {
        setUnauthScreen('login');
      }
    } catch (e) {}
  }, []);

  const [isHydrating, setIsHydrating] = React.useState(true);

  React.useEffect(() => {
    setIsHydrating(false);
  }, []);

  // Prevent landing page flash on refresh while auth state hydrates from storage
  if (isHydrating) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center bg-[#F7F8F6] gap-3 font-sans">
        <div className="h-11 w-11 rounded-2xl bg-[#06110c] text-[#a31c1b] flex items-center justify-center font-black text-lg shadow-sm animate-pulse">
          ✦
        </div>
        <div className="flex items-center gap-2 text-xs font-bold text-[#546E7A]">
          <span className="h-3.5 w-3.5 rounded-full border-2 border-[#06110c] border-t-transparent animate-spin" />
          <span>Loading Staywise...</span>
        </div>
      </div>
    );
  }

  // If not logged in, render the modern high-converting Landing Page or LoginView
  if (!isAuthenticated) {
    if (unauthScreen === 'login') {
      return (
        <LoginView 
          onBackToLanding={() => {
            try {
              sessionStorage.removeItem('staywise_unauth_screen');
              localStorage.removeItem('staywise_unauth_screen');
            } catch (e) {}
            setUnauthScreen('landing');
          }} 
        />
      );
    }
    return (
      <LandingPageView 
        onNavigateToLogin={() => {
          try {
            sessionStorage.setItem('staywise_unauth_screen', 'login');
          } catch (e) {}
          setUnauthScreen('login');
        }} 
      />
    );
  }


  const renderActiveView = () => {
    // Strict Tenant Boundary - Only allow self views
    if (activeRole === 'tenant') {
      switch (activeView) {
        case 'find_home':
          return <FindHomeView />;
        case 'rentflow':
        case 'reports':
          return <RentFlowOverview />;
        case 'rewards':
          return <StaywiseRewardsHub />;
        case 'rent_protect':
          return <RentProtectHub />;
        case 'wallet':
          return <StaywiseWalletPanel standalone />;
        case 'maintenance':
          return <MaintenanceList />;
        case 'ai':
          return <StaywiseAIPanel />;
        case 'moveflow':
        case 'referrals':
          return <MoveFlowRetentionView />;
        case 'settings':
          return <TenantSettingsView />;
        case 'dashboard':
        default:
          return <TenantDashboard />;
      }
    }

    // Dedicated EstateOS & Hospitality Operating System (Villas, Campuses, Airbnb & Hotels)
    if (activeRole === 'estate_manager') {
      switch (activeView) {
        case 'maintenance':
          return <MaintenanceList />;
        case 'ai':
          return <StaywiseAIPanel />;
        case 'bookings':
          return <EstateHospitalityDashboard initialTab="BOOKINGS" />;
        case 'villas':
          return <EstateHospitalityDashboard initialTab="VILLAS" />;
        case 'housekeeping':
          return <EstateHospitalityDashboard initialTab="HOUSEKEEPING" />;
        case 'assets':
          return <EstateHospitalityDashboard initialTab="ASSETS" />;
        case 'staff':
          return <EstateHospitalityDashboard initialTab="STAFF" />;
        case 'pricing':
          return <EstateHospitalityDashboard initialTab="PRICING" />;
        case 'rent_protect':
          return <RentProtectHub />;
        case 'wallet':
          return <StaywiseWalletPanel standalone />;
        case 'settings':
          return <EstateSettingsView />;
        case 'overview':
        case 'estate':
        case 'dashboard':
        default:
          return <EstateHospitalityDashboard initialTab="OVERVIEW" />;
      }
    }

    // Dedicated Super Admin Governance Center
    if (activeRole === 'admin') {
      switch (activeView) {
        case 'rent_protect':
          return <RentProtectHub />;
        case 'wallet':
          return <StaywiseWalletPanel standalone />;
        case 'properties':
          return <PropertyList />;
        case 'tenants':
          return <TenantsDirectory />;
        case 'rentflow':
          return <RentFlowOverview />;
        case 'reports':
          return <FinancialAnalyticsView />;
        case 'maintenance':
          return <MaintenanceList />;
        case 'ai':
          return <StaywiseAIPanel />;
        case 'settings':
          return <SettingsView />;
        case 'dashboard':
        default:
          return <AdminDashboard />;
      }
    }

    if (activeView === 'dashboard') {
      switch (activeRole) {
        case 'owner':
        default:
          return <OwnerDashboard />;
      }
    }

    switch (activeView) {
      case 'properties':
        return <PropertyList />;
      case 'pg':
        return <PGBedManagementView />;
      case 'commercial':
        return <CommercialCAMView />;
      case 'moveflow':
      case 'referrals':
        return <MoveFlowRetentionView />;
      case 'rentflow':
        return <RentFlowOverview />;
      case 'rewards':
        return <StaywiseRewardsHub />;
      case 'rent_protect':
        return <RentProtectHub />;
      case 'wallet':
        return <StaywiseWalletPanel standalone />;
      case 'maintenance':
        return <MaintenanceList />;
      case 'leads':
        return <LeadsCRM />;
      case 'vacancy':
        return <VacancyEngine />;
      case 'marketplace':
        return <MarketplaceNRI />;
      case 'ai':
        return <StaywiseAIPanel />;
      case 'tenants':
        return <TenantsDirectory />;
      case 'reports':
        return <FinancialAnalyticsView />;
      case 'find_home':
        return <FindHomeView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <OwnerDashboard />;
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8F6] text-[#171717] flex font-sans selection:bg-[#06110c] selection:text-white overflow-x-hidden">
      {/* Left Sidebar Navigation matching reference design */}
      <FloatingNavRail />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 bg-white lg:rounded-l-[2.5rem] my-0 lg:my-3 lg:mr-3 shadow-sm border-l-0 lg:border-l border-[#D2DDD7] overflow-hidden min-h-[calc(100vh-1.5rem)]">
        {/* Top Header */}
        <TopHeader />

        {/* Content Canvas */}
        <main className="flex-1 p-3 sm:p-6 pb-28 lg:pb-8 w-full mx-auto overflow-y-auto">
          {renderActiveView()}
        </main>
      </div>

      {/* Mobile Sticky Navigation and Dynamic FAB */}
      <MobileNav />

      {/* Proactive Live Activity Tickers (matching competitor's top AI notification and bottom-right live money collection toast) */}
      <LiveActivityTicker />

      {/* Global Modals */}
      <GlobalSearchModal />
      <AddPropertyModal />
      <EditPropertyModal />
      <ExistingTenantWizardModal />
      <PayRentModal />
      <RentReceiptModal />
      <CreateTicketModal />
      <UploadElectricityBillModal 
        isOpen={isUploadBillModalOpen} 
        onClose={() => setIsUploadBillModalOpen(false)} 
        preselectedUnit={preselectedUnitForUpload} 
      />
    </div>
  );
}

export default function Home() {
  return (
    <AppStateProvider>
      <MainAppShell />
    </AppStateProvider>
  );
}
