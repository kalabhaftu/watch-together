import { PublicEntry } from '../ui/public-entry';
import { UNAVAILABLE_DESCRIPTION, UNAVAILABLE_TITLE } from './unavailable-content';

export default function UnavailablePage() {
  return (
    <PublicEntry
      title={UNAVAILABLE_TITLE}
      description={UNAVAILABLE_DESCRIPTION}
    />
  );
}
