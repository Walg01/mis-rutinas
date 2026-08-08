import Sheet from './Sheet';
import SettingSwitch from './SettingSwitch';
import { updateSettings } from '../db/hooks';
import { playCheckTone, playRestEndAlert } from '../lib/sound';
import type { Settings } from '../db/schema';

interface Props {
  settings: Settings;
  onClose: () => void;
}

/**
 * "Ajustes del entrenamiento" — the button of 7.9.
 *
 * The same switches as Ajustes, reachable without leaving the session: mid-set
 * is exactly when you discover the beep is too loud for the gym you are in.
 */
export default function WorkoutSettingsSheet({ settings, onClose }: Props) {
  return (
    <Sheet title="Ajustes del entrenamiento" onClose={onClose}>
      <div className="divide-y divide-border">
        <SettingSwitch
          label="Sonido del temporizador"
          hint="Tres pitidos al terminar el descanso."
          checked={settings.timerSoundEnabled}
          onChange={(value) => void updateSettings({ timerSoundEnabled: value })}
          onTest={() => playRestEndAlert({ sound: true, vibration: false })}
        />
        <SettingSwitch
          label="Vibración"
          hint="Vibra a la vez que los pitidos."
          checked={settings.timerVibrationEnabled}
          onChange={(value) => void updateSettings({ timerVibrationEnabled: value })}
          onTest={() => playRestEndAlert({ sound: false, vibration: true })}
        />
        <SettingSwitch
          label="Sonido del check"
          hint="Un tono corto al marcar una serie."
          checked={settings.setCheckSoundEnabled}
          onChange={(value) => void updateSettings({ setCheckSoundEnabled: value })}
          onTest={() => playCheckTone(true)}
        />
        <SettingSwitch
          label="Mantener la pantalla encendida"
          hint="Necesario para que suene el aviso de descanso."
          checked={settings.keepScreenAwake}
          onChange={(value) => void updateSettings({ keepScreenAwake: value })}
        />
      </div>
    </Sheet>
  );
}
