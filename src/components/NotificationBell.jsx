import React from 'react';
import { WarehouseNotificationBell } from '../features/warehouse/components/Layout/WarehouseNotificationBell';

/**
 * Shared NotificationBell with document.hidden bandwidth protection
 * Automatically pauses background HTTP polling on inactive/hidden browser tabs
 * and resumes immediately when the tab is focused.
 */
export const NotificationBell = (props) => {
  return <WarehouseNotificationBell {...props} />;
};

export default NotificationBell;
