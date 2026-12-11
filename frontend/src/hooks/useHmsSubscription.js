import { useEffect, useState } from 'react';
import { hmsStore } from '../services/hmsStore';

export function useHmsVersion() {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    return hmsStore.subscribe(() => setVersion((v) => v + 1));
  }, []);
  return version;
}
