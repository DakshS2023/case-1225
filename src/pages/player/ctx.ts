import type { PlayerView } from '@engine/views.ts';
import { useView } from '../../state/view';
export const usePV = () => useView<PlayerView>();
