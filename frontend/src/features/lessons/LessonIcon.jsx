import Icon from '@/shared/ui/Icon.jsx';

const ICONS = {
  basics: 'braces',
  variables: 'box',
  operators: 'math',
  conditions: 'branch',
  loops: 'loop',
  arrays_strings: 'array',
  methods: 'method',
};

export default function LessonIcon({ lesson }) {
  return (
    <span className="lesson-icon">
      <Icon name={ICONS[lesson.id] ?? 'book'} />
    </span>
  );
}
