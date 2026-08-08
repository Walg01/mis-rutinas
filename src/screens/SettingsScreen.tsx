import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import SettingSwitch from '../components/SettingSwitch';
import RestPicker from '../components/RestPicker';
import { useEquipment, useMuscleGroups, useSettings, updateSettings } from '../db/hooks';
import { formatWeight } from '../lib/units';
import { formatLongDate, formatMmSs } from '../lib/format';
import { canVibrate, playCheckTone, playRestEndAlert, unlockAudio } from '../lib/sound';
import type { Unit } from '../db/schema';

const UNIT_OPTIONS: { value: Unit; label: string }[] = [
  { value: 'kg', label: 'Kilogramos (kg)' },
  { value: 'lb', label: 'Libras (lb)' },
];

/**
 * Section 7.13 — Ajustes.
 *
 * Phase 1 ships the unit switch only. The catalog counts are shown read-only:
 * they are the visible proof that seeding ran and survived a reload.
 */
export default function SettingsScreen() {
  const settings = useSettings();
  const muscleGroups = useMuscleGroups();
  const equipment = useEquipment();
  const [restOpen, setRestOpen] = useState(false);

  return (
    <>
      <header className="flex items-center gap-1 px-2 pt-6 pb-3">
        <Link
          to="/"
          aria-label="Volver a Inicio"
          className="flex size-11 items-center justify-center rounded-button text-accent active:bg-surface-2"
        >
          <ChevronLeft size={24} aria-hidden="true" />
        </Link>
        <h1 className="text-display font-bold tracking-tight text-text">Ajustes</h1>
      </header>

      <div className="space-y-6 px-4">
        <section>
          <h2 className="mb-3 text-caption font-semibold tracking-wide text-text-secondary uppercase">
            Unidades
          </h2>

          <div className="flex gap-2">
            {UNIT_OPTIONS.map(({ value, label }) => {
              const isActive = settings?.unit === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => void updateSettings({ unit: value })}
                  className={[
                    'flex-1 rounded-button border px-3 py-3 text-sub font-semibold',
                    isActive
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-border bg-bg text-text-secondary',
                  ].join(' ')}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {settings && (
            <p className="mt-3 text-caption text-text-secondary">
              Ejemplo: 100 kg se muestran como{' '}
              <span className="tabular font-semibold text-text">
                {formatWeight(100, settings.unit)}
              </span>
              .
            </p>
          )}
          <p className="mt-1 text-caption text-text-tertiary">
            Cambiar la unidad no altera ningún dato guardado: los pesos se guardan
            siempre en kilogramos y solo cambia cómo se muestran.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-caption font-semibold tracking-wide text-text-secondary uppercase">
            Descanso
          </h2>

          <button
            type="button"
            onClick={() => setRestOpen(true)}
            className="tabular flex min-h-11 w-full items-center justify-between rounded-card border border-border bg-surface px-4 py-3 text-sub text-accent"
          >
            <span className="text-text">Descanso por defecto</span>
            <span className="font-semibold">
              {settings ? formatMmSs(settings.defaultRestSeconds) : '—'}
            </span>
          </button>
          <p className="mt-2 text-caption text-text-tertiary">
            El que llevan los ejercicios nuevos al añadirlos a una rutina.
          </p>
        </section>

        {settings && (
          <section>
            <h2 className="mb-3 text-caption font-semibold tracking-wide text-text-secondary uppercase">
              Avisos
            </h2>

            <div className="divide-y divide-border overflow-hidden rounded-card border border-border">
              <SettingSwitch
                label="Sonido del temporizador"
                hint="Tres pitidos al terminar el descanso."
                checked={settings.timerSoundEnabled}
                onChange={(value) => void updateSettings({ timerSoundEnabled: value })}
                onTest={() => {
                  // The audio has to be opened by a user gesture; this button is one.
                  unlockAudio();
                  playRestEndAlert({ sound: true, vibration: false });
                }}
              />
              <SettingSwitch
                label="Vibración"
                hint={
                  canVibrate()
                    ? 'Vibra a la vez que los pitidos.'
                    : 'Este navegador no puede vibrar; en el teléfono sí.'
                }
                checked={settings.timerVibrationEnabled}
                onChange={(value) => void updateSettings({ timerVibrationEnabled: value })}
                onTest={() => playRestEndAlert({ sound: false, vibration: true })}
              />
              <SettingSwitch
                label="Sonido del check"
                hint="Un tono corto al marcar una serie."
                checked={settings.setCheckSoundEnabled}
                onChange={(value) => void updateSettings({ setCheckSoundEnabled: value })}
                onTest={() => {
                  unlockAudio();
                  playCheckTone(true);
                }}
              />
            </div>

            <p className="mt-2 text-caption text-text-tertiary">
              Para que suene el aviso, mantén la app abierta durante el entrenamiento.
            </p>
          </section>
        )}

        {settings && (
          <section>
            <h2 className="mb-3 text-caption font-semibold tracking-wide text-text-secondary uppercase">
              Entrenamiento
            </h2>

            <div className="divide-y divide-border overflow-hidden rounded-card border border-border">
              <SettingSwitch
                label="Mantener la pantalla encendida"
                hint="Evita que Android apague la pantalla y silencie el aviso."
                checked={settings.keepScreenAwake}
                onChange={(value) => void updateSettings({ keepScreenAwake: value })}
              />
              <SettingSwitch
                label="Contar el calentamiento en el volumen"
                hint="Al cambiarlo se recalculan los totales; no se toca ningún dato guardado."
                checked={settings.countWarmupInVolume}
                onChange={(value) => void updateSettings({ countWarmupInVolume: value })}
              />
            </div>
          </section>
        )}

        <section>
          <h2 className="mb-3 text-caption font-semibold tracking-wide text-text-secondary uppercase">
            Catálogos
          </h2>

          <ul className="divide-y divide-border overflow-hidden rounded-card border border-border">
            <li className="flex items-center justify-between bg-surface px-4 py-3">
              <span className="text-sub text-text">Grupos musculares</span>
              <span className="tabular text-sub text-text-secondary">
                {muscleGroups?.length ?? '—'}
              </span>
            </li>
            <li className="flex items-center justify-between bg-surface px-4 py-3">
              <span className="text-sub text-text">Equipamiento</span>
              <span className="tabular text-sub text-text-secondary">
                {equipment?.length ?? '—'}
              </span>
            </li>
          </ul>

          <p className="mt-3 text-caption text-text-tertiary">
            Editar los catálogos y el resto de ajustes llega en fases posteriores.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-caption font-semibold tracking-wide text-text-secondary uppercase">
            Copia de seguridad
          </h2>

          <Link
            to="/ajustes/copia"
            className="flex items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-3.5"
          >
            <span className="text-sub text-text">Exportar e importar</span>
            <ChevronRight size={18} className="text-text-secondary" aria-hidden="true" />
          </Link>

          <p className="mt-2 text-caption text-text-tertiary">
            {settings?.lastBackupAt
              ? `Última copia: ${formatLongDate(settings.lastBackupAt)}.`
              : 'Todavía no has hecho ninguna copia. Es la única red de seguridad que hay.'}
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-caption font-semibold tracking-wide text-text-secondary uppercase">
            Ejercicios
          </h2>

          <Link
            to="/ajustes/archivados"
            className="flex items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-3.5"
          >
            <span className="text-sub text-text">Ejercicios archivados</span>
            <ChevronRight size={18} className="text-text-secondary" aria-hidden="true" />
          </Link>

          <p className="mt-3 text-caption text-text-tertiary">
            Los ejercicios que borras se archivan: siguen aquí por si los quieres recuperar y tu
            historial no se pierde.
          </p>
        </section>
      </div>

      {restOpen && settings && (
        <RestPicker
          value={settings.defaultRestSeconds}
          onChange={(seconds) => void updateSettings({ defaultRestSeconds: seconds ?? 90 })}
          onClose={() => setRestOpen(false)}
        />
      )}
    </>
  );
}
