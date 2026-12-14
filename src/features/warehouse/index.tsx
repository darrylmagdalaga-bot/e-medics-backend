import React, { useState } from 'react';
import { WarehouseLayout } from './components/Layout/WarehouseLayout';
import { WarehouseDashboard } from './components/Dashboard/WarehouseDashboard';
import { MedicineRegistry } from './components/MasterData/MedicineRegistry';
import { ProcurementPrices } from './components/MasterData/ProcurementPrices';
import { DeliveryReceipts } from './components/Inbound/DeliveryReceipts';
import { StockDistribution } from './components/Distribution/StockDistribution';
import { MedicineCategories } from './components/MasterData/MedicineCategories';
import { MedicineUnits } from './components/MasterData/MedicineUnits';
import { Suppliers } from './components/MasterData/Suppliers';
import { InventoryInquiry } from './components/Inventory/InventoryInquiry';
import { StockRequests } from './components/Outbound/StockRequests';
import { WarehouseReconciliation } from './components/Reconciliation/WarehouseReconciliation';
import { WarehousePhysicalCount } from './components/PhysicalCount/WarehousePhysicalCount';
import { WarehouseTraceability } from './components/Traceability/WarehouseTraceability';
import { WarehouseSettingsView } from './components/Settings/WarehouseSettingsView';
import { CentralizedReportsHub } from '../reports/CentralizedReportsHub';

export function WarehouseModule({ onLogout }: { onLogout: () => void }) {
  const [activeView, setActiveView] = useState('dashboard');

  const renderView = () => {
    switch (activeView) {
      case 'dashboard':
        return <WarehouseDashboard onNavigate={setActiveView} />;
      case 'categories':
        return <MedicineCategories />;
      case 'units':
        return <MedicineUnits />;
      case 'suppliers':
        return <Suppliers />;
      case 'medicines':
        return <MedicineRegistry />;
      case 'procurement-prices':
        return <ProcurementPrices />;
      case 'receiving':
        return <DeliveryReceipts />;
      case 'stock-requests':
        return <StockRequests />;
      case 'distribution':
        return <StockDistribution />;
      case 'inventory':
        return <InventoryInquiry />;
      case 'physical-count':
        return <WarehousePhysicalCount />;
      case 'reconciliation':
        return <WarehouseReconciliation />;
      case 'traceability':
        return <WarehouseTraceability />;
      case 'reports':
        return <CentralizedReportsHub role="warehouse" />;
      case 'administration':
      default:
        return <WarehouseSettingsView onNavigate={setActiveView} onLogout={onLogout} />;
    }
  };

  return (
    <WarehouseLayout
      activeView={activeView}
      onNavigate={setActiveView}
      onLogout={onLogout}
    >
      {renderView()}
    </WarehouseLayout>
  );
}
