import { Dumbbell, House, TrendingUp } from 'lucide-react';
import { NavLink } from 'react-router-dom';

/**
 * The three-tab bar from section 6, fixed to the bottom of the screen.
 *
 * Each tab is a full-height 56px target, comfortably above the 44px minimum,
 * because this gets tapped with sweaty hands mid-set.
 */

const TABS = [
  { to: '/', label: 'Inicio', Icon: House, end: true },
  { to: '/entrenar', label: 'Entrenar', Icon: Dumbbell, end: false },
  { to: '/progreso', label: 'Progreso', Icon: TrendingUp, end: false },
] as const;

export default function BottomNav() {
  return (
    <nav
      // `pb-safe`: the one bottom safe-area rule from section 6.
      className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-border bg-bg"
    >
      <ul className="mx-auto flex w-full max-w-screen-sm">
        {TABS.map(({ to, label, Icon, end }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={end}
              className="flex h-14 flex-col items-center justify-center gap-0.5"
            >
              {({ isActive }) => (
                <>
                  <Icon
                    size={22}
                    strokeWidth={isActive ? 2.4 : 2}
                    className={isActive ? 'text-accent' : 'text-text-tertiary'}
                    aria-hidden="true"
                  />
                  <span
                    className={
                      isActive
                        ? 'text-micro font-semibold text-accent'
                        : 'text-micro text-text-tertiary'
                    }
                  >
                    {label}
                  </span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
