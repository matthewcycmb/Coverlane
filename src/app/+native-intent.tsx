import { incomingSystemPath } from '../../website/shared/content-links';
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  return incomingSystemPath(path);
}
