import { useTranslation } from 'react-i18next';
import CodeEditor from '@/shared/editor/CodeEditor.jsx';
import { lessonName, localText } from '@/shared/i18n';
import Icon from '@/shared/ui/Icon.jsx';
import Heading from './Heading.jsx';

/** One topic of a lesson: what it is, how to write it, an example to try, and what often goes wrong. */
export default function Topic({ topic, lesson, mistakes, onTry, ...steps }) {
  const { t } = useTranslation();
  const output = topic.output.trimEnd().split(/\[\[(.*?)\]\]/); // What the user types is between [[ and ]].
  return (
    <>
      <Heading
        {...steps}
        lesson={lesson}
        title={localText(topic, 'title')}
        about={[
          lessonName(t, lesson),
          t('lessons.place', { number: topic.number, total: topic.total }),
          lesson.status === 'draft' && t('lessons.notApproved'),
        ]}
      />
      <p className="definition">{localText(topic, 'text')}</p>
      <section>
        <h3>{t('lessons.write')}</h3>
        <dl className="parts">
          {topic.parts.map((part) => (
            <div key={part.code}>
              <dt>{part.code}</dt>
              <dd>{localText(part, 'means')}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section>
        <div className="example">
          <h3>{t('lessons.example')}</h3>
          <button className="primary" onClick={() => onTry(topic.program)}>
            <Icon name="play" />
            {t('lessons.try')}
          </button>
        </div>
        <CodeEditor
          value={topic.code.trimEnd()}
          label={t('lessons.example')}
        />
        <h4>{t('lessons.output')}</h4>
        <pre>
          {output.map((text, index) =>
            index % 2 ? <kbd key={index}>{text}</kbd> : text
          )}
        </pre>
        {output.length > 1 && <p className="muted">{t('lessons.typed')}</p>}
      </section>
      {mistakes.length > 0 && (
        <section>
          <h3 className="warns">
            <Icon name="alert" />
            {t('lessons.mistakes')}
          </h3>
          <ul className="related">
            {mistakes.map((mistake) => (
              <li key={mistake.id}>
                <button onClick={() => steps.onPick(mistake)}>
                  <span className="text">
                    {localText(mistake, 'name')}
                    <code>{mistake.sample}</code>
                  </span>
                  <Icon name="right" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
