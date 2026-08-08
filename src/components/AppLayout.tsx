import { Outlet } from 'react-router-dom';
import BottomNav from './BottomNav';
import StorageWarning from './StorageWarning';
import { useActiveWorkout } from '../db/hooks';

/**
 * The frame every screen sits in: a phone-width column with the tab bar pinned
 * to the bottom. `max-w-screen-sm` keeps the layout honest when it is opened on
 * a desktop browser during development.
 */
export default function AppLayout() {
  const workout = useActiveWorkout();
  // The minimized workout bar is fixed to the top, so the content has to start
  // below it or the first heading ends up underneath (7.1).
  const hasBar = Boolean(workout);

  return (
    <div className="min-h-dvh bg-bg">
      {/* `pb-nav` clears the fixed tab bar AND the bottom safe area (section 6). */}
      <main
        className={['pb-nav mx-auto w-full max-w-screen-sm', hasBar ? 'pt-12' : ''].join(' ')}
      >
        <StorageWarning />
        <Outlet />
      </main>
      <BottomNav />
    </div>
  );
}
