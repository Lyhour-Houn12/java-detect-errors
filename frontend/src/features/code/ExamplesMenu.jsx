import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { localText } from '@/shared/i18n';
import Dropdown from '@/shared/ui/Dropdown.jsx';
import { getExamples } from './api.js';

export default function ExamplesMenu({ align, onOpen, onError }) {
  const { t } = useTranslation();
  const [examples, setExamples] = useState([]);

  useEffect(() => {
    getExamples().then(setExamples, (e) => onError(e.message));
  }, [onError]);

  return (
    <Dropdown
      label={t('editor.examples')}
      icon="examples"
      align={align}
      options={examples.map((example) => ({
        value: example.id,
        label: localText(example, 'name'),
        about: localText(example, 'about'),
      }))}
      onChange={(id) => onOpen(examples.find((example) => example.id === id).code)}
    />
  );
}
