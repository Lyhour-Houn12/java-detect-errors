import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';

const MAX_NAME_LENGTH = 60; // The same as in the backend.

/** Asks for a name for saved code. */
export default function NameDialog({ title, name, onSubmit, onClose }) {
  const { t } = useTranslation();
  const dialog = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal();
  }, []);

  function submit(event) {
    event.preventDefault();
    dialog.current.close();
    onSubmit(event.target.name.value.trim());
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      onClose={onClose}
      onClick={(event) => event.target === dialog.current && dialog.current.close()}>
      <form onSubmit={submit}>
        <h2 id={id}>{title}</h2>
        <label>
          {t('naming.label')}
          <input
            name="name"
            defaultValue={name}
            placeholder={t('naming.example')}
            maxLength={MAX_NAME_LENGTH}
            autoComplete="off"
            autoFocus
          />
          <small>{t('naming.optional')}</small>
        </label>
        <div className="buttons end">
          <button type="button" onClick={() => dialog.current.close()}>
            {t('naming.cancel')}
          </button>
          <button className="primary">{t('editor.save')}</button>
        </div>
      </form>
    </dialog>
  );
}
