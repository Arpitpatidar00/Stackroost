import type { ReactNode } from 'react';
import { useVersionPolicy } from '../api/useVersionPolicy';
import { UpdateRequired } from './UpdateRequired';

/** Renders the app, or the update screen when this build is below the supported minimum. */
export const ForceUpdateGate = ({ children }: { children: ReactNode }) => {
  const status = useVersionPolicy();
  if (status?.updateRequired) return <UpdateRequired status={status} />;
  return <>{children}</>;
};
