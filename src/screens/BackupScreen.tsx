import { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import ScreenHeader from '../components/ScreenHeader';
import SettingSwitch from '../components/SettingSwitch';
import ConfirmDialog from '../components/ConfirmDialog';
import { useSettings, updateSettings } from '../db/hooks';
import { BackupError, exportBackup, inspectBackup, restoreBackup } from '../lib/backup';
import { formatBytes, formatLongDate } from '../lib/format';

type Pending = Awaited<ReturnType<typeof inspectBackup>>;

/**
 * Section 11 — Copia de seguridad.
 *
 * The only safety net there is. Everything lives on the phone: no backup means
 * a lost phone is a lost training history.
 */
export default function BackupScreen() {
  const settings = useSettings();
  const fileInput = useRef<HTMLInputElement>(null);

  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);

  async function handleExport() {
    setBusy('Preparando la copia…');
    setError(null);
    setNotice(null);
    try {
      const result = await exportBackup();
      setNotice(`Copia guardada en Descargas: ${result.fileName} (${formatBytes(result.bytes)}).`);
    } catch {
      setError('No se pudo crear la copia. Prueba otra vez.');
    } finally {
      setBusy(null);
    }
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setBusy('Leyendo la copia…');
    setError(null);
    setNotice(null);
    try {
      setPending(await inspectBackup(file));
    } catch (caught) {
      setError(caught instanceof BackupError ? caught.message : 'No se pudo leer ese archivo.');
    } finally {
      setBusy(null);
    }
  }

  async function handleRestore() {
    if (!pending) return;
    setBusy('Restaurando…');
    try {
      await restoreBackup(pending.parsed);
      setNotice('Copia restaurada. Todos tus datos son los del archivo.');
    } catch {
      setError('No se pudo restaurar la copia. Tus datos actuales siguen intactos.');
    } finally {
      setPending(null);
      setBusy(null);
    }
  }

  if (settings === undefined) return null;

  return (
    <>
      <ScreenHeader title="Copia de seguridad" backTo="/ajustes" backLabel="Volver a Ajustes" />

      <div className="space-y-6 px-4">
        <p className="text-sub text-text-secondary">
          Todo lo que registras vive solo en este teléfono. Si lo pierdes y no tienes copia, se
          pierde contigo.
        </p>

        <section className="space-y-2">
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handleExport()}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-button bg-accent px-4 py-3 text-body font-semibold text-white disabled:opacity-60"
          >
            <Download size={18} aria-hidden="true" />
            Exportar copia ahora
          </button>

          <p className="text-caption text-text-tertiary">
            {settings.lastBackupAt === null
              ? 'Todavía no has hecho ninguna copia.'
              : `Última copia: ${formatLongDate(settings.lastBackupAt)}.`}
          </p>
        </section>

        <section>
          <div className="overflow-hidden rounded-card border border-border">
            <SettingSwitch
              label="Copia automática al terminar"
              hint="Cada vez que guardes un entrenamiento, el zip cae solo en Descargas."
              checked={settings.autoBackupOnFinish}
              onChange={(value) => void updateSettings({ autoBackupOnFinish: value })}
            />
          </div>
          <p className="mt-2 text-caption text-text-tertiary">
            Con esto activado no tienes que acordarte de nada, pero se irán acumulando archivos en
            Descargas. Bórralos de vez en cuando y quédate con el último.
          </p>
        </section>

        <section className="space-y-2">
          <input
            ref={fileInput}
            type="file"
            accept=".zip,application/zip"
            hidden
            onChange={(event) => {
              void handleFile(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => fileInput.current?.click()}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-button border border-border px-4 py-3 text-body font-semibold text-text disabled:opacity-60"
          >
            <Upload size={18} aria-hidden="true" />
            Importar una copia
          </button>
          <p className="text-caption text-text-tertiary">
            Importar <strong>reemplaza todo</strong> lo que tienes ahora por lo que haya en el
            archivo.
          </p>
        </section>

        {busy && <p className="text-sub text-text-secondary">{busy}</p>}
        {notice && <p className="text-sub font-semibold text-success">{notice}</p>}
        {error && <p className="text-sub font-semibold text-failure">{error}</p>}
      </div>

      {pending && (
        <ConfirmDialog
          title="¿Reemplazar todos tus datos?"
          message={`La copia del ${formatLongDate(pending.exportedAt)} contiene ${pending.exercises} ejercicios, ${pending.routines} rutinas, ${pending.workouts} entrenamientos y ${pending.images} imágenes. Al importarla se borrará todo lo que tienes ahora y se pondrá esto en su lugar.`}
          confirmLabel="Reemplazar"
          cancelLabel="Cancelar"
          destructive
          onConfirm={() => void handleRestore()}
          onCancel={() => setPending(null)}
        />
      )}
    </>
  );
}
