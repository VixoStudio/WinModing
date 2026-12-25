import { useState } from 'react';
import IconBuilder from './IconBuilder.jsx';
import IconFilePicker from './IconFilePicker.jsx';
import { FolderIcon } from './Icons.jsx';
import { randomIconPair } from '../utils/iconGenerator.js';

export default function FolderIconEditor({ folder, draft, onChange, busy, setBusy, disabled }) {
  const [iconConfig, setIconConfig] = useState(() => randomIconPair());
  const [error, setError] = useState(null);
  const icon = folder ? folder.icon : draft?.icon;
  const locked = busy || disabled;

  async function updateIcon(request, onSuccess) {
    if (locked) return;
    setBusy(true);
    setError(null);
    try {
      const result = await request();
      if (result.ok) onSuccess(result);
      else if (!result.canceled) setError(result.error || 'Не удалось сохранить иконку.');
    } catch {
      setError('Не удалось сохранить иконку.');
    } finally {
      setBusy(false);
    }
  }

  function pickFile() {
    if (folder) {
      return updateIcon(() => window.api.folders.setIcon(folder.id), (result) => onChange(result.folder));
    }
    return updateIcon(() => window.api.folders.pickDraftIcon(), ({ icon: nextIcon, token }) => onChange({ icon: nextIcon, iconToken: token }));
  }

  function applyGenerated(dataUrl) {
    if (locked) return undefined;
    if (folder) {
      return updateIcon(() => window.api.folders.setIconData(folder.id, dataUrl), (result) => onChange(result.folder));
    }
    onChange({ icon: dataUrl, iconToken: dataUrl });
    return undefined;
  }

  return (
    <div className="field" role="group" aria-label="Иконка папки">
      <div className="settings-block-label">Иконка</div>
      <IconFilePicker icon={icon} onClick={pickFile} disabled={locked} Placeholder={FolderIcon} />
      <IconBuilder
        value={iconConfig}
        onChange={setIconConfig}
        onApply={applyGenerated}
        disabled={locked}
        title="Сгенерировать иконку"
      />
      {error && <div className="error-text" role="alert">{error}</div>}
    </div>
  );
}
