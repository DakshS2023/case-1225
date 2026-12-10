import type { AdminView } from '@engine/views.ts';
import { useView } from '../../state/view';
export const useAV = () => useView<AdminView>();
