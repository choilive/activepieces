import { AdminPage } from '@/app/components/admin';

import { CapabilitiesTab } from './capabilities-tab';
import { ProvidersTab } from './providers-tab';
import { TiersTab } from './tiers-tab';
import { UsageTab } from './usage-tab';
import { UsageDetailPage } from './usage-tab/usage-detail-page';
import { UsageListPage } from './usage-tab/usage-list-page';

export default function AIProvidersPage({ section }: AIProvidersPageProps) {
  return <AICenter section={section} />;
}

function AICenter({ section }: { section: AISection }) {
  return (
    <AdminPage width="wide">
      {section === 'providers' ? (
        <ProvidersTab />
      ) : section === 'tiers' ? (
        <TiersTab />
      ) : section === 'usage' ? (
        <UsageTab />
      ) : section === 'usage-list' ? (
        <UsageListPage />
      ) : section === 'usage-detail' ? (
        <UsageDetailPage />
      ) : (
        <CapabilitiesTab />
      )}
    </AdminPage>
  );
}

type AISection =
  | 'providers'
  | 'capabilities'
  | 'tiers'
  | 'usage'
  | 'usage-list'
  | 'usage-detail';

type AIProvidersPageProps = {
  section: AISection;
};
