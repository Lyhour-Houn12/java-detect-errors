import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { readStored, store } from '@/shared/storage.js';
import Browse from '@/shared/ui/Browse.jsx';
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx';
import { getKnowledge } from './api.js';
import Lesson from './Lesson.jsx';
import Mistake from './Mistake.jsx';
import Topic from './Topic.jsx';
import './lessons.css';

/** Java lessons: each teaches its topics first, and then shows the mistakes that belong to them. */
export default function LessonsPage(props) {
  const { t } = useTranslation();
  const [knowledge, setKnowledge] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getKnowledge().then(setKnowledge, (e) => setError(e.message));
  }, []);

  if (error) return <ErrorNotice code={error} isPage />;
  if (!knowledge) return <p className="page">{t('loading')}</p>;
  return <Lessons {...props} {...knowledge} />;
}

/** Everything a student may look for: the names, the code, and what javac says. */
const textOf = (item, type) =>
  [
    item.id,
    ...[item.title_km, item.title_en, item.text_km, item.text_en],
    ...(item.parts ?? []).map((part) => part.code),
    ...[item.name_km, item.name, item.sample, item.javac_output],
    ...[type?.name_km, type?.name],
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

/** `item` is the ID in the address: a topic or a mistake. Without one, the last opened is shown. */
function Lessons({ item, onTry, lessons, topics, categories, entries }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const find = (id) => [...topics, ...entries].find((one) => one.id === id);
  const current = find(item) ?? find(readStored('lesson')) ?? topics[0];
  const [open, setOpen] = useState(current.lesson);
  const [previousId, setPreviousId] = useState(current.id);
  const list = useRef(null);

  // The address can change from anywhere, such as a link or the browser's Back button.
  if (previousId !== current.id) {
    setPreviousId(current.id);
    setOpen(current.lesson);
  }

  useEffect(() => {
    store('lesson', current.id);
    list.current.closest('main').querySelector('.detail').scrollTop = 0;
  }, [current.id]);

  // Closing one lesson and opening another moves the list, so bring back what was chosen.
  useEffect(() => {
    const lesson = list.current.querySelector('.lesson.open');
    if (!lesson) return;
    const fits = lesson.offsetHeight <= list.current.parentElement.clientHeight;
    lesson.scrollIntoView({ block: fits ? 'nearest' : 'start' });
    lesson
      .querySelector('.item[aria-pressed=true]')
      ?.scrollIntoView({ block: 'nearest' });
  }, [open, current.id]);

  const typeOf = (entry) =>
    categories.find((category) => category.id === entry.category);
  const text = query.trim().toLowerCase();
  const found = (items, lesson) =>
    items.filter(
      (one) =>
        one.lesson === lesson.id && textOf(one, typeOf(one)).includes(text)
    );
  const groups = lessons
    .map((lesson) => ({
      lesson,
      topics: found(topics, lesson),
      mistakes: found(entries, lesson),
    }))
    .filter((group) => group.topics.length + group.mistakes.length > 0);

  // Previous and next follow what the list shows, also after a search.
  const shown = groups.flatMap((group) => [...group.topics, ...group.mistakes]);
  const place = shown.indexOf(current);
  const pick = ({ id }) => {
    location.hash = `#/lessons/${id}`;
  };
  const common = {
    lesson: lessons.find((lesson) => lesson.id === current.lesson),
    previous: shown[place - 1],
    next: place < 0 ? undefined : shown[place + 1],
    onPick: pick,
  };

  return (
    <Browse
      title={t('lessons.title')}
      searchLabel={t('lessons.search')}
      query={query}
      onQuery={setQuery}
      listLabel={t('lessons.list')}
      list={
        <div ref={list}>
          {groups.map((group) => (
            <Lesson
              key={group.lesson.id}
              {...group}
              current={current}
              isOpen={text !== '' || open === group.lesson.id}
              onToggle={
                text === ''
                  ? () =>
                      setOpen(open === group.lesson.id ? null : group.lesson.id)
                  : undefined
              }
              onPick={pick}
            />
          ))}
          {groups.length === 0 && (
            <p className="empty">{t('lessons.nothing')}</p>
          )}
        </div>
      }
      detailLabel={t('lessons.details')}
      detail={
        topics.includes(current) ? (
          <Topic
            {...common}
            key={current.id}
            topic={current}
            mistakes={entries.filter((entry) => entry.topic === current.id)}
            onTry={onTry}
          />
        ) : (
          <Mistake
            {...common}
            key={current.id}
            entry={current}
            type={typeOf(current)}
          />
        )
      }
      showsDetail={Boolean(item)}
      onBack={() => {
        location.hash = '#/lessons';
      }}
    />
  );
}
