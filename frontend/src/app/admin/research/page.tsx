'use client';

import AuthenticatedPage from '@/components/AuthenticatedPage';
import ResearchDashboard from './_components/ResearchDashboard';

export default function ResearchPage() {
  return (
    <AuthenticatedPage
      currentHref="/admin/research"
      breadcrumb="Dados para pesquisa"
      requiredAction="viewResearchData"
    >
      {() => <ResearchDashboard />}
    </AuthenticatedPage>
  );
}
