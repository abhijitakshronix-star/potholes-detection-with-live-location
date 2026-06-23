import { Navigate, Route, Routes } from "react-router-dom";

import { AppShell } from "./app/AppShell";
import { DashboardPage } from "./pages/Dashboard";
import { DefectsPage } from "./pages/Defects";
import { LiveInspectionPage } from "./pages/LiveInspection";
import { MapViewPage } from "./pages/MapView";
import { PilotProgramPage } from "./pages/PilotProgram";
import { RepairTasksPage } from "./pages/RepairTasks";
import { ReportsPage } from "./pages/Reports";
import { SurveyReviewPage } from "./pages/SurveyReview";
import { SurveyTasksPage } from "./pages/SurveyTasks";
import { SurveyWorkspacePage } from "./pages/SurveyWorkspace";
import { SystemSetupPage } from "./pages/SystemSetup";

function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<SurveyTasksPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/surveys/new" element={<SurveyWorkspacePage />} />
        <Route path="/surveys/:surveyId" element={<SurveyWorkspacePage />} />
        <Route path="/survey-review/:surveyId" element={<SurveyReviewPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/system" element={<SystemSetupPage />} />
        <Route path="/map" element={<MapViewPage />} />
        <Route path="/defects" element={<DefectsPage />} />
        <Route path="/repair-tasks" element={<RepairTasksPage />} />
        <Route path="/live-inspection" element={<LiveInspectionPage />} />
        <Route path="/pilot-program" element={<PilotProgramPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default App;
